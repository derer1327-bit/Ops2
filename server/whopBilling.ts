import crypto from 'node:crypto';
import type {BillingInterval, PlanTierId, SubscriptionPlan} from '../src/types/opsly.ts';

export interface WhopWebhookVerifyResult {
  valid: boolean;
  reason?: string;
  webhookId?: string;
}

export function verifyWhopWebhookSignature(params: {
  rawBody: string;
  headers: Record<string, string | string[] | undefined>;
  secret: string;
  nowMs?: number;
  toleranceSeconds?: number;
}): WhopWebhookVerifyResult {
  const secret = (params.secret || '').trim();
  if (!secret) {
    return {valid: false, reason: 'WHOP_WEBHOOK_SECRET is not configured.'};
  }

  const readHeader = (name: string): string => {
    const val = params.headers[name] ?? params.headers[name.toLowerCase()];
    if (Array.isArray(val)) return (val[0] || '').trim();
    return typeof val === 'string' ? val.trim() : '';
  };

  const webhookId = readHeader('webhook-id');
  const webhookTimestamp = readHeader('webhook-timestamp');
  const webhookSignature = readHeader('webhook-signature');

  if (!webhookId || !webhookTimestamp || !webhookSignature) {
    return {valid: false, reason: 'Missing Standard Webhooks verification headers.'};
  }

  const tsNum = Number(webhookTimestamp);
  if (!Number.isFinite(tsNum)) {
    return {valid: false, reason: 'Invalid webhook-timestamp header.'};
  }

  const nowSeconds = Math.floor((params.nowMs ?? Date.now()) / 1000);
  const tolerance = params.toleranceSeconds ?? 300;
  if (Math.abs(nowSeconds - tsNum) > tolerance) {
    return {valid: false, reason: 'Webhook timestamp outside replay tolerance window.'};
  }

  const signedPayload = `${webhookId}.${webhookTimestamp}.${params.rawBody}`;
  const expectedDigest = crypto
    .createHmac('sha256', secret)
    .update(signedPayload, 'utf8')
    .digest('base64');
  const expectedBuf = Buffer.from(expectedDigest, 'utf8');

  const candidates = webhookSignature
    .split(/\s+/)
    .map((entry) => entry.trim())
    .filter(Boolean);

  for (const candidate of candidates) {
    const commaIdx = candidate.indexOf(',');
    if (commaIdx <= 0) continue;
    const version = candidate.slice(0, commaIdx);
    const sig = candidate.slice(commaIdx + 1);
    if (version !== 'v1' || !sig) continue;
    const actualBuf = Buffer.from(sig, 'utf8');
    if (
      actualBuf.length === expectedBuf.length &&
      crypto.timingSafeEqual(actualBuf, expectedBuf)
    ) {
      return {valid: true, webhookId};
    }
  }

  return {valid: false, reason: 'Webhook signature mismatch.'};
}

export function resolveWhopEnvPlanId(
  planId: PlanTierId,
  interval: BillingInterval,
  env: Record<string, string | undefined> = process.env,
): string | null {
  const key = `WHOP_PLAN_${planId.toUpperCase()}_${interval.toUpperCase()}`;
  const val = (env[key] || '').trim();
  return val || null;
}

export function buildWhopCheckoutPayload(params: {
  plan: SubscriptionPlan;
  interval: BillingInterval;
  orgId: string;
  orgName: string;
  orgSlug: string;
  appUrl: string;
  env?: Record<string, string | undefined>;
}): Record<string, unknown> | null {
  const env = params.env ?? process.env;
  const companyId = (env.WHOP_COMPANY_ID || '').trim();
  const productId = (env.WHOP_PRODUCT_ID || '').trim();
  const explicitPlanId = resolveWhopEnvPlanId(params.plan.id, params.interval, env);
  const redirectUrl = `${params.appUrl.replace(/\/+$/, '')}/?checkout=success&provider=whop&plan=${params.plan.id}`;

  const metadata = {
    orgId: params.orgId,
    orgSlug: params.orgSlug,
    planId: params.plan.id,
    interval: params.interval,
  };

  if (explicitPlanId) {
    return {
      ...(companyId ? {account_id: companyId} : {}),
      plan_id: explicitPlanId,
      redirect_url: redirectUrl,
      metadata,
    };
  }

  if (companyId) {
    const priceUsd =
      params.interval === 'yearly' ? params.plan.yearlyPriceUsd : params.plan.monthlyPriceUsd;
    return {
      account_id: companyId,
      plan: {
        company_id: companyId,
        ...(productId ? {product_id: productId} : {}),
        plan_type: 'renewal',
        billing_period: params.interval === 'yearly' ? 365 : 30,
        currency: 'usd',
        initial_price: priceUsd,
        renewal_price: priceUsd,
        title: `OpslyDesk ${params.plan.name} (${params.interval}) — ${params.orgName}`,
      },
      redirect_url: redirectUrl,
      metadata,
    };
  }

  return null;
}
