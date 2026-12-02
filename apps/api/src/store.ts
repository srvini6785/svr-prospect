import { randomUUID } from 'node:crypto';

export type Role = 'owner' | 'admin' | 'manager' | 'operator' | 'analyst' | 'viewer';

export interface UserRecord {
  id: string;
  organizationId: string;
  email: string;
  username: string;
  name: string;
  role: Role;
  passwordHash: string;
  mfaSecret: string;
  backupCodes: string[];
}

export interface Company {
  id: string;
  name: string;
  segment: string;
  city: string;
  state: string;
  status: string;
  confidence: number;
  score: number;
  phone: string;
  hasWhatsapp: boolean;
  source: string;
  createdAt: string;
}

export interface KanbanItem {
  id: string;
  companyId: string;
  name: string;
  score: number;
  segment: string;
}

export interface KanbanColumn {
  id: string;
  label: string;
  color: string;
  items: KanbanItem[];
}

export interface Campaign {
  id: string;
  name: string;
  channel: string;
  status: 'draft' | 'review' | 'queued' | 'sent' | 'paused';
  delivered: number;
  replies: number;
  rate: number | null;
  createdAt: string;
}

export interface Message {
  id: string;
  from: 'us' | 'them';
  text: string;
  at: string;
}

export interface Conversation {
  id: string;
  companyId?: string;
  name: string;
  channel: string;
  preview: string;
  unread: boolean;
  stage: string;
  messages: Message[];
  updatedAt: string;
}

export interface SecurityEvent {
  id: string;
  type: string;
  severity: 'info' | 'medium' | 'high' | 'critical';
  detail: string;
  actor: string;
  at: string; // ISO
}

export interface Automation {
  id: string;
  name: string;
  status: 'active' | 'paused';
  lastRun: string;
  runsToday: number;
  successRate: number;
}

export interface Integration {
  id: string;
  name: string;
  status: 'connected' | 'pending' | 'disconnected';
  detail: string;
}

export interface SearchRun {
  id: string;
  filters: Record<string, unknown>;
  status: 'pending' | 'running' | 'completed' | 'failed' | 'canceled';
  createdAt: string;
  completedAt?: string;
  resultCount: number;
}

export interface AuditEntry {
  id: string;
  actor: string;
  action: string;
  resource: string;
  detail: string;
  at: string;
}

function isoNow() { return new Date().toISOString(); }
function uid(prefix: string) { return `${prefix}_${randomUUID().slice(0, 8)}`; }

const DEFAULT_COMPANIES: Company[] = [
  { id: 'c1', name: 'Barbearia Nobre', segment: 'Beleza', city: 'Colombo', state: 'PR', status: 'Sem site', confidence: 94, score: 95, phone: '(41) 99812-3344', hasWhatsapp: true, source: 'CNPJ aberto', createdAt: isoNow() },
  { id: 'c2', name: 'Studio Forma', segment: 'Academia', city: 'Curitiba', state: 'PR', status: 'Fora do ar', confidence: 88, score: 91, phone: '(41) 99722-1100', hasWhatsapp: true, source: 'OSM', createdAt: isoNow() },
  { id: 'c3', name: 'Oficina Prime', segment: 'Automotivo', city: 'Colombo', state: 'PR', status: 'Redes sociais', confidence: 81, score: 87, phone: '(41) 99601-7788', hasWhatsapp: true, source: 'CNPJ aberto', createdAt: isoNow() },
  { id: 'c4', name: 'Padaria Trigo', segment: 'Alimentação', city: 'Curitiba', state: 'PR', status: 'Site ok', confidence: 97, score: 18, phone: '(41) 3333-2200', hasWhatsapp: false, source: 'OSM', createdAt: isoNow() },
  { id: 'c5', name: 'Clínica Vida', segment: 'Saúde', city: 'Colombo', state: 'PR', status: 'Sem site', confidence: 76, score: 93, phone: '(41) 99550-1234', hasWhatsapp: true, source: 'CNPJ aberto', createdAt: isoNow() },
  { id: 'c6', name: 'Pet Amigo', segment: 'Pet shop', city: 'Curitiba', state: 'PR', status: 'Desatualizado', confidence: 69, score: 62, phone: '(41) 99444-5678', hasWhatsapp: true, source: 'OSM', createdAt: isoNow() },
  { id: 'c7', name: 'Auto Center Sul', segment: 'Automotivo', city: 'São José dos Pinhais', state: 'PR', status: 'Fora do ar', confidence: 83, score: 90, phone: '(41) 99333-9012', hasWhatsapp: true, source: 'CNPJ aberto', createdAt: isoNow() },
  { id: 'c8', name: 'Café Aroma', segment: 'Alimentação', city: 'Colombo', state: 'PR', status: 'Redes sociais', confidence: 72, score: 85, phone: '(41) 99222-3456', hasWhatsapp: true, source: 'OSM', createdAt: isoNow() },
  { id: 'c9', name: 'Studio Pilates', segment: 'Fitness', city: 'Curitiba', state: 'PR', status: 'Sem site', confidence: 80, score: 89, phone: '(41) 99111-7890', hasWhatsapp: true, source: 'CNPJ aberto', createdAt: isoNow() },
  { id: 'c10', name: 'Mecânica Rápida', segment: 'Automotivo', city: 'Colombo', state: 'PR', status: 'Fora do ar', confidence: 66, score: 88, phone: '(41) 3344-5566', hasWhatsapp: false, source: 'CNPJ aberto', createdAt: isoNow() },
];

