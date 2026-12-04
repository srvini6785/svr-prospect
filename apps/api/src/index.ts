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
  generateTotpSecret,
  buildOtpAuthUri,
  generateBackupCodes,
  type AuthContext,
  type TokenPayload,
} from './auth';
import { getStore, type Company } from './store';
import { discoverCompanies } from './discovery';

type Env = {
  Bindings: {
    ENVIRONMENT?: string;
    AUTH_SECRET?: string;
  };
};

const app = new Hono<Env>();
const store = getStore();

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
function rateLimitAuth(ip: string, limit = 30, windowMs = 60_000): boolean {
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
function now() { return Date.now(); }

function toAuthContext(u: any): AuthContext {
  return { userId: u.id, organizationId: u.organizationId, email: u.email, name: u.name, role: u.role, username: u.username };
}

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
  if (store.isNonceRevoked(payload.nonce)) return c.json({ code: 'UNAUTHORIZED', message: 'Sessão revogada.', request_id: rid(c) }, 401);
  if (store.isKilled(payload.iat)) return c.json({ code: 'UNAUTHORIZED', message: 'Sessão invalidada por kill-switch. Faça login novamente.', request_id: rid(c) }, 401);
  const u = store.getUserById(payload.uid);
  if (!u) return c.json({ code: 'UNAUTHORIZED', message: 'Usuário não encontrado.', request_id: rid(c) }, 401);
  return toAuthContext(u);
}

function getAuthPayload(c: any): TokenPayload | null {
  const token = getBearer(c);
  if (!token) return null;
  return verifyToken(token, c.env?.AUTH_SECRET);
}

function eventActor(ctx: AuthContext) { return ctx.name?.toLowerCase() || ctx.userId; }

function serializeCompany(c: Company) {
  return {
    id: c.id, name: c.name, segment: c.segment, city: c.city, state: c.state,
    status: c.status, confidence: c.confidence, score: c.score,
    phone: c.phone, hasWhatsapp: c.hasWhatsapp, source: c.source, createdAt: c.createdAt,
  };
}

function serializeEvent(e: any) {
  const at = e.at ? new Date(e.at) : new Date();
  const diffMs = Date.now() - at.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  const when = diffMin < 1 ? 'agora' : diffMin < 60 ? `há ${diffMin} min` : diffMin < 1440 ? `há ${Math.floor(diffMin/60)}h` : at.toLocaleDateString('pt-BR');
  return { id: e.id, type: e.type, severity: e.severity, detail: e.detail, actor: e.actor, when, at: e.at };
}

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
  const user = store.findUserByLogin(login);
  if (!user) {
    store.addSecurityEvent({ type: 'auth_failure', severity: 'medium', detail: `login inválido: ${login.slice(0,40)}`, actor: 'desconhecido' });
    return c.json({ code: 'INVALID_CREDENTIALS', message: 'Usuário ou senha incorretos.', request_id: rid(c) }, 401);
  }
  const hash = hashPassword(password);
  if (!safeEqual(hash, user.passwordHash)) {
    store.addSecurityEvent({ type: 'auth_failure', severity: 'medium', detail: 'senha incorreta', actor: user.username });
    return c.json({ code: 'INVALID_CREDENTIALS', message: 'Usuário ou senha incorretos.', request_id: rid(c) }, 401);
  }

  const challengePayload: TokenPayload = {
    uid: user.id, org: user.organizationId, email: user.email, name: user.name, role: user.role,
    type: 'mfa', iat: now(), exp: now() + 5 * 60 * 1000, nonce: randomNonce(),
  };
  const challenge = signToken(challengePayload, c.env?.AUTH_SECRET);
  store.addSecurityEvent({ type: 'mfa_challenge', severity: 'info', detail: 'desafio MFA emitido', actor: user.username });
  return c.json({ mfa_required: true, challenge, user: { name: user.name, username: user.username } });
});

