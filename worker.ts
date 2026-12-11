import {selectApprovedKnowledgeArticles} from './server/kbSelector.ts';
import {SUBSCRIPTION_PLANS} from './server/seedData.ts';
import {runWorkspaceSlaEvaluation} from './server/slaEngine.ts';
import type {KnowledgeArticle, WorkspacePayload} from './src/types/opsly.ts';

export interface CfAssetsFetcher {
  fetch(input: Request | string, init?: RequestInit): Promise<Response>;
}

export interface CfKvNamespace {
  get(key: string, type?: 'text' | 'json'): Promise<unknown>;
  put(key: string, value: string): Promise<void>;
  list(options?: {prefix?: string}): Promise<{keys: Array<{name: string}>}>;
}

export interface CfExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
  passThroughOnException(): void;
}

export interface CfScheduledController {
  cron: string;
  scheduledTime: number;
}

export interface WorkerEnv {
  ASSETS: CfAssetsFetcher;
  OPSLY_KV?: CfKvNamespace;
  APP_ENV?: string;
  APP_URL?: string;
  ORIGIN_API_URL?: string;
  SLA_CRON_SECRET?: string;
  GEMINI_API_KEY?: string;
}

type EdgeRequest = Request & {
  cf?: {
    colo?: string;
    country?: string;
  };
};

const SECURITY_HEADERS: Record<string, string> = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Frame-Options': 'SAMEORIGIN',
};

function withSecurityHeaders(res: Response, extraHeaders?: Record<string, string>): Response {
  const headers = new Headers(res.headers);
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) {
    if (!headers.has(k)) headers.set(k, v);
  }
  if (extraHeaders) {
    for (const [k, v] of Object.entries(extraHeaders)) {
      headers.set(k, v);
    }
  }
  return new Response(res.body, {
    status: res.status,
    statusText: res.statusText,
    headers,
  });
}

function jsonResponse(payload: unknown, status = 200, extraHeaders?: Record<string, string>): Response {
  return withSecurityHeaders(
    new Response(JSON.stringify(payload), {
      status,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      },
    }),
    extraHeaders,
  );
}