const DEFAULT_KANBAN: KanbanColumn[] = [
  { id: 'discovered', label: 'Descobertos', color: '#71717a', items: [{ id: 'k1', companyId: 'c1', name: 'Barbearia Nobre', score: 95, segment: 'Beleza' }, { id: 'k2', companyId: 'c5', name: 'Clínica Vida', score: 93, segment: 'Saúde' }, { id: 'k3', companyId: 'c6', name: 'Pet Amigo', score: 62, segment: 'Pet shop' }] },
  { id: 'contacted', label: 'Contatados', color: '#60a5fa', items: [{ id: 'k4', companyId: 'c2', name: 'Studio Forma', score: 91, segment: 'Academia' }, { id: 'k5', companyId: 'c8', name: 'Café Aroma', score: 85, segment: 'Alimentação' }] },
  { id: 'interested', label: 'Interessados', color: '#fbbf24', items: [{ id: 'k6', companyId: 'c3', name: 'Oficina Prime', score: 87, segment: 'Automotivo' }, { id: 'k7', companyId: 'c9', name: 'Studio Pilates', score: 89, segment: 'Fitness' }] },
  { id: 'proposal', label: 'Propostas', color: '#fb923c', items: [{ id: 'k8', companyId: 'c7', name: 'Auto Center Sul', score: 90, segment: 'Automotivo' }] },
  { id: 'closed', label: 'Fechados', color: '#22C55E', items: [{ id: 'k9', companyId: 'c4', name: 'Padaria Trigo', score: 18, segment: 'Alimentação' }] },
];

function clone<T>(v: T): T { return JSON.parse(JSON.stringify(v)); }