app.post('/api/auth/mfa/verify', async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const challenge = String(body.challenge ?? '').trim();
  const code = String(body.code ?? '').replace(/\D/g, '').slice(0, 6);
  if (!challenge || !code) return c.json({ code: 'VALIDATION_ERROR', message: 'Informe o código MFA.', request_id: rid(c) }, 422);
  const payload = verifyToken(challenge, c.env?.AUTH_SECRET);
  if (!payload || payload.type !== 'mfa') return c.json({ code: 'MFA_INVALID', message: 'Desafio MFA inválido ou expirado. Faça login novamente.', request_id: rid(c) }, 401);
  if (store.isNonceRevoked(payload.nonce)) return c.json({ code: 'MFA_INVALID', message: 'Desafio MFA já utilizado.', request_id: rid(c) }, 401);
  const user = store.getUserById(payload.uid);
  if (!user) return c.json({ code: 'MFA_INVALID', message: 'Usuário não encontrado.', request_id: rid(c) }, 401);

  const isTotpValid = verifyTotp(user.mfaSecret, code, 1);
  const isBackupValid = user.backupCodes.some((bc) => safeEqual(code.replace(/\D/g,''), bc.replace(/\D/g,'')));
  if (!isTotpValid && !isBackupValid) {
    store.addSecurityEvent({ type: 'mfa_failure', severity: 'medium', detail: 'código MFA inválido', actor: user.username });
    return c.json({ code: 'MFA_INVALID', message: 'Código MFA inválido.', request_id: rid(c) }, 401);
  }

  // Revoke challenge nonce to prevent replay
  store.revokeNonce(payload.nonce);

  const sessionPayload: TokenPayload = {
    uid: user.id, org: user.organizationId, email: user.email, name: user.name, role: user.role,
    type: 'session', iat: now(), exp: now() + 8 * 60 * 60 * 1000, nonce: randomNonce(),
  };
  const token = signToken(sessionPayload, c.env?.AUTH_SECRET);
  store.addSecurityEvent({ type: 'login_success', severity: 'info', detail: `MFA validado · ${isBackupValid ? 'código de backup' : 'TOTP'}`, actor: user.username });
  store.addAudit(user.username, 'auth.login', 'session', 'Login com MFA');
  return c.json({ token, expires_at: new Date(sessionPayload.exp).toISOString(), user: toAuthContext(user) });
});

app.get('/api/auth/me', (c) => { const ctx = requireAuth(c); if (ctx instanceof Response) return ctx; return c.json({ user: ctx }); });
app.get('/api/me', (c) => { const ctx = requireAuth(c); if (ctx instanceof Response) return ctx; return c.json({ user: ctx }); });

app.post('/api/auth/logout', (c) => {
  const payload = getAuthPayload(c);
  if (payload?.nonce) {
    store.revokeNonce(payload.nonce);
    const u = store.getUserById(payload.uid);
    store.addSecurityEvent({ type: 'session_revoked', severity: 'info', detail: 'logout do usuário', actor: u?.username || 'unknown' });
    store.addAudit(u?.username || 'unknown', 'auth.logout', 'session', 'Logout');
  }
  return c.json({ ok: true });
});

