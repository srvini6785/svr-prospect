import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { secureHeaders } from 'hono/secure-headers';
import { z } from 'zod';
import {
  hashPassword,
  verifyTotp,
  safeEqual,
  signToken,
  verifyToken,
  randomNonce,
  type AuthContext,
  type SeedUser,
  type TokenPayload,
} from './auth';

type Env = {
  Bindings: {
    ENVIRONMENT?: string;
    AUTH_SECRET?: string;
  };
};

const app = new Hono<Env>();

/* ------------------------------------------------------------------ */
/*  Security & basics                                                 */
/* ------------------------------------------------------------------ */
app.use('*', secureHeaders({
  xFrameOptions: 'DENY',
  xContentTypeOptions: 'nosniff',
  referrerPolicy: 'strict-origin-when-cross-origin',
}));

app.use('*', async (c, next) => {
  const rid = c.req.header('x-request-id') || crypto.randomUUID();
  c.header('x-request-id', rid);
  c.set('requestId' as never, rid as never);
  await next();
});

app.use('*', cors({
  origin: '*',
  allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowHeaders: ['Content-Type', 'Authorization', 'Idempotency-Key', 'X-Request-Id'],
  maxAge: 86400,
}));

// Simple best-effort rate limit for auth (per isolate)
const authHits = new Map<string, { count: number; resetAt: number }>();
function rateLimitAuth(ip: string, limit = 20, windowMs = 60_000): boolean {
  const now = Date.now();
  const cur = authHits.get(ip);
  if (!cur || now > cur.resetAt) { authHits.set(ip, { count: 1, resetAt: now + windowMs }); return true; }
  cur.count += 1;
  return cur.count <= limit;
}
app.use('/api/auth/*', async (c, next) => {
  const ip = c.req.header('cf-connecting-ip') || c.req.header('x-forwarded-for') || 'local';
  if (!rateLimitAuth(ip)) {
    return c.json({ code: 'RATE_LIMITED', message: 'Muitas tentativas. Aguarde um minuto.', request_id: rid(c) }, 429);
  }
  await next();
});

function rid(c: any): string { try { return c.get('requestId') || crypto.randomUUID(); } catch { return crypto.randomUUID(); } }

/* ------------------------------------------------------------------ */
/*  Seed users (requested by owner)                                    */
/*  marcos (nlyny) / thaynan (oynne)                                   */
/* ------------------------------------------------------------------ */
const SEED_USERS: SeedUser[] = [
  {
    id: 'u_marcos',
    organizationId: 'org_svr',
    email: 'marcos@svrprospect.com',
    username: 'marcos',
    name: 'Marcos',
    role: 'owner',
    // password: nlyny
    passwordHash: '58c9592cee9217572475d3e3046d9356f75d79b5e8790f4a44f147fc5637fbf4',
    mfaSecret: 'JBSWY3DPEHPK3PXP',
  },
  {
    id: 'u_thaynan',
    organizationId: 'org_svr',
    email: 'thaynan@svrprospect.com',
    username: 'thaynan',
    name: 'Thaynan',
    role: 'admin',
    // password: oynne
    passwordHash: '06acc70339bf626fa438232b9db0212253696c3ae067bdf07db822f8331780ac',
    mfaSecret: 'KRSXG5CTMVRXEZLU',
  },
];

const BACKUP_CODES: Record<string, string> = { u_marcos: '847291', u_thaynan: '563084' };

function findUserByLogin(login: string): SeedUser | undefined {
  const v = login.trim().toLowerCase();
  return SEED_USERS.find((u) => u.username.toLowerCase() === v || u.email.toLowerCase() === v);
}
function getUserById(id: string): SeedUser | undefined { return SEED_USERS.find((u) => u.id === id); }
function toAuthContext(u: SeedUser): AuthContext { return { userId: u.id, organizationId: u.organizationId, email: u.email, name: u.name, role: u.role }; }
function getBearer(c: any): string | null {
  const h = c.req.header('authorization') || '';
  const m = h.match(/^Bearer\s+(.+)$/i);
  return m ? m[1].trim() : null;
}
function requireAuth(c: any): AuthContext | Response {
  const token = getBearer(c);
  if (!token) return c.json({ code: 'UNAUTHORIZED', message: 'Token obrigatório.', request_id: rid(c) }, 401);
  const payload = verifyToken(token, c.env?.AUTH_SECRET);
  if (!payload || payload.type !== 'session') return c.json({ code: 'UNAUTHORIZED', message: 'Sessão inválida ou expirada.', request_id: rid(c) }, 401);
  const u = getUserById(payload.uid);
  if (!u) return c.json({ code: 'UNAUTHORIZED', message: 'Usuário não encontrado.', request_id: rid(c) }, 401);
  return toAuthContext(u);
}
function now() { return Date.now(); }
function uuid() { return crypto.randomUUID(); }