class Store {
  users: UserRecord[] = [];
  companies: Company[] = clone(DEFAULT_COMPANIES);
  kanban: KanbanColumn[] = clone(DEFAULT_KANBAN);
  campaigns: Campaign[] = [
    { id: 'cp1', name: 'Colombo · Barbearias', channel: 'WhatsApp', status: 'sent', delivered: 42, replies: 9, rate: 21, createdAt: isoNow() },
    { id: 'cp2', name: 'Curitiba · Academias', channel: 'Gmail', status: 'queued', delivered: 0, replies: 0, rate: null, createdAt: isoNow() },
    { id: 'cp3', name: 'Automotivo · Sul', channel: 'Instagram', status: 'review', delivered: 0, replies: 0, rate: null, createdAt: isoNow() },
  ];
  conversations: Conversation[] = [
    { id: 'cv1', companyId: 'c1', name: 'Barbearia Nobre', channel: 'WhatsApp', preview: 'Podemos ver a demonstração?', unread: true, stage: 'Interessado', updatedAt: isoNow(), messages: [
      { id: 'm1', from: 'them', text: 'Oi! Vi que vocês não têm site. Podemos ver a demonstração?', at: '14:22' },
      { id: 'm2', from: 'us', text: 'Claro! Segue o link privado, sem compromisso.', at: '14:24' },
      { id: 'm3', from: 'them', text: 'Gostei muito do layout. Quanto fica pra colocar no ar?', at: '14:31' },
    ]},
    { id: 'cv2', companyId: 'c2', name: 'Studio Forma', channel: 'Gmail', preview: 'Quanto custa o site?', unread: true, stage: 'Contatado', updatedAt: isoNow(), messages: [
      { id: 'm4', from: 'them', text: 'Quanto custa o site?', at: '13:10' },
    ]},
    { id: 'cv3', companyId: 'c3', name: 'Oficina Prime', channel: 'WhatsApp', preview: 'Manda mais exemplos', unread: true, stage: 'Interessado', updatedAt: isoNow(), messages: [
      { id: 'm5', from: 'them', text: 'Manda mais exemplos', at: '12:40' },
    ]},
    { id: 'cv4', companyId: 'c4', name: 'Padaria Trigo', channel: 'WhatsApp', preview: 'Já temos site, obrigado.', unread: false, stage: 'Fechado', updatedAt: isoNow(), messages: [
      { id: 'm6', from: 'them', text: 'Já temos site, obrigado.', at: '11:02' },
    ]},
  ];
  securityEvents: SecurityEvent[] = (() => {
    const t = Date.now();
    const ago = (min: number) => new Date(t - min * 60000).toISOString();
    return [
      { id: uid('se'), type: 'login_success', severity: 'info', detail: 'MFA validado · sessão iniciada', actor: 'marcos', at: ago(12) },
      { id: uid('se'), type: 'auth_failure', severity: 'medium', detail: 'senha incorreta · 3 tentativas', actor: 'desconhecido', at: ago(40) },
      { id: uid('se'), type: 'rls_denied', severity: 'medium', detail: 'acesso cross-org bloqueado', actor: 'sistema', at: ago(60) },
      { id: uid('se'), type: 'session_revoked', severity: 'info', detail: 'dispositivo removido', actor: 'marcos', at: ago(120) },
      { id: uid('se'), type: 'permission_change', severity: 'medium', detail: 'role: viewer → operator', actor: 'admin', at: ago(180) },
      { id: uid('se'), type: 'webhook_replay_blocked', severity: 'info', detail: 'evento duplicado descartado', actor: 'sistema', at: ago(300) },
    ];
  })();
  automations: Automation[] = [
    { id: 'a1', name: 'Prospecção diária', status: 'active', lastRun: 'há 4h', runsToday: 18, successRate: 94 },
    { id: 'a2', name: 'Reavaliação semanal', status: 'paused', lastRun: 'há 2 dias', runsToday: 0, successRate: 88 },
    { id: 'a3', name: 'Follow-up interessado', status: 'active', lastRun: 'há 1h', runsToday: 6, successRate: 100 },
  ];
  integrations: Integration[] = [
    { id: 'i1', name: 'WhatsApp Business', status: 'pending', detail: 'Aguardando configuração — conecte via Meta Business (OAuth oficial)' },
    { id: 'i2', name: 'Gmail', status: 'pending', detail: 'Aguardando configuração — conecte via Google OAuth (gmail.send)' },
    { id: 'i3', name: 'Instagram Profissional', status: 'pending', detail: 'Aguardando configuração — conecte via Meta OAuth' },
    { id: 'i4', name: 'Supabase', status: 'pending', detail: 'Aguardando configuração — defina SUPABASE_URL e chaves no Worker' },
  ];
  searches: SearchRun[] = [];
  audit: AuditEntry[] = [];
  revokedNonces = new Set<string>();
  killSwitchAt: number | null = null;

  constructor() {
    this.seedUsers();
  }