app.post('/api/auth/change-password', async (c) => {
  const ctx = requireAuth(c); if (ctx instanceof Response) return ctx;
  const body = await c.req.json().catch(() => ({}));
  const current = String(body.currentPassword || '');
  const next = String(body.newPassword || '');
  if (!current || !next) return c.json({ code: 'VALIDATION_ERROR', message: 'Informe senha atual e nova senha.', request_id: rid(c) }, 422);
  if (next.length < 8) return c.json({ code: 'VALIDATION_ERROR', message: 'Nova senha deve ter ao menos 8 caracteres.', request_id: rid(c) }, 422);
  const user = store.getUserById(ctx.userId);
  if (!user) return c.json({ code: 'NOT_FOUND', message: 'Usuário não encontrado.', request_id: rid(c) }, 404);
  if (!safeEqual(hashPassword(current), user.passwordHash)) {
    store.addSecurityEvent({ type: 'auth_failure', severity: 'medium', detail: 'senha atual incorreta ao trocar senha', actor: user.username });
    return c.json({ code: 'INVALID_CREDENTIALS', message: 'Senha atual incorreta.', request_id: rid(c) }, 401);
  }
  user.passwordHash = hashPassword(next);
  store.addSecurityEvent({ type: 'password_changed', severity: 'info', detail: 'senha alterada pelo usuário', actor: user.username });
  store.addAudit(user.username, 'auth.password_change', 'user', 'Senha alterada');
  return c.json({ ok: true });
});

app.get('/api/auth/mfa/status', (c) => {
  const ctx = requireAuth(c); if (ctx instanceof Response) return ctx;
  const user = store.getUserById(ctx.userId);
  if (!user) return c.json({ code: 'NOT_FOUND', message: 'Usuário não encontrado.', request_id: rid(c) }, 404);
  return c.json({
    mfaEnabled: true,
    hasPending: !!user.pendingMfaSecret,
    backupCodesRemaining: user.backupCodes.length,
  });
});

app.post('/api/auth/mfa/setup', async (c) => {
  const ctx = requireAuth(c); if (ctx instanceof Response) return ctx;
  const body = await c.req.json().catch(() => ({}));
  const current = String(body.currentPassword || '');
  if (!current) return c.json({ code: 'VALIDATION_ERROR', message: 'Informe sua senha atual.', request_id: rid(c) }, 422);
  const user = store.getUserById(ctx.userId);
  if (!user) return c.json({ code: 'NOT_FOUND', message: 'Usuário não encontrado.', request_id: rid(c) }, 404);
  if (!safeEqual(hashPassword(current), user.passwordHash)) {
    store.addSecurityEvent({ type: 'auth_failure', severity: 'medium', detail: 'senha incorreta ao iniciar redefinição de 2FA', actor: user.username });
    return c.json({ code: 'INVALID_CREDENTIALS', message: 'Senha atual incorreta.', request_id: rid(c) }, 401);
  }
  const secret = generateTotpSecret(20);
  const backupCodes = generateBackupCodes(8);
  user.pendingMfaSecret = secret;
  user.pendingBackupCodes = backupCodes;
  const otpauth = buildOtpAuthUri(secret, user.email || user.username, 'SVR Prospect');
  store.addSecurityEvent({ type: 'mfa_setup_started', severity: 'info', detail: 'redefinição de 2FA iniciada (aguardando confirmação)', actor: user.username });
  store.addAudit(user.username, 'auth.mfa_setup_start', 'user', 'Início de redefinição 2FA');
  return c.json({ secret, otpauth, backupCodes });
});

app.post('/api/auth/mfa/confirm', async (c) => {
  const ctx = requireAuth(c); if (ctx instanceof Response) return ctx;
  const body = await c.req.json().catch(() => ({}));
  const code = String(body.code || '').replace(/\D/g, '').slice(0, 6);
  if (!code) return c.json({ code: 'VALIDATION_ERROR', message: 'Informe o código de 6 dígitos.', request_id: rid(c) }, 422);
  const user = store.getUserById(ctx.userId);
  if (!user) return c.json({ code: 'NOT_FOUND', message: 'Usuário não encontrado.', request_id: rid(c) }, 404);
  if (!user.pendingMfaSecret) return c.json({ code: 'MFA_NO_PENDING', message: 'Nenhuma redefinição de 2FA pendente. Inicie novamente.', request_id: rid(c) }, 400);
  if (!verifyTotp(user.pendingMfaSecret, code, 1)) {
    store.addSecurityEvent({ type: 'mfa_failure', severity: 'medium', detail: 'código inválido ao confirmar novo 2FA', actor: user.username });
    return c.json({ code: 'MFA_INVALID', message: 'Código inválido. Verifique o autenticador e tente novamente.', request_id: rid(c) }, 401);
  }
  user.mfaSecret = user.pendingMfaSecret;
  user.backupCodes = user.pendingBackupCodes && user.pendingBackupCodes.length ? user.pendingBackupCodes : user.backupCodes;
  delete user.pendingMfaSecret;
  delete user.pendingBackupCodes;
  store.addSecurityEvent({ type: 'mfa_reset', severity: 'info', detail: '2FA redefinido com sucesso', actor: user.username });
  store.addAudit(user.username, 'auth.mfa_reset', 'user', '2FA redefinido');
  return c.json({ ok: true });
});

