import assert from 'node:assert/strict';
import test from 'node:test';
import worker, {type CfExecutionContext, type WorkerEnv} from '../worker.ts';

function createMockEnv(overrides: Partial<WorkerEnv> = {}): WorkerEnv {
  return {
    ASSETS: {
      async fetch(input) {
        const url = typeof input === 'string' ? input : input.url;
        if (url.endsWith('/sw.js')) {
          return new Response('// sw', {status: 200, headers: {'Content-Type': 'application/javascript'}});
        }
        return new Response('<html><body>OpslyDesk</body></html>', {
          status: 200,
          headers: {'Content-Type': 'text/html; charset=utf-8'},
        });
      },
    },
    APP_ENV: 'test-edge',
    ...overrides,
  };
}

const mockCtx: CfExecutionContext = {
  waitUntil() {},
  passThroughOnException() {},
};

test('Cloudflare Worker serves /healthz with runtime metadata and security headers', async () => {
  const res = await worker.fetch(new Request('https://opslydesk.workers.dev/healthz'), createMockEnv(), mockCtx);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('X-Content-Type-Options'), 'nosniff');
  assert.equal(res.headers.get('X-Frame-Options'), 'SAMEORIGIN');

  const body = (await res.json()) as {ok: boolean; runtime: string; mode: string};
  assert.equal(body.ok, true);
  assert.equal(body.runtime, 'cloudflare-worker');
  assert.equal(body.mode, 'edge-standalone');
});

test('Cloudflare Worker serves standalone public plans and auth status when ORIGIN_API_URL is unset', async () => {
  const plansRes = await worker.fetch(
    new Request('https://opslydesk.workers.dev/api/public/plans'),
    createMockEnv(),
    mockCtx,
  );
  assert.equal(plansRes.status, 200);
  const plansBody = (await plansRes.json()) as {plans: Array<{id: string}>};
  assert.ok(plansBody.plans.length >= 3);

  const authRes = await worker.fetch(
    new Request('https://opslydesk.workers.dev/api/auth/status'),
    createMockEnv(),
    mockCtx,
  );
  assert.equal(authRes.status, 200);
  const authBody = (await authRes.json()) as {authenticated: boolean; edgeStandalone: boolean};
  assert.equal(authBody.authenticated, false);
  assert.equal(authBody.edgeStandalone, true);
});

test('Cloudflare Worker serves SPA HTML and applies no-cache policy to sw.js', async () => {
  const swRes = await worker.fetch(
    new Request('https://opslydesk.workers.dev/sw.js'),
    createMockEnv(),
    mockCtx,
  );
  assert.equal(swRes.status, 200);
  assert.match(swRes.headers.get('Cache-Control') || '', /no-cache/);

  const pageRes = await worker.fetch(
    new Request('https://opslydesk.workers.dev/app/overview'),
    createMockEnv(),
    mockCtx,
  );
  assert.equal(pageRes.status, 200);
  const html = await pageRes.text();
  assert.match(html, /OpslyDesk/);
});