  seedUsers() {
    // Requested seed users (marcos/nlyny, thaynan/oynne)
    this.users = [
      {
        id: 'u_marcos', organizationId: 'org_svr', email: 'marcos@svrprospect.com', username: 'marcos', name: 'Marcos', role: 'owner',
        passwordHash: '58c9592cee9217572475d3e3046d9356f75d79b5e8790f4a44f147fc5637fbf4', // nlyny
        mfaSecret: 'JBSWY3DPEHPK3PXP',
        backupCodes: ['847291'],
      },
      {
        id: 'u_thaynan', organizationId: 'org_svr', email: 'thaynan@svrprospect.com', username: 'thaynan', name: 'Thaynan', role: 'admin',
        passwordHash: '06acc70339bf626fa438232b9db0212253696c3ae067bdf07db822f8331780ac', // oynne
        mfaSecret: 'KRSXG5CTMVRXEZLU',
        backupCodes: ['563084'],
      },
    ];
  }

  /* Users */
  findUserByLogin(login: string) {
    const v = login.trim().toLowerCase();
    return this.users.find((u) => u.username.toLowerCase() === v || u.email.toLowerCase() === v);
  }
  getUserById(id: string) { return this.users.find((u) => u.id === id); }

  /* Audit / security */
  addSecurityEvent(ev: Omit<SecurityEvent, 'id' | 'at'> & { at?: string }) {
    const entry: SecurityEvent = { id: uid('se'), at: ev.at || isoNow(), ...ev };
    this.securityEvents.unshift(entry);
    if (this.securityEvents.length > 200) this.securityEvents.length = 200;
    return entry;
  }
  addAudit(actor: string, action: string, resource: string, detail: string) {
    const e: AuditEntry = { id: uid('au'), actor, action, resource, detail, at: isoNow() };
    this.audit.unshift(e);
    if (this.audit.length > 500) this.audit.length = 500;
    return e;
  }

  /* Sessions */
  revokeNonce(nonce?: string) { if (nonce) this.revokedNonces.add(nonce); }
  isNonceRevoked(nonce?: string) { return !!nonce && this.revokedNonces.has(nonce); }
  activateKillSwitch() { this.killSwitchAt = Date.now(); }
  isKilled(iat?: number) { return this.killSwitchAt != null && (iat == null || iat < this.killSwitchAt); }

  /* Companies */
  listCompanies(q?: string, status?: string, minScore?: number) {
    let items = this.companies;
    if (q) { const qq = q.toLowerCase(); items = items.filter((x) => x.name.toLowerCase().includes(qq) || x.segment.toLowerCase().includes(qq) || x.city.toLowerCase().includes(qq)); }
    if (status) items = items.filter((x) => x.status.toLowerCase() === status.toLowerCase());
    if (minScore) items = items.filter((x) => x.score >= minScore);
    return items;
  }
  getCompany(id: string) { return this.companies.find((c) => c.id === id); }
  createCompany(input: Partial<Company>) {
    const c: Company = {
      id: uid('c'),
      name: String(input.name || 'Empresa sem nome').slice(0, 120),
      segment: String(input.segment || 'Outros').slice(0, 60),
      city: String(input.city || 'Colombo').slice(0, 60),
      state: String(input.state || 'PR').slice(0, 2).toUpperCase(),
      status: String(input.status || 'Sem site').slice(0, 40),
      confidence: Math.max(0, Math.min(100, Number(input.confidence ?? 70))),
      score: Math.max(0, Math.min(100, Number(input.score ?? 50))),
      phone: String(input.phone || '(41) 9xxxx-xxxx').slice(0, 30),
      hasWhatsapp: !!input.hasWhatsapp,
      source: String(input.source || 'Manual').slice(0, 60),
      createdAt: isoNow(),
    };
    this.companies.unshift(c);
    return c;
  }
  updateCompany(id: string, patch: Partial<Company>) {
    const c = this.getCompany(id);
    if (!c) return null;
    const allowed: (keyof Company)[] = ['name','segment','city','state','status','confidence','score','phone','hasWhatsapp','source'];
    for (const k of allowed) { if (k in patch) (c as any)[k] = (patch as any)[k]; }
    c.name = String(c.name).slice(0,120);
    c.score = Math.max(0, Math.min(100, Number(c.score)));
    c.confidence = Math.max(0, Math.min(100, Number(c.confidence)));
    return c;
  }
  deleteCompany(id: string) {
    const idx = this.companies.findIndex((c) => c.id === id);
    if (idx < 0) return false;
    const [removed] = this.companies.splice(idx, 1);
    const removedName = removed?.name ?? '';
    // remove from kanban
    for (const col of this.kanban) col.items = col.items.filter((i) => i.companyId !== id && i.name !== removedName);
    // update conversations
    this.conversations = this.conversations.filter((cv) => cv.companyId !== id);
    return true;
  }