/* ---------- Dashboard ---------- */

app.get('/api/dashboard', (c) => {
  const ctx = requireAuth(c); if (ctx instanceof Response) return ctx;
  return c.json(store.dashboard());
});

/* ---------- Companies ---------- */

app.get('/api/companies', (c) => {
  const ctx = requireAuth(c); if (ctx instanceof Response) return ctx;
  const q = c.req.query('q') || '';
  const status = c.req.query('status') || '';
  const minScore = Number(c.req.query('minScore') || 0);
  const items = store.listCompanies(q, status, minScore).map(serializeCompany);
  return c.json({ items, total: items.length });
});

app.post('/api/companies', async (c) => {
  const ctx = requireAuth(c); if (ctx instanceof Response) return ctx;
  const body = await c.req.json().catch(() => ({}));
  const name = String(body.name || '').trim();
  if (!name) return c.json({ code: 'VALIDATION_ERROR', message: 'Nome da empresa é obrigatório.', request_id: rid(c) }, 422);
  const company = store.createCompany({ ...body, name });
  store.addAudit(eventActor(ctx), 'company.create', company.id, company.name);
  store.addSecurityEvent({ type: 'company_created', severity: 'info', detail: `Empresa criada: ${company.name}`, actor: eventActor(ctx) });
  return c.json({ item: serializeCompany(company) }, 201);
});

app.patch('/api/companies/:id', async (c) => {
  const ctx = requireAuth(c); if (ctx instanceof Response) return ctx;
  const id = c.req.param('id');
  const body = await c.req.json().catch(() => ({}));
  const updated = store.updateCompany(id, body);
  if (!updated) return c.json({ code: 'NOT_FOUND', message: 'Empresa não encontrada.', request_id: rid(c) }, 404);
  store.addAudit(eventActor(ctx), 'company.update', id, updated.name);
  return c.json({ item: serializeCompany(updated) });
});

app.delete('/api/companies/:id', (c) => {
  const ctx = requireAuth(c); if (ctx instanceof Response) return ctx;
  const id = c.req.param('id');
  const ok = store.deleteCompany(id);
  if (!ok) return c.json({ code: 'NOT_FOUND', message: 'Empresa não encontrada.', request_id: rid(c) }, 404);
  store.addAudit(eventActor(ctx), 'company.delete', id, 'Empresa removida');
  store.addSecurityEvent({ type: 'company_deleted', severity: 'info', detail: `Empresa removida: ${id}`, actor: eventActor(ctx) });
  return c.json({ ok: true });
});

/* ---------- Searches ---------- */

app.get('/api/searches', (c) => {
  const ctx = requireAuth(c); if (ctx instanceof Response) return ctx;
  return c.json({ items: store.searches.slice(0, 50) });
});