/* ------------------------------------------------------------------ */
/*  Demo data                                                         */
/* ------------------------------------------------------------------ */
const COMPANIES = [
  { id: 'c1', name: 'Barbearia Nobre', segment: 'Beleza', city: 'Colombo', state: 'PR', status: 'Sem site', confidence: 94, score: 95, phone: '(41) 9xxxx-xxxx', hasWhatsapp: true, source: 'CNPJ aberto' },
  { id: 'c2', name: 'Studio Forma', segment: 'Academia', city: 'Curitiba', state: 'PR', status: 'Fora do ar', confidence: 88, score: 91, phone: '(41) 9xxxx-xxxx', hasWhatsapp: true, source: 'OSM' },
  { id: 'c3', name: 'Oficina Prime', segment: 'Automotivo', city: 'Colombo', state: 'PR', status: 'Redes sociais', confidence: 81, score: 87, phone: '(41) 9xxxx-xxxx', hasWhatsapp: true, source: 'CNPJ aberto' },
  { id: 'c4', name: 'Padaria Trigo', segment: 'Alimentação', city: 'Curitiba', state: 'PR', status: 'Site ok', confidence: 97, score: 18, phone: '(41) 9xxxx-xxxx', hasWhatsapp: false, source: 'OSM' },
  { id: 'c5', name: 'Clínica Vida', segment: 'Saúde', city: 'Colombo', state: 'PR', status: 'Sem site', confidence: 76, score: 93, phone: '(41) 9xxxx-xxxx', hasWhatsapp: true, source: 'CNPJ aberto' },
  { id: 'c6', name: 'Pet Amigo', segment: 'Pet shop', city: 'Curitiba', state: 'PR', status: 'Desatualizado', confidence: 69, score: 62, phone: '(41) 9xxxx-xxxx', hasWhatsapp: true, source: 'OSM' },
  { id: 'c7', name: 'Auto Center Sul', segment: 'Automotivo', city: 'São José dos Pinhais', state: 'PR', status: 'Fora do ar', confidence: 83, score: 90, phone: '(41) 9xxxx-xxxx', hasWhatsapp: true, source: 'CNPJ aberto' },
  { id: 'c8', name: 'Café Aroma', segment: 'Alimentação', city: 'Colombo', state: 'PR', status: 'Redes sociais', confidence: 72, score: 85, phone: '(41) 9xxxx-xxxx', hasWhatsapp: true, source: 'OSM' },
  { id: 'c9', name: 'Studio Pilates', segment: 'Fitness', city: 'Curitiba', state: 'PR', status: 'Sem site', confidence: 80, score: 89, phone: '(41) 9xxxx-xxxx', hasWhatsapp: true, source: 'CNPJ aberto' },
  { id: 'c10', name: 'Mecânica Rápida', segment: 'Automotivo', city: 'Colombo', state: 'PR', status: 'Fora do ar', confidence: 66, score: 88, phone: '(41) 9xxxx-xxxx', hasWhatsapp: false, source: 'CNPJ aberto' },
];

