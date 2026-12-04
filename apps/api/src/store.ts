import { randomUUID } from 'node:crypto';
import { discoverCompanies, type DiscoveredCompany } from './discovery';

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
  email?: string;
  website?: string;
  sourceId?: string;
  sourceUrl?: string;
  sourceDate?: string;
  evidence?: string[];
  osmId?: string;
  address?: string;
  lat?: number;
  lon?: number;
  mapsUrl?: string;
  instagram?: string;
  notes?: string;
  updatedAt?: string;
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
  meta?: Record<string, unknown>;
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
  addedCount?: number;
  duplicates?: number;
  source?: string;
  sources?: string[];
  warnings?: string[];
  geo?: { city: string; state: string; lat: number; lon: number; displayName: string };
  error?: string;
  summary?: string;
  note?: string;
  results?: Array<{ id: string; name: string; segment: string; city: string; status: string; score: number }>;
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
    const now = isoNow();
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
      ...(input.email ? { email: String(input.email).slice(0, 120) } : {}),
      ...(input.website ? { website: String(input.website).slice(0, 300) } : {}),
      ...(input.instagram ? { instagram: String(input.instagram).slice(0, 300) } : {}),
      ...(input.sourceId ? { sourceId: String(input.sourceId).slice(0, 200) } : {}),
      ...(input.sourceUrl ? { sourceUrl: String(input.sourceUrl).slice(0, 400) } : {}),
      ...(input.sourceDate ? { sourceDate: String(input.sourceDate).slice(0, 40) } : {}),
      ...(Array.isArray(input.evidence) ? { evidence: input.evidence.slice(0, 12).map(String) } : {}),
      ...(input.osmId ? { osmId: String(input.osmId).slice(0, 60) } : {}),
      ...(input.address ? { address: String(input.address).slice(0, 220) } : {}),
      ...(typeof input.lat === 'number' ? { lat: input.lat } : {}),
      ...(typeof input.lon === 'number' ? { lon: input.lon } : {}),
      ...(input.mapsUrl ? { mapsUrl: String(input.mapsUrl).slice(0, 400) } : {}),
      ...(input.notes ? { notes: String(input.notes).slice(0, 500) } : {}),
      createdAt: now,
      updatedAt: now,
    };
    this.companies.unshift(c);
    return c;
  }
  updateCompany(id: string, patch: Partial<Company>) {
    const c = this.getCompany(id);
    if (!c) return null;
    const allowed: (keyof Company)[] = ['name','segment','city','state','status','confidence','score','phone','hasWhatsapp','source','email','website','instagram','address','notes'];
    for (const k of allowed) {
      if (!(k in patch)) continue;
      const v = (patch as any)[k];
      if (v === undefined) continue;
      (c as any)[k] = typeof v === 'string' ? v.slice(0, 300) : v;
    }
    c.name = String(c.name).slice(0,120);
    c.score = Math.max(0, Math.min(100, Number(c.score)));
    c.confidence = Math.max(0, Math.min(100, Number(c.confidence)));
    c.updatedAt = isoNow();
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
  async createSearch(filters: Record<string, unknown>, actor: string) {
    const city = String(filters.city || '').trim();
    const segment = String(filters.segment || 'Serviços').trim() || 'Serviços';
    const statusFilter = String(filters.status || 'Sem site').trim() || 'Sem site';
    const limitRaw = Number(filters.limit ?? 30);
    const limit = Number.isFinite(limitRaw) ? Math.max(5, Math.min(60, Math.round(limitRaw))) : 30;

    const run: SearchRun = {
      id: uid('sr'),
      filters: { city, segment, status: statusFilter, limit },
      status: 'running',
      createdAt: isoNow(),
      resultCount: 0,
      addedCount: 0,
      duplicates: 0,
      source: 'OpenStreetMap',
    };
    this.searches.unshift(run);
    this.addSecurityEvent({ type: 'search_started', severity: 'info', detail: `Pesquisa iniciada: ${segment} em ${city || '—'}`, actor });

    if (!city) {
      run.status = 'failed';
      run.completedAt = isoNow();
      run.error = 'Informe uma cidade para pesquisar.';
      run.summary = run.error;
      this.addAudit(actor, 'search.failed', 'search', run.error);
      return run;
    }

    try {
      const discovered = await discoverCompanies({ city, segment, status: statusFilter, limit });
      const items = Array.isArray((discovered as any)?.items) ? discovered.items : Array.isArray(discovered) ? (discovered as any) : [];
      const added: Company[] = [];
      let duplicates = 0;

      for (const d of items) {
        if (this.isDuplicateCompany(d)) { duplicates++; continue; }
        const company = this.createCompany({
          name: d.name,
          segment: d.segment || segment,
          city: d.city || city,
          state: d.state || '',
          status: d.status || statusFilter,
          confidence: Number(d.confidence || 70),
          score: Number(d.score || 60),
          phone: d.phone || '',
          email: d.email || '',
          website: d.website || '',
          instagram: d.instagram || '',
          hasWhatsapp: !!d.hasWhatsapp,
          source: d.source || discovered.source || 'OpenStreetMap',
          sourceId: d.sourceId,
          sourceUrl: d.sourceUrl,
          lat: d.lat,
          lon: d.lon,
          address: d.address,
          mapsUrl: d.mapsUrl,
          notes: d.notes,
        });
        added.push(company);
      }

      run.status = 'completed';
      run.completedAt = isoNow();
      run.resultCount = items.length;
      run.addedCount = added.length;
      run.duplicates = duplicates;
      run.source = discovered.source || 'OpenStreetMap';
      run.sources = discovered.sources || [];
      run.geo = discovered.geo;
      run.warnings = discovered.warnings || [];
      run.results = added.slice(0, 12).map((c) => ({ id: c.id, name: c.name, segment: c.segment, city: c.city, status: c.status, score: c.score }));
      run.note = discovered.warnings?.length ? discovered.warnings.join(' ') : undefined;
      run.summary = added.length
        ? `${added.length} empresa(s) nova(s) adicionada(s) de ${items.length} encontrada(s) em ${city}${run.warnings?.length ? ` (${run.warnings.length} aviso(s))` : ''}.`
        : items.length
          ? `${items.length} encontrada(s), mas todas já estavam cadastradas para ${city}.`
          : `Nenhuma empresa encontrada para "${segment}" em ${city}. Tente outro segmento, status ou cidade.`;

      this.addAudit(actor, 'search.create', 'search', `${segment} em ${city} (${run.addedCount} novas, ${run.duplicates} duplicadas)`);
      this.addSecurityEvent({ type: 'search_completed', severity: 'info', detail: run.summary, actor, meta: { runId: run.id, resultCount: run.resultCount, addedCount: run.addedCount } });
      return run;
    } catch (err) {
      run.status = 'failed';
      run.completedAt = isoNow();
      run.error = err instanceof Error ? err.message : 'Falha na pesquisa.';
      run.summary = run.error;
      this.addAudit(actor, 'search.failed', 'search', run.error);
      this.addSecurityEvent({ type: 'search_failed', severity: 'medium', detail: run.error, actor, meta: { runId: run.id } });
      return run;
    }
  }

  private isDuplicateCompany(d: DiscoveredCompany): boolean {
    if (d.sourceId && this.companies.some((c) => c.sourceId === d.sourceId)) return true;
    const name = d.name.toLowerCase().trim();
    const city = d.city.toLowerCase().trim();
    return this.companies.some((c) => c.name.toLowerCase().trim() === name && c.city.toLowerCase().trim() === city);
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