app.post('/api/searches', async (c) => {
  const ctx = requireAuth(c); if (ctx instanceof Response) return ctx;
  const body = await c.req.json().catch(() => ({}));
  const filters = body.filters && typeof body.filters === 'object' ? body.filters : body;
  try {
    const run = await store.createSearch(filters, eventActor(ctx));
    // Always return the run so the SPA can render history/diagnostics, even on failure.
    if (run.status === 'failed') {
      const message = run.error || run.summary || 'Falha na pesquisa.';
      store.addSecurityEvent({ type: 'search_failed', severity: 'medium', detail: message, actor: eventActor(ctx) });
    }
    const httpStatus = run.status === 'failed' ? 200 : 201;
    return c.json({
      item: run,
      job_id: run.id,
      status: run.status,
      summary: run.summary,
      created: run.createdAt,
      total: run.resultCount,
      error: run.error || undefined,
    }, httpStatus);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Falha na pesquisa.';
    store.addSecurityEvent({ type: 'search_failed', severity: 'medium', detail: message, actor: eventActor(ctx) });
    return c.json({ code: 'SEARCH_FAILED', message, request_id: rid(c) }, 502);
  }
});

/* ---------- CRM / Kanban ---------- */

app.get('/api/crm/kanban', (c) => {
  const ctx = requireAuth(c); if (ctx instanceof Response) return ctx;
  return c.json({ columns: store.kanban });
});

app.post('/api/crm/kanban/move', async (c) => {
  const ctx = requireAuth(c); if (ctx instanceof Response) return ctx;
  const body = await c.req.json().catch(() => ({}));
  const itemId = String(body.itemId || '');
  const toColumnId = String(body.toColumnId || body.to || '');
  if (!itemId || !toColumnId) return c.json({ code: 'VALIDATION_ERROR', message: 'itemId e toColumnId são obrigatórios.', request_id: rid(c) }, 422);
  const result = store.moveKanban(itemId, toColumnId);
  if (!result) return c.json({ code: 'NOT_FOUND', message: 'Item ou coluna não encontrado.', request_id: rid(c) }, 404);
  store.addAudit(eventActor(ctx), 'crm.move', itemId, `Movido para ${toColumnId}`);
  return c.json({ ok: true, ...result, columns: store.kanban });
});

app.post('/api/crm/leads', async (c) => {
  const ctx = requireAuth(c); if (ctx instanceof Response) return ctx;
  const body = await c.req.json().catch(() => ({}));
  const companyId = String(body.companyId || '');
  const columnId = String(body.columnId || 'discovered');
  if (!companyId) return c.json({ code: 'VALIDATION_ERROR', message: 'companyId é obrigatório.', request_id: rid(c) }, 422);
  const item = store.addKanbanItem(companyId, columnId);
  if (!item) return c.json({ code: 'NOT_FOUND', message: 'Empresa não encontrada.', request_id: rid(c) }, 404);
  let conversation = null;
  if (['contacted','interested','proposal'].includes(columnId)) {
    conversation = store.ensureConversationForCompany(companyId);
  }
  store.addAudit(eventActor(ctx), 'crm.lead_add', companyId, `Lead em ${columnId}`);
  return c.json({ item, columns: store.kanban, conversation }, 201);
});

/* ---------- Campaigns ---------- */

app.get('/api/campaigns', (c) => {
  const ctx = requireAuth(c); if (ctx instanceof Response) return ctx;
  return c.json({ items: store.campaigns });
});

app.post('/api/campaigns', async (c) => {
  const ctx = requireAuth(c); if (ctx instanceof Response) return ctx;
  const body = await c.req.json().catch(() => ({}));
  const name = String(body.name || '').trim();
  if (!name) return c.json({ code: 'VALIDATION_ERROR', message: 'Nome da campanha é obrigatório.', request_id: rid(c) }, 422);
  const cp = store.createCampaign({ ...body, name });
  store.addAudit(eventActor(ctx), 'campaign.create', cp.id, cp.name);
  return c.json({ item: cp }, 201);
});