const KANBAN = [
  { stage: 'discovered', label: 'Descobertos', color: '#71717a', items: [{ id: 'k1', name: 'Barbearia Nobre', score: 95, segment: 'Beleza' }, { id: 'k2', name: 'Clínica Vida', score: 93, segment: 'Saúde' }, { id: 'k3', name: 'Pet Amigo', score: 62, segment: 'Pet shop' }] },
  { stage: 'contacted', label: 'Contatados', color: '#60a5fa', items: [{ id: 'k4', name: 'Studio Forma', score: 91, segment: 'Academia' }, { id: 'k5', name: 'Café Aroma', score: 85, segment: 'Alimentação' }] },
  { stage: 'interested', label: 'Interessados', color: '#fbbf24', items: [{ id: 'k6', name: 'Oficina Prime', score: 87, segment: 'Automotivo' }, { id: 'k7', name: 'Studio Pilates', score: 89, segment: 'Fitness' }] },
  { stage: 'proposal', label: 'Propostas', color: '#fb923c', items: [{ id: 'k8', name: 'Auto Center Sul', score: 90, segment: 'Automotivo' }] },
  { stage: 'closed', label: 'Fechados', color: '#22C55E', items: [{ id: 'k9', name: 'Padaria Trigo', score: 18, segment: 'Alimentação' }] },
];

const CAMPAIGNS = [
  { id: 'cp1', name: 'Colombo · Barbearias', channel: 'WhatsApp', status: 'sent', delivered: 42, replies: 9, rate: 21 },
  { id: 'cp2', name: 'Curitiba · Academias', channel: 'Gmail', status: 'queued', delivered: 0, replies: 0, rate: null },
  { id: 'cp3', name: 'Automotivo · Sul', channel: 'Instagram', status: 'review', delivered: 0, replies: 0, rate: null },
];

const CONVERSATIONS = [
  { id: 'cv1', name: 'Barbearia Nobre', channel: 'WhatsApp', preview: 'Podemos ver a demonstração?', unread: true, messages: [
    { from: 'them', text: 'Oi! Vi que vocês não têm site. Podemos ver a demonstração?', at: '14:22' },
    { from: 'us', text: 'Claro! Segue o link privado, sem compromisso.', at: '14:24' },
    { from: 'them', text: 'Gostei muito do layout. Quanto fica pra colocar no ar?', at: '14:31' },
  ]},
  { id: 'cv2', name: 'Studio Forma', channel: 'Gmail', preview: 'Quanto custa o site?', unread: true, messages: [
    { from: 'them', text: 'Quanto custa o site?', at: '13:10' },
  ]},
  { id: 'cv3', name: 'Oficina Prime', channel: 'WhatsApp', preview: 'Manda mais exemplos', unread: true, messages: [
    { from: 'them', text: 'Manda mais exemplos', at: '12:40' },
  ]},
  { id: 'cv4', name: 'Padaria Trigo', channel: 'WhatsApp', preview: 'Já temos site, obrigado.', unread: false, messages: [
    { from: 'them', text: 'Já temos site, obrigado.', at: '11:02' },
  ]},
];

const SECURITY_EVENTS = [
  { type: 'login_success', severity: 'info', detail: 'MFA validado · IP autorizado', actor: 'marcos', when: 'há 12 min' },
  { type: 'auth_failure', severity: 'medium', detail: 'senha incorreta · 3 tentativas', actor: 'desconhecido', when: 'há 40 min' },
  { type: 'rls_denied', severity: 'medium', detail: 'acesso cross-org bloqueado', actor: 'user·b2c1', when: 'há 1h' },
  { type: 'session_revoked', severity: 'info', detail: 'dispositivo removido', actor: 'marcos', when: 'há 2h' },
  { type: 'permission_change', severity: 'medium', detail: 'role: viewer → operator', actor: 'admin', when: 'há 3h' },
  { type: 'webhook_replay_blocked', severity: 'info', detail: 'evento duplicado descartado', actor: 'sistema', when: 'há 5h' },
];

const AUTOMATIONS = [
  { id: 'a1', name: 'Prospecção diária', status: 'active', lastRun: 'há 4h', runsToday: 18, successRate: 94 },
  { id: 'a2', name: 'Reavaliação semanal', status: 'paused', lastRun: 'há 2 dias', runsToday: 0, successRate: 88 },
  { id: 'a3', name: 'Follow-up interessado', status: 'active', lastRun: 'há 1h', runsToday: 6, successRate: 100 },
];