  /* Kanban */
  moveKanban(itemId: string, toColumnId: string) {
    let found: KanbanItem | null = null;
    for (const col of this.kanban) {
      const idx = col.items.findIndex((i) => i.id === itemId);
      if (idx >= 0) { found = col.items.splice(idx, 1)[0] ?? null; break; }
    }
    if (!found) return null;
    const dest = this.kanban.find((c) => c.id === toColumnId);
    if (!dest) return null;
    dest.items.unshift(found);
    return { item: found, to: dest.id };
  }
  addKanbanItem(companyId: string, columnId = 'discovered') {
    const c = this.getCompany(companyId);
    if (!c) return null;
    // remove existing
    for (const col of this.kanban) col.items = col.items.filter((i) => i.companyId !== companyId);
    const dest = this.kanban.find((k) => k.id === columnId) || this.kanban[0];
    if (!dest) return null;
    const item: KanbanItem = { id: uid('k'), companyId: c.id, name: c.name, score: c.score, segment: c.segment };
    dest.items.unshift(item);
    return item;
  }

  /* Campaigns */
  createCampaign(input: Partial<Campaign>) {
    const c: Campaign = {
      id: uid('cp'),
      name: String(input.name || 'Nova campanha').slice(0, 120),
      channel: String(input.channel || 'WhatsApp').slice(0, 40),
      status: (['draft','review','queued','sent','paused'].includes(String(input.status)) ? input.status : 'review') as Campaign['status'],
      delivered: Number(input.delivered || 0),
      replies: Number(input.replies || 0),
      rate: input.rate == null ? null : Number(input.rate),
      createdAt: isoNow(),
    };
    this.campaigns.unshift(c);
    return c;
  }
  updateCampaign(id: string, patch: Partial<Campaign>) {
    const c = this.campaigns.find((x) => x.id === id);
    if (!c) return null;
    if (patch.name) c.name = String(patch.name).slice(0,120);
    if (patch.channel) c.channel = String(patch.channel).slice(0,40);
    if (patch.status && ['draft','review','queued','sent','paused'].includes(patch.status)) c.status = patch.status;
    if (patch.delivered != null) c.delivered = Number(patch.delivered);
    if (patch.replies != null) c.replies = Number(patch.replies);
    if (patch.rate !== undefined) c.rate = patch.rate == null ? null : Number(patch.rate);
    return c;
  }

  /* Conversations */
  sendMessage(conversationId: string, text: string) {
    const cv = this.conversations.find((c) => c.id === conversationId);
    if (!cv) return null;
    const at = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    const msg: Message = { id: uid('m'), from: 'us', text: String(text).slice(0, 2000), at };
    cv.messages.push(msg);
    cv.preview = msg.text.slice(0, 80);
    cv.unread = false;
    cv.updatedAt = isoNow();
    return msg;
  }
  markConversationRead(id: string) {
    const cv = this.conversations.find((c) => c.id === id);
    if (cv) cv.unread = false;
    return cv;
  }

