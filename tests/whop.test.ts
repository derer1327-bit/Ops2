import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import {SUBSCRIPTION_PLANS} from '../server/seedData.ts';
import {
  buildWhopCheckoutPayload,
  resolveWhopEnvPlanId,
  verifyWhopWebhookSignature,
} from '../server/whopBilling.ts';

test('Whop checkout builder resolves explicit plan IDs and dynamic company plans', () => {
  const growthPlan = SUBSCRIPTION_PLANS.find((p) => p.id === 'growth')!;

  const explicitEnv = {
    WHOP_COMPANY_ID: 'biz_test123',
    WHOP_PLAN_GROWTH_YEARLY: 'plan_growth_yr',
  };
  assert.equal(resolveWhopEnvPlanId('growth', 'yearly', explicitEnv), 'plan_growth_yr');

  const explicitPayload = buildWhopCheckoutPayload({
    plan: growthPlan,
    interval: 'yearly',
    orgId: 'org-northstar',
    orgName: 'Northstar Internal IT',
    orgSlug: 'northstar-it',
    appUrl: 'https://opslydesk.example.com/',
    env: explicitEnv,
  });
  assert.ok(explicitPayload);
  assert.equal(explicitPayload.plan_id, 'plan_growth_yr');
  assert.equal(explicitPayload.account_id, 'biz_test123');
  assert.equal(
    explicitPayload.redirect_url,
    'https://opslydesk.example.com/?checkout=success&provider=whop&plan=growth',
  );

  const dynamicPayload = buildWhopCheckoutPayload({
    plan: growthPlan,
    interval: 'monthly',
    orgId: 'org-northstar',
    orgName: 'Northstar Internal IT',
    orgSlug: 'northstar-it',
    appUrl: 'https://opslydesk.example.com',
    env: {WHOP_COMPANY_ID: 'biz_test123', WHOP_PRODUCT_ID: 'prod_opsly'},
  }) as {
    plan?: {
      company_id: string;
      product_id?: string;
      initial_price: number;
      renewal_price: number;
      billing_period: number;
    };
  } | null;

  assert.ok(dynamicPayload?.plan);
  assert.equal(dynamicPayload.plan.company_id, 'biz_test123');
  assert.equal(dynamicPayload.plan.product_id, 'prod_opsly');
  assert.equal(dynamicPayload.plan.initial_price, growthPlan.monthlyPriceUsd);
  assert.equal(dynamicPayload.plan.billing_period, 30);

  const missingConfigPayload = buildWhopCheckoutPayload({
    plan: growthPlan,
    interval: 'monthly',
    orgId: 'org-northstar',
    orgName: 'Northstar Internal IT',
    orgSlug: 'northstar-it',
    appUrl: 'https://opslydesk.example.com',
    env: {},
  });
  assert.equal(missingConfigPayload, null);
});

test('Whop webhook verifier validates Standard Webhooks HMAC-SHA256 signatures and replay windows', () => {
  const secret = 'ws_test_whop_secret_12345';
  const webhookId = 'msg_whop_test_001';
  const nowMs = 1_760_000_000_000;
  const timestamp = String(Math.floor(nowMs / 1000));
  const rawBody = JSON.stringify({
    type: 'payment.succeeded',
    data: {
      id: 'pay_123',
      membership_id: 'mem_abc',
      metadata: {orgId: 'org-northstar', planId: 'enterprise', interval: 'yearly'},
    },
  });

  const digest = crypto
    .createHmac('sha256', secret)
    .update(`${webhookId}.${timestamp}.${rawBody}`, 'utf8')
    .digest('base64');

  const validCheck = verifyWhopWebhookSignature({
    rawBody,
    headers: {
      'webhook-id': webhookId,
      'webhook-timestamp': timestamp,
      'webhook-signature': `v1,${digest}`,
    },
    secret,
    nowMs,
  });
  assert.equal(validCheck.valid, true);
  assert.equal(validCheck.webhookId, webhookId);

  const tamperedCheck = verifyWhopWebhookSignature({
    rawBody: rawBody.replace('enterprise', 'starter'),
    headers: {
      'webhook-id': webhookId,
      'webhook-timestamp': timestamp,
      'webhook-signature': `v1,${digest}`,
    },
    secret,
    nowMs,
  });
  assert.equal(tamperedCheck.valid, false);

  const expiredCheck = verifyWhopWebhookSignature({
    rawBody,
    headers: {
      'webhook-id': webhookId,
      'webhook-timestamp': timestamp,
      'webhook-signature': `v1,${digest}`,
    },
    secret,
    nowMs: nowMs + 600_000,
  });
  assert.equal(expiredCheck.valid, false);
});