const INTEGRATIONS = [
  { id: 'i1', name: 'WhatsApp Business', status: 'connected', detail: 'Webhooks ativos · modelos aprovados' },
  { id: 'i2', name: 'Gmail', status: 'connected', detail: 'gmail.send · refresh token rotativo' },
  { id: 'i3', name: 'Instagram Profissional', status: 'pending', detail: 'Aguardando aprovação de permissões' },
  { id: 'i4', name: 'Supabase', status: 'connected', detail: 'RLS ativo · 30 tabelas' },
];

/* ------------------------------------------------------------------ */
/*  Routes                                                            */
/* ------------------------------------------------------------------ */

app.get('/health', (c) => c.json({ ok: true, service: 'svr-prospect-api' }));
app.get('/api', (c) => c.json({ service: 'svr-prospect-api', status: 'ok', version: '1.0.0', health: '/health' }));

/* ---------- Auth ---------- */

app.post('/api/auth/login', async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const login = String(body.login ?? body.email ?? body.username ?? '').trim();
  const password = String(body.password ?? '');
  if (!login || !password) return c.json({ code: 'VALIDATION_ERROR', message: 'Informe usuário e senha.', request_id: rid(c) }, 422);
  const user = findUserByLogin(login);
  if (!user) return c.json({ code: 'INVALID_CREDENTIALS', message: 'Usuário ou senha incorretos.', request_id: rid(c) }, 401);
  const hash = hashPassword(password);
  if (!safeEqual(hash, user.passwordHash)) return c.json({ code: 'INVALID_CREDENTIALS', message: 'Usuário ou senha incorretos.', request_id: rid(c) }, 401);

  const challengePayload: TokenPayload = {
    uid: user.id, org: user.organizationId, email: user.email, name: user.name, role: user.role,
    type: 'mfa', iat: now(), exp: now() + 5 * 60 * 1000, nonce: randomNonce(),
  };
  const challenge = signToken(challengePayload, c.env?.AUTH_SECRET);
  return c.json({ mfa_required: true, challenge, user: { name: user.name, username: user.username } });
});

app.post('/api/auth/mfa/verify', async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const challenge = String(body.challenge ?? '').trim();
  const code = String(body.code ?? '').replace(/\D/g, '').slice(0, 6);
  if (!challenge || !code) return c.json({ code: 'VALIDATION_ERROR', message: 'Informe o código MFA.', request_id: rid(c) }, 422);
  const payload = verifyToken(challenge, c.env?.AUTH_SECRET);
  if (!payload || payload.type !== 'mfa') return c.json({ code: 'MFA_INVALID', message: 'Desafio MFA inválido ou expirado. Faça login novamente.', request_id: rid(c) }, 401);
  const user = getUserById(payload.uid);
  if (!user) return c.json({ code: 'MFA_INVALID', message: 'Usuário não encontrado.', request_id: rid(c) }, 401);

  const backup = BACKUP_CODES[user.id];
  const isTotpValid = verifyTotp(user.mfaSecret, code, 1);
  const isBackupValid = backup ? safeEqual(code, backup) : false;
  if (!isTotpValid && !isBackupValid) return c.json({ code: 'MFA_INVALID', message: 'Código MFA inválido.', request_id: rid(c) }, 401);

  const sessionPayload: TokenPayload = {
    uid: user.id, org: user.organizationId, email: user.email, name: user.name, role: user.role,
    type: 'session', iat: now(), exp: now() + 8 * 60 * 60 * 1000, nonce: randomNonce(),
  };
  const token = signToken(sessionPayload, c.env?.AUTH_SECRET);
  return c.json({ token, expires_at: new Date(sessionPayload.exp).toISOString(), user: toAuthContext(user) });
});

app.get('/api/auth/me', (c) => { const ctx = requireAuth(c); if (ctx instanceof Response) return ctx; return c.json({ user: ctx }); });
app.get('/api/me', (c) => { const ctx = requireAuth(c); if (ctx instanceof Response) return ctx; return c.json({ user: ctx }); });
app.post('/api/auth/logout', (c) => c.json({ ok: true }));

/* ---------- Data endpoints ---------- */

app.get('/api/dashboard', (c) => {
  const ctx = requireAuth(c); if (ctx instanceof Response) return ctx;
  return c.json({
    kpis: { companies: 1284, noSite: 486, interested: 32, pipeline: 24500 },
    funnel: [
      { label: 'Descobertos', value: 1284 },
      { label: 'Contatados', value: 660 },
      { label: 'Interessados', value: 148 },
      { label: 'Propostas', value: 42 },
      { label: 'Fechados', value: 13 },
    ],
  });
});

