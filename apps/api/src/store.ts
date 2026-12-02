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
  pendingMfaSecret?: string;
  pendingBackupCodes?: string[];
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
  { id: 'c1', name: 'Empresa Exemplo A', segment: 'Beleza', city: 'Colombo', state: 'PR', status: 'Sem site', confidence: 90, score: 92, phone: '(41) 90000-0001', hasWhatsapp: true, source: 'Exemplo', createdAt: isoNow() },
  { id: 'c2', name: 'Empresa Exemplo B', segment: 'Alimentação', city: 'Curitiba', state: 'PR', status: 'Fora do ar', confidence: 85, score: 88, phone: '(41) 90000-0002', hasWhatsapp: true, source: 'Exemplo', createdAt: isoNow() },
  { id: 'c3', name: 'Empresa Exemplo C', segment: 'Automotivo', city: 'Colombo', state: 'PR', status: 'Redes sociais', confidence: 78, score: 74, phone: '(41) 90000-0003', hasWhatsapp: false, source: 'Exemplo', createdAt: isoNow() },
];

const DEFAULT_KANBAN: KanbanColumn[] = [
  { id: 'discovered', label: 'Descobertos', color: '#71717a', items: [
    { id: 'k1', companyId: 'c1', name: 'Empresa Exemplo A', score: 92, segment: 'Beleza' },
    { id: 'k2', companyId: 'c2', name: 'Empresa Exemplo B', score: 88, segment: 'Alimentação' },
    { id: 'k3', companyId: 'c3', name: 'Empresa Exemplo C', score: 74, segment: 'Automotivo' },
  ] },
  { id: 'contacted', label: 'Contatados', color: '#60a5fa', items: [] },
  { id: 'interested', label: 'Interessados', color: '#fbbf24', items: [] },
  { id: 'proposal', label: 'Propostas', color: '#fb923c', items: [] },
  { id: 'closed', label: 'Fechados', color: '#22C55E', items: [] },
];

function clone<T>(v: T): T { return JSON.parse(JSON.stringify(v)); }

class Store {
  users: UserRecord[] = [];
  companies: Company[] = clone(DEFAULT_COMPANIES);
  kanban: KanbanColumn[] = clone(DEFAULT_KANBAN);
  campaigns: Campaign[] = [];
  conversations: Conversation[] = [];
  securityEvents: SecurityEvent[] = [];
  automations: Automation[] = [
    { id: 'a1', name: 'Prospecção diária', status: 'paused', lastRun: 'nunca', runsToday: 0, successRate: 0 },
    { id: 'a2', name: 'Reavaliação semanal', status: 'paused', lastRun: 'nunca', runsToday: 0, successRate: 0 },
    { id: 'a3', name: 'Follow-up interessado', status: 'paused', lastRun: 'nunca', runsToday: 0, successRate: 0 },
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