app.patch('/api/campaigns/:id', async (c) => {
  const ctx = requireAuth(c); if (ctx instanceof Response) return ctx;
  const id = c.req.param('id');
  const body = await c.req.json().catch(() => ({}));
  const cp = store.updateCampaign(id, body);
  if (!cp) return c.json({ code: 'NOT_FOUND', message: 'Campanha não encontrada.', request_id: rid(c) }, 404);
  store.addAudit(eventActor(ctx), 'campaign.update', id, `${cp.name} -> ${cp.status}`);
  return c.json({ item: cp });
});

app.post('/api/campaigns/:id/start', (c) => {
  const ctx = requireAuth(c); if (ctx instanceof Response) return ctx;
  const id = c.req.param('id');
  const existing = store.campaigns.find(x => x.id === id);
  if (!existing) return c.json({ code: 'NOT_FOUND', message: 'Campanha não encontrada.', request_id: rid(c) }, 404);
  const ch = (existing.channel || '').toLowerCase();
  const integ = store.integrations.find(i => (ch.includes('whatsapp') && i.name.toLowerCase().includes('whatsapp')) || (ch.includes('gmail') && i.name.toLowerCase().includes('gmail')) || (ch.includes('instagram') && i.name.toLowerCase().includes('instagram')));
  if (!integ || integ.status !== 'connected') {
    return c.json({ code: 'INTEGRATION_REQUIRED', message: `Conecte a integração ${existing.channel} antes de iniciar a campanha.`, request_id: rid(c) }, 409);
  }
  const cp = store.updateCampaign(id, { status: 'sent', delivered: existing.delivered || 0, replies: existing.replies || 0, rate: existing.rate });
  if (!cp) return c.json({ code: 'NOT_FOUND', message: 'Campanha não encontrada.', request_id: rid(c) }, 404);
  store.addSecurityEvent({ type: 'campaign_started', severity: 'info', detail: `Campanha iniciada: ${cp.name} (canal ${cp.channel})`, actor: eventActor(ctx) });
  store.addAudit(eventActor(ctx), 'campaign.start', id, cp.name);
  return c.json({ item: cp });
});

app.post('/api/campaigns/:id/pause', (c) => {
  const ctx = requireAuth(c); if (ctx instanceof Response) return ctx;
  const id = c.req.param('id');
  const cp = store.updateCampaign(id, { status: 'paused' });
  if (!cp) return c.json({ code: 'NOT_FOUND', message: 'Campanha não encontrada.', request_id: rid(c) }, 404);
  store.addAudit(eventActor(ctx), 'campaign.pause', id, cp.name);
  return c.json({ item: cp });
});

/* ---------- Conversations ---------- */

app.get('/api/conversations', (c) => {
  const ctx = requireAuth(c); if (ctx instanceof Response) return ctx;
  return c.json({ items: store.conversations });
});

app.post('/api/conversations', async (c) => {
  const ctx = requireAuth(c); if (ctx instanceof Response) return ctx;
  const body = await c.req.json().catch(() => ({}));
  const companyId = String(body.companyId || '');
  if (!companyId) return c.json({ code: 'VALIDATION_ERROR', message: 'companyId é obrigatório.', request_id: rid(c) }, 422);
  const cv = store.ensureConversationForCompany(companyId);
  if (!cv) return c.json({ code: 'NOT_FOUND', message: 'Empresa não encontrada.', request_id: rid(c) }, 404);
  store.addAudit(eventActor(ctx), 'conversation.create', cv.id, cv.name);
  return c.json({ item: cv }, 201);
});

app.post('/api/conversations/:id/read', (c) => {
  const ctx = requireAuth(c); if (ctx instanceof Response) return ctx;
  const cv = store.markConversationRead(c.req.param('id'));
  if (!cv) return c.json({ code: 'NOT_FOUND', message: 'Conversa não encontrada.', request_id: rid(c) }, 404);
  return c.json({ item: cv });
});