  ensureConversationForCompany(companyId: string) {
    const existing = this.conversations.find((c) => c.companyId === companyId);
    if (existing) return existing;
    const co = this.getCompany(companyId);
    if (!co) return null;
    const cv: Conversation = {
      id: uid('cv'),
      companyId: co.id,
      name: co.name,
      channel: co.hasWhatsapp ? 'WhatsApp' : 'Gmail',
      preview: 'Novo lead — abordagem pendente',
      unread: false,
      stage: 'Contatado',
      updatedAt: isoNow(),
      messages: [{ id: uid('m'), from: 'us', text: `Olá, ${co.name}! Vi sua empresa e queria apresentar uma oportunidade.`, at: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) }],
    };
    this.conversations.unshift(cv);
    return cv;
  }

  /* Automations */
  createAutomation(input: Partial<Automation>) {
    const a: Automation = {
      id: uid('a'),
      name: String(input.name || 'Nova automação').slice(0, 120),
      status: input.status === 'active' ? 'active' : 'paused',
      lastRun: 'nunca',
      runsToday: 0,
      successRate: 100,
    };
    this.automations.unshift(a);
    return a;
  }
  updateAutomation(id: string, patch: Partial<Automation>) {
    const a = this.automations.find((x) => x.id === id);
    if (!a) return null;
    if (patch.status && ['active','paused'].includes(patch.status)) a.status = patch.status;
    if (patch.name) a.name = String(patch.name).slice(0,120);
    return a;
  }

  /* Integrations */
  updateIntegration(id: string, patch: Partial<Integration>) {
    const i = this.integrations.find((x) => x.id === id);
    if (!i) return null;
    if (patch.status && ['connected','pending','disconnected'].includes(patch.status)) i.status = patch.status;
    if (patch.detail) i.detail = String(patch.detail).slice(0,200);
    return i;
  }

  /* Searches */
  createSearch(filters: Record<string, unknown>, actor: string) {
    const run: SearchRun = { id: uid('sr'), filters, status: 'completed', createdAt: isoNow(), completedAt: isoNow(), resultCount: 0 };
    // Generate plausible demo leads based on filters - labeled honestly
    const city = String(filters.city || 'Colombo').split(',')[0]?.trim() || 'Colombo';
    const segment = String(filters.segment || 'Serviços').trim() || 'Serviços';
    const statusFilter = String(filters.status || 'Sem site').trim() || 'Sem site';
    const baseNames = ['Central', 'Premium', 'Express', 'Do Bairro', 'Prime', 'Master', 'Local', 'Top'];
    const count = 3;
    for (let i = 0; i < count; i++) {
      const suffix = baseNames[(Date.now() + i) % baseNames.length] ?? 'Central';
      const name = `${segment} ${suffix} ${city}`.slice(0, 60);
      // avoid exact dupes by name
      if (this.companies.some((c) => c.name.toLowerCase() === name.toLowerCase())) continue;
      const score = 55 + ((i * 13 + segment.length * 3) % 40);
      this.createCompany({
        name,
        segment,
        city,
        state: 'PR',
        status: statusFilter,
        confidence: 60 + ((i * 7) % 30),
        score,
        phone: '(41) 9xxxx-xxxx',
        hasWhatsapp: i % 2 === 0,
        source: `Pesquisa interna (demo) · ${new Date().toLocaleDateString('pt-BR')}`,
      });
      run.resultCount++;
    }
    this.searches.unshift(run);
    this.addAudit(actor, 'search.create', 'search', `${segment} em ${city} (${run.resultCount} resultados)`);
    this.addSecurityEvent({ type: 'search_run', severity: 'info', detail: `Pesquisa: ${segment} · ${city}`, actor });
    return run;
  }

  /* Dashboard */
  dashboard() {
    const total = this.companies.length;
    const noSite = this.companies.filter((c) => c.status !== 'Site ok').length;
    const interested = this.kanban.find((k) => k.id === 'interested')?.items.length || 0;
    const proposals = this.kanban.find((k) => k.id === 'proposal')?.items.length || 0;
    const closed = this.kanban.find((k) => k.id === 'closed')?.items.length || 0;
    const contacted = this.kanban.find((k) => k.id === 'contacted')?.items.length || 0;
    const discovered = this.kanban.find((k) => k.id === 'discovered')?.items.length || 0;
    const pipeline = proposals * 3500 + interested * 800;
    const sentCampaigns = this.campaigns.filter((c) => c.status === 'sent').length;
    const delivered = this.campaigns.reduce((a, c) => a + c.delivered, 0);
    const replies = this.campaigns.reduce((a, c) => a + c.replies, 0);
    return {
      kpis: { companies: total, noSite, interested, pipeline, proposals, closed, sentCampaigns, delivered, replies },
      funnel: [
        { label: 'Descobertos', value: discovered + contacted + interested + proposals + closed },
        { label: 'Contatados', value: contacted + interested + proposals + closed },
        { label: 'Interessados', value: interested + proposals + closed },
        { label: 'Propostas', value: proposals + closed },
        { label: 'Fechados', value: closed },
      ],
    };
  }
}

export const store = new Store();
export function getStore() { return store; }
