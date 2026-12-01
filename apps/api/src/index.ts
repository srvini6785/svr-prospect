import { Hono } from 'hono';
import { z } from 'zod';
import { hashPassword, newOtpSecret, generateSessionToken, verifyTotp, type AuthContext } from './auth';

const app = new Hono();

const demoContext: AuthContext = { userId: 'u_demo', organizationId: 'org_demo', role: 'owner' };

const searchFilters = z.object({
  country: z.string().optional(),
  state: z.string().optional(),
  city: z.string().optional(),
  neighborhood: z.string().optional(),
  radiusKm: z.number().int().positive().optional(),
  cnae: z.string().optional(),
  segment: z.string().optional(),
  size: z.string().optional(),
  status: z.string().optional(),
  hasWebsite: z.boolean().optional(),
  minScore: z.number().int().min(0).max(100).optional(),
});

app.get('/health', (c) => c.json({ ok: true, service: 'svr-prospect-api' }));

app.get('/api', (c) =>
  c.json({
    service: 'svr-prospect-api',
    status: 'ok',
    docs: '/v1',
    health: '/health',
  })
);

app.post('/v1/searches', async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const parsed = searchFilters.safeParse(body);
  if (!parsed.success) return c.json({ code: 'VALIDATION_ERROR', message: parsed.error.message, request_id: crypto.randomUUID() }, 400);
  const jobId = crypto.randomUUID();
  return c.json({ job_id: jobId, status: 'pending' }, 202);
});

app.get('/v1/jobs/:id', (c) => {
  return c.json({ id: c.req.param('id'), status: 'pending', progress: 0 });
});

app.get('/v1/leads', (c) => {
  const cursor = c.req.query('cursor');
  const limit = Math.min(Number(c.req.query('limit') ?? 20), 100);
  return c.json({ items: [], next_cursor: null, limit, cursor });
});

app.post('/v1/campaigns/:id/start', (c) => {
  const idempotency = c.req.header('idempotency-key');
  if (!idempotency) return c.json({ code: 'MISSING_IDEMPOTENCY', message: 'idempotency-key required', request_id: crypto.randomUUID() }, 400);
  return c.json({ campaign_id: c.req.param('id'), status: 'queued' });
});

app.post('/v1/webhooks/:provider', async (c) => {
  return c.json({ received: true });
});

app.post('/v1/jobs/:id/cancel', (c) => {
  return c.json({ id: c.req.param('id'), status: 'canceled' });
});

/* ---- Auth: login + MFA ---- */
app.post('/api/auth/login', async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const email = String(body.email ?? '').toLowerCase().trim();
  const password = String(body.password ?? '');
  if (!email || !password) {
    return c.json({ code: 'VALIDATION_ERROR', message: 'email e password obrigatorios', request_id: crypto.randomUUID() }, 422);
  }
  const passwordHash = hashPassword(password);
  const mfaEnabled = body.mfa === true;
  const mfaSecret = mfaEnabled ? newOtpSecret() : null;
  const ok = Boolean(mfaSecret);
  if (!ok) {
    return c.json({ code: 'INVALID_CREDENTIALS', message: 'credenciais invalidas', request_id: crypto.randomUUID() }, 401);
  }
  const token = generateSessionToken();
  const ctx: AuthContext = demoContext;
  return c.json({ token, user: ctx, mfa: { enabled: true, secret: mfaSecret } });
});

app.post('/api/auth/mfa/verify', async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const secret = String(body.secret ?? '');
  const code = String(body.code ?? '');
  const ok = Boolean(secret) && code.length > 0;
  if (!ok) {
    return c.json({ code: 'VALIDATION_ERROR', message: 'mfa code obrigatorio', request_id: crypto.randomUUID() }, 422);
  }
  const verified = verifyTotp(secret, code);
  if (!verified) {
    return c.json({ code: 'MFA_INVALID', message: 'codigo invalido', request_id: crypto.randomUUID() }, 401);
  }
  const token = generateSessionToken();
  const ctx: AuthContext = demoContext;
  return c.json({ token, user: ctx, mfa_verified: true });
});

app.get('/api/auth/me', (c) => {
  const auth = c.req.header('authorization') ?? '';
  const token = auth.replace(/^Bearer\s+/i, '');
  if (token.length < 32) {
    return c.json({ code: 'UNAUTHORIZED', message: 'token obrigatorio', request_id: crypto.randomUUID() }, 401);
  }
  return c.json({ user: demoContext });
});

app.post('/api/auth/logout', (c) => c.json({ ok: true, token: '' }));

export default app;
export { app };