function normalizeOriginUrl(raw?: string): string | null {
  const trimmed = (raw || '').trim().replace(/\/+$/, '');
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

async function proxyToOrigin(request: EdgeRequest, originBase: string): Promise<Response> {
  const incomingUrl = new URL(request.url);
  const targetUrl = `${originBase}${incomingUrl.pathname}${incomingUrl.search}`;

  const proxyHeaders = new Headers(request.headers);
  proxyHeaders.set('X-Forwarded-Host', incomingUrl.host);
  proxyHeaders.set('X-Forwarded-Proto', incomingUrl.protocol.replace(':', ''));

  const isBodyAllowed = request.method !== 'GET' && request.method !== 'HEAD';
  const upstreamInit: RequestInit = {
    method: request.method,
    headers: proxyHeaders,
    body: isBodyAllowed ? request.body : undefined,
    redirect: 'manual',
  };

  try {
    const upstreamRes = await fetch(targetUrl, upstreamInit);
    // WebSocket upgrade responses (101) cannot be re-wrapped in a new Response constructor
    if (upstreamRes.status === 101) {
      return upstreamRes;
    }
    return withSecurityHeaders(upstreamRes);
  } catch {
    return jsonResponse(
      {
        error: 'Upstream OpslyDesk API service is temporarily unreachable.',
        code: 'UPSTREAM_UNAVAILABLE',
      },
      502,
    );
  }
}

async function handleEdgeStandaloneRag(
  request: EdgeRequest,
  env: WorkerEnv,
): Promise<Response> {
  if (!env.GEMINI_API_KEY) {
    return jsonResponse(
      {error: 'GEMINI_API_KEY is not configured on this Cloudflare Worker.'},
      503,
    );
  }

  let body: {
    message?: string;
    language?: 'en' | 'ar';
    orgName?: string;
    articles?: KnowledgeArticle[];
  } = {};
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return jsonResponse({error: 'Invalid JSON request body.'}, 400);
  }

  const message = String(body.message || '').trim();
  if (!message) {
    return jsonResponse({error: 'Message is required.'}, 400);
  }

  const approvedArticles = selectApprovedKnowledgeArticles(
    Array.isArray(body.articles) ? body.articles : [],
    message,
    5,
  );

  const systemInstruction = `You are "IT Support Assistant" for ${body.orgName || 'OpslyDesk'} Enterprise ITSM.
Respond in ${body.language === 'ar' ? 'Arabic' : 'English'}.
Base troubleshooting strictly on the APPROVED KNOWLEDGE BASE ARTICLES below and never reveal secrets or auto-approve sensitive access.
APPROVED KNOWLEDGE BASE ARTICLES:
${JSON.stringify(
  approvedArticles.map((a) => ({
    id: a.id,
    title: a.title,
    category: a.category,
    summary: a.summary,
    steps: a.content,
  })),
)}`;

  try {
    const geminiRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`,
      {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          systemInstruction: {parts: [{text: systemInstruction}]},
          contents: [{role: 'user', parts: [{text: message}]}],
          generationConfig: {temperature: 0.2},
        }),
      },
    );

    if (!geminiRes.ok) {
      return jsonResponse({error: 'Gemini Edge inference failed.'}, 502);
    }

    const data = (await geminiRes.json()) as {
      candidates?: Array<{content?: {parts?: Array<{text?: string}>}}>;
    };
    const reply =
      data.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('').trim() ||
      'Please review the approved runbooks or confirm ticket creation.';

    return jsonResponse({
      reply,
      citedArticleIds: approvedArticles.map((a) => a.id),
      runtime: 'cloudflare-worker',
    });
  } catch {
    return jsonResponse({error: 'Failed to reach Gemini API from edge worker.'}, 502);
  }
}

export default {
  async fetch(
    request: EdgeRequest,
    env: WorkerEnv,
    _ctx: CfExecutionContext,
  ): Promise<Response> {
    const url = new URL(request.url);
    const originBase = normalizeOriginUrl(env.ORIGIN_API_URL);

    // 1. Edge Health Check (works standalone and in proxy mode)
    if (url.pathname === '/healthz' || url.pathname === '/api/health') {
      return jsonResponse({
        ok: true,
        runtime: 'cloudflare-worker',
        env: env.APP_ENV || 'cloudflare-edge',
        mode: originBase ? 'origin-gateway' : 'edge-standalone',
        colo: request.cf?.colo || 'edge',
        timestamp: new Date().toISOString(),
      });
    }

    // 2. API, OAuth Callbacks, and WebSocket traffic
    const isDynamicRoute =
      url.pathname.startsWith('/api/') ||
      url.pathname.startsWith('/auth/callback/') ||
      url.pathname === '/ws';

    if (isDynamicRoute) {
      if (originBase) {
        return proxyToOrigin(request, originBase);
      }

      // Standalone edge routes when no Node/Cloud Run ORIGIN_API_URL is configured
      if (url.pathname === '/api/public/plans' && request.method === 'GET') {
        return jsonResponse({plans: SUBSCRIPTION_PLANS});
      }

      if (url.pathname === '/api/auth/status' && request.method === 'GET') {
        return jsonResponse({
          authenticated: false,
          user: null,
          demoWorkspaceClaimed: false,
          demoOrgName: 'Northstar Internal IT',
          oauthProviders: {
            github: {configured: false},
            google: {configured: false},
          },
          edgeStandalone: true,
        });
      }

      if (url.pathname === '/api/ai/edge-rag' && request.method === 'POST') {
        return handleEdgeStandaloneRag(request, env);
      }

      return jsonResponse(
        {
          error:
            'This Cloudflare Worker is running in static-edge mode. Set ORIGIN_API_URL via `wrangler secret put ORIGIN_API_URL` to connect full-stack API & WebSocket persistence.',
          code: 'ORIGIN_NOT_CONFIGURED',
        },
        503,
      );
    }

    // 3. Static Assets + SPA Fallback via Wrangler Assets Binding
    const assetResponse = await env.ASSETS.fetch(request);
    const isImmutableBundle =
      url.pathname.startsWith('/assets/') && !url.pathname.startsWith('/assets/aistudio/');
    const isServiceWorkerOrManifest =
      url.pathname === '/sw.js' ||
      url.pathname === '/registerSW.js' ||
      url.pathname === '/manifest.webmanifest' ||
      url.pathname.startsWith('/workbox-');

    const cacheHeader = isServiceWorkerOrManifest
      ? 'no-cache, no-store, must-revalidate'
      : isImmutableBundle
        ? 'public, max-age=31536000, immutable'
        : 'public, max-age=300';

    return withSecurityHeaders(assetResponse, {'Cache-Control': cacheHeader});
  },

  async scheduled(
    _controller: CfScheduledController,
    env: WorkerEnv,
    ctx: CfExecutionContext,
  ): Promise<void> {
    const originBase = normalizeOriginUrl(env.ORIGIN_API_URL);

    if (originBase && env.SLA_CRON_SECRET) {
      ctx.waitUntil(
        fetch(`${originBase}/api/sla/cron`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Cron-Secret': env.SLA_CRON_SECRET,
          },
        }).catch((err) => {
          console.error('[CF Cron] Failed upstream SLA sweep:', err);
        }),
      );
    }

    // Optional KV-backed Edge SLA evaluation sweep
    if (env.OPSLY_KV) {
      ctx.waitUntil(
        (async () => {
          const list = await env.OPSLY_KV!.list({prefix: 'workspace:'});
          for (const key of list.keys) {
            const ws = (await env.OPSLY_KV!.get(key.name, 'json')) as WorkspacePayload | null;
            if (!ws) continue;
            const summary = runWorkspaceSlaEvaluation(ws);
            if (summary.updatedCount > 0) {
              await env.OPSLY_KV!.put(key.name, JSON.stringify(ws));
            }
          }
        })().catch((err) => {
          console.error('[CF Cron] Failed KV SLA sweep:', err);
        }),
      );
    }
  },
};
