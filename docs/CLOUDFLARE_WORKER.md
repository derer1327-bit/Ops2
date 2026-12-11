# OpslyDesk — Cloudflare Workers Deployment Guide

OpslyDesk is pre-configured for **Cloudflare Workers** (`wrangler.jsonc` + `worker.ts`) using **Workers Static Assets** for the Vite + PWA frontend and an Edge Worker router for API proxying, WebSocket forwarding, standalone edge routes, and scheduled UTC SLA cron sweeps.

---

## 1. Architecture Modes

1. **Full-Stack Edge Gateway Mode (Recommended for Production)**
   - **Static SPA & PWA**: Cloudflare Workers serves `./dist` directly from the global edge (`not_found_handling: "single-page-application"`) with immutable bundle caching and no-cache headers for `sw.js` and `manifest.webmanifest`.
   - **API, OAuth & WebSocket Proxy**: Requests to `/api/*`, `/auth/callback/*`, and `/ws` are proxied to `ORIGIN_API_URL` (your Node.js `server.ts` deployment on Cloud Run, Fly, or VM) preserving `Authorization`, `Cookie`, and WebSocket upgrade headers.
   - **Scheduled UTC SLA Cron**: Wrangler's `*/5 * * * *` cron trigger invokes `scheduled()` in `worker.ts`, calling `POST ${ORIGIN_API_URL}/api/sla/cron` with `X-Cron-Secret: <SLA_CRON_SECRET>`.

2. **Edge-Standalone Mode (Static + Edge Routes)**
   - When `ORIGIN_API_URL` is unset, `worker.ts` still serves the complete React SPA/PWA, `GET /healthz`, `GET /api/health`, `GET /api/public/plans`, `GET /api/auth/status`, and `POST /api/ai/edge-rag` (when `GEMINI_API_KEY` is bound as a Worker secret).
   - Optionally bind a KV namespace (`OPSLY_KV`) in `wrangler.jsonc` to enable scheduled edge SLA evaluation sweeps across `workspace:*` keys.

---

## 2. Files Added for Cloudflare Workers

| File | Purpose |
| --- | --- |
| `wrangler.jsonc` | Worker name, `worker.ts` entrypoint, `./dist` SPA assets binding, `nodejs_compat`, observability, and `*/5 * * * *` cron trigger |
| `worker.ts` | Cloudflare Worker `fetch` & `scheduled` handlers (security headers, health check, origin/WebSocket proxy, standalone edge endpoints, KV SLA cron) |
| `tsconfig.worker.json` | Isolated TypeScript configuration targeting `ES2022` + `WebWorker` libs |
| `.dev.vars.example` | Local Wrangler secret template for `ORIGIN_API_URL`, `SLA_CRON_SECRET`, and `GEMINI_API_KEY` |

---

## 3. Local Verification & Deployment Commands

```bash
# 1. Type-check Cloudflare Worker & shared pure-TS modules
npm run cf:typecheck

# 2. Bundle-check worker.ts for the edge runtime
npm run cf:bundle

# 3. Build frontend + PWA bundle into ./dist
npm run build

# 4. Run local Cloudflare Worker preview (copy .dev.vars.example -> .dev.vars first)
cp .dev.vars.example .dev.vars
npm run cf:dev

# 5. Configure production secrets in Cloudflare
npx wrangler secret put ORIGIN_API_URL
npx wrangler secret put SLA_CRON_SECRET
npx wrangler secret put GEMINI_API_KEY

# 6. Build and deploy to Cloudflare Workers
npm run cf:deploy
```

Make sure the `SLA_CRON_SECRET` secret set in Cloudflare matches `SLA_CRON_SECRET` in your origin `server.ts` environment variables so scheduled cron sweeps authorize cleanly.