app.post('/api/conversations/:id/messages', async (c) => {
  const ctx = requireAuth(c); if (ctx instanceof Response) return ctx;
  const id = c.req.param('id');
  const body = await c.req.json().catch(() => ({}));
  const text = String(body.text || '').trim();
  if (!text) return c.json({ code: 'VALIDATION_ERROR', message: 'Mensagem vazia.', request_id: rid(c) }, 422);
  const msg = store.sendMessage(id, text);
  if (!msg) return c.json({ code: 'NOT_FOUND', message: 'Conversa não encontrada.', request_id: rid(c) }, 404);
  const cv = store.conversations.find(x=>x.id===id);
  store.addAudit(eventActor(ctx), 'message.send', id, text.slice(0,80));
  return c.json({ item: msg, conversation: cv });
});

/* ---------- Security ---------- */

app.get('/api/security/events', (c) => {
  const ctx = requireAuth(c); if (ctx instanceof Response) return ctx;
  return c.json({ items: store.securityEvents.slice(0, 100).map(serializeEvent) });
});

app.post('/api/security/kill-switch', (c) => {
  const ctx = requireAuth(c); if (ctx instanceof Response) return ctx;
  // Pause all active campaigns
  let paused = 0;
  for (const cp of store.campaigns) {
    if (cp.status === 'sent' || cp.status === 'queued') { cp.status = 'paused'; paused++; }
  }
  store.activateKillSwitch();
  store.addSecurityEvent({ type: 'kill_switch', severity: 'critical', detail: `Kill-switch acionado · ${paused} campanhas pausadas · sessões anteriores invalidadas`, actor: eventActor(ctx) });
  store.addAudit(eventActor(ctx), 'security.kill_switch', 'system', `${paused} campanhas pausadas; sessões invalidadas`);
  return c.json({ ok: true, paused, sessions_revoked: true });
});

/* ---------- Automations ---------- */

app.get('/api/automations', (c) => {
  const ctx = requireAuth(c); if (ctx instanceof Response) return ctx;
  return c.json({ items: store.automations });
});

app.post('/api/automations', async (c) => {
  const ctx = requireAuth(c); if (ctx instanceof Response) return ctx;
  const body = await c.req.json().catch(() => ({}));
  const name = String(body.name || '').trim();
  if (!name) return c.json({ code: 'VALIDATION_ERROR', message: 'Nome é obrigatório.', request_id: rid(c) }, 422);
  const a = store.createAutomation({ name, status: 'paused' });
  store.addAudit(eventActor(ctx), 'automation.create', a.id, a.name);
  store.addSecurityEvent({ type: 'automation_created', severity: 'info', detail: `Automação criada: ${a.name}`, actor: eventActor(ctx) });
  return c.json({ item: a }, 201);
});

app.patch('/api/automations/:id', async (c) => {
  const ctx = requireAuth(c); if (ctx instanceof Response) return ctx;
  const id = c.req.param('id');
  const body = await c.req.json().catch(() => ({}));
  const a = store.updateAutomation(id, body);
  if (!a) return c.json({ code: 'NOT_FOUND', message: 'Automação não encontrada.', request_id: rid(c) }, 404);
  store.addAudit(eventActor(ctx), 'automation.update', id, `${a.name} -> ${a.status}`);
  store.addSecurityEvent({ type: 'automation_updated', severity: 'info', detail: `${a.name}: ${a.status}`, actor: eventActor(ctx) });
  return c.json({ item: a });
});

app.post('/api/automations/:id/run', (c) => {
  const ctx = requireAuth(c); if (ctx instanceof Response) return ctx;
  const id = c.req.param('id');
  const a = store.automations.find(x=>x.id===id);
  if (!a) return c.json({ code: 'NOT_FOUND', message: 'Automação não encontrada.', request_id: rid(c) }, 404);
  a.lastRun = 'agora';
  a.runsToday += 1;
  store.addAudit(eventActor(ctx), 'automation.run', id, a.name);
  store.addSecurityEvent({ type: 'automation_run', severity: 'info', detail: `Execução manual: ${a.name}`, actor: eventActor(ctx) });
  return c.json({ item: a, ok: true });
});