app.get('/api/companies', (c) => {
  const ctx = requireAuth(c); if (ctx instanceof Response) return ctx;
  const q = (c.req.query('q') || '').toLowerCase();
  const status = (c.req.query('status') || '').toLowerCase();
  const minScore = Number(c.req.query('minScore') || 0);
  let items = COMPANIES;
  if (q) items = items.filter((x) => x.name.toLowerCase().includes(q) || x.segment.toLowerCase().includes(q) || x.city.toLowerCase().includes(q));
  if (status) items = items.filter((x) => x.status.toLowerCase() === status);
  if (minScore) items = items.filter((x) => x.score >= minScore);
  return c.json({ items, total: items.length });
});

app.get('/api/crm/kanban', (c) => { const ctx = requireAuth(c); if (ctx instanceof Response) return ctx; return c.json({ columns: KANBAN }); });
app.get('/api/campaigns', (c) => { const ctx = requireAuth(c); if (ctx instanceof Response) return ctx; return c.json({ items: CAMPAIGNS }); });
app.get('/api/conversations', (c) => { const ctx = requireAuth(c); if (ctx instanceof Response) return ctx; return c.json({ items: CONVERSATIONS }); });
app.get('/api/security/events', (c) => { const ctx = requireAuth(c); if (ctx instanceof Response) return ctx; return c.json({ items: SECURITY_EVENTS }); });
app.get('/api/automations', (c) => { const ctx = requireAuth(c); if (ctx instanceof Response) return ctx; return c.json({ items: AUTOMATIONS }); });
app.get('/api/integrations', (c) => { const ctx = requireAuth(c); if (ctx instanceof Response) return ctx; return c.json({ items: INTEGRATIONS }); });
app.get('/api/billing', (c) => {
  const ctx = requireAuth(c); if (ctx instanceof Response) return ctx;
  return c.json({
    plan: { name: 'Agency', price: 249.9, currency: 'BRL', interval: 'month' },
    usage: { searches: 4200, messages: 148 },
    nextBillingDate: '2026-01-01',
  });
});

/* ---------- Legacy / v1 ---------- */
const searchFilters = z.object({
  country: z.string().optional(), state: z.string().optional(), city: z.string().optional(),
  neighborhood: z.string().optional(), radiusKm: z.number().int().positive().optional(),
  cnae: z.string().optional(), segment: z.string().optional(), size: z.string().optional(),
  status: z.string().optional(), hasWebsite: z.boolean().optional(), minScore: z.number().int().min(0).max(100).optional(),
});
app.post('/v1/searches', async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const parsed = searchFilters.safeParse(body);
  if (!parsed.success) return c.json({ code: 'VALIDATION_ERROR', message: parsed.error.message, request_id: rid(c) }, 400);
  return c.json({ job_id: uuid(), status: 'pending' }, 202);
});
app.get('/v1/jobs/:id', (c) => c.json({ id: c.req.param('id'), status: 'pending', progress: 0 }));
app.get('/v1/leads', (c) => c.json({ items: COMPANIES, next_cursor: null, limit: 20 }));
app.post('/v1/campaigns/:id/start', (c) => {
  const idempotency = c.req.header('idempotency-key');
  if (!idempotency) return c.json({ code: 'MISSING_IDEMPOTENCY', message: 'idempotency-key required', request_id: rid(c) }, 400);
  return c.json({ campaign_id: c.req.param('id'), status: 'queued' });
});
app.post('/v1/webhooks/:provider', async (c) => c.json({ received: true }));
app.post('/v1/jobs/:id/cancel', (c) => c.json({ id: c.req.param('id'), status: 'canceled' }));

/* ---------- Error handling ---------- */
app.notFound((c) => c.json({ code: 'NOT_FOUND', message: 'Rota não encontrada.', request_id: rid(c) }, 404));
app.onError((err, c) => { console.error(err); return c.json({ code: 'INTERNAL_ERROR', message: 'Erro interno.', request_id: rid(c) }, 500); });

export default app;
export { app };