/* ---------- Integrations ---------- */

app.get('/api/integrations', (c) => {
  const ctx = requireAuth(c); if (ctx instanceof Response) return ctx;
  return c.json({ items: store.integrations });
});

app.patch('/api/integrations/:id', async (c) => {
  const ctx = requireAuth(c); if (ctx instanceof Response) return ctx;
  const id = c.req.param('id');
  const body = await c.req.json().catch(() => ({}));
  const i = store.updateIntegration(id, body);
  if (!i) return c.json({ code: 'NOT_FOUND', message: 'Integração não encontrada.', request_id: rid(c) }, 404);
  store.addAudit(eventActor(ctx), 'integration.update', id, `${i.name} -> ${i.status}`);
  store.addSecurityEvent({ type: 'integration_updated', severity: 'info', detail: `${i.name}: ${i.status}`, actor: eventActor(ctx) });
  return c.json({ item: i });
});

/* ---------- Billing ---------- */

app.get('/api/billing', (c) => {
  const ctx = requireAuth(c); if (ctx instanceof Response) return ctx;
  const d = store.dashboard();
  return c.json({
    plan: { name: 'Agency', price: 249.9, currency: 'BRL', interval: 'month', status: 'active' },
    usage: { searches: store.searches.length, messages: store.conversations.reduce((a,cv)=>a+cv.messages.filter(m=>m.from==='us').length,0), companies: d.kpis.companies },
    nextBillingDate: '2026-01-01',
  });
});

/* ---------- Profile ---------- */

app.get('/api/profile', (c) => {
  const ctx = requireAuth(c); if (ctx instanceof Response) return ctx;
  const u = store.getUserById(ctx.userId);
  if (!u) return c.json({ code: 'NOT_FOUND', message: 'Usuário não encontrado.', request_id: rid(c) }, 404);
  return c.json({ user: { ...toAuthContext(u), username: u.username, mfaEnabled: true } });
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
  const run = await store.createSearch(parsed.data, 'api');
  return c.json({ job_id: run.id, status: run.status }, 202);
});

app.get('/v1/jobs/:id', (c) => {
  const run = store.searches.find(s => s.id === c.req.param('id'));
  if (!run) return c.json({ id: c.req.param('id'), status: 'not_found', progress: 0 }, 404);
  return c.json({ id: run.id, status: run.status, progress: run.status === 'completed' ? 100 : 0, resultCount: run.resultCount });
});

app.get('/v1/leads', (c) => {
  const items = store.listCompanies(c.req.query('q') || '', c.req.query('status') || '', Number(c.req.query('minScore') || 0));
  return c.json({ items: items.map(serializeCompany), next_cursor: null, limit: 20 });
});

app.post('/v1/campaigns/:id/start', (c) => {
  const idempotency = c.req.header('idempotency-key');
  if (!idempotency) return c.json({ code: 'MISSING_IDEMPOTENCY', message: 'idempotency-key required', request_id: rid(c) }, 400);
  const cp = store.updateCampaign(c.req.param('id'), { status: 'queued' });
  return c.json({ campaign_id: c.req.param('id'), status: cp?.status || 'queued' });
});

app.post('/v1/webhooks/:provider', async (c) => c.json({ received: true }));
app.post('/v1/jobs/:id/cancel', (c) => c.json({ id: c.req.param('id'), status: 'canceled' }));

/* ---------- Error handling ---------- */
app.notFound((c) => c.json({ code: 'NOT_FOUND', message: 'Rota não encontrada.', request_id: rid(c) }, 404));
app.onError((err, c) => { console.error(err); return c.json({ code: 'INTERNAL_ERROR', message: 'Erro interno.', request_id: rid(c) }, 500); });

export default app;
export { app };
