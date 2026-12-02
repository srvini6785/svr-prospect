import { useEffect, useState } from 'react';
import { getMe, login, verifyMfa } from './lib/api';

type Tab = 'overview' | 'companies' | 'crm' | 'campaigns' | 'conversations' | 'automations' | 'analytics' | 'security' | 'integrations' | 'billing';

type User = { userId: string; organizationId: string; email: string; name: string; role: string };

const NAV: Array<{ v: Tab; label: string; badge?: string; section?: string }> = [
  { v: 'overview', label: 'Visão geral', section: 'Operação' },
  { v: 'companies', label: 'Empresas', badge: '486' },
  { v: 'crm', label: 'CRM' },
  { v: 'campaigns', label: 'Campanhas' },
  { v: 'conversations', label: 'Conversas', badge: '3' },
  { v: 'automations', label: 'Automações', section: 'Inteligência' },
  { v: 'analytics', label: 'Analytics' },
  { v: 'security', label: 'Segurança', section: 'Sistema' },
  { v: 'integrations', label: 'Integrações' },
  { v: 'billing', label: 'Faturamento' },
];

const COMPANIES = [
  { name: 'Barbearia Nobre', segment: 'Beleza', city: 'Colombo', status: 'Sem site', score: 95, conf: 94 },
  { name: 'Studio Forma', segment: 'Academia', city: 'Curitiba', status: 'Fora do ar', score: 91, conf: 88 },
  { name: 'Oficina Prime', segment: 'Automotivo', city: 'Colombo', status: 'Redes sociais', score: 87, conf: 81 },
  { name: 'Padaria Trigo', segment: 'Alimentação', city: 'Curitiba', status: 'Site ok', score: 18, conf: 97 },
  { name: 'Clínica Vida', segment: 'Saúde', city: 'Colombo', status: 'Sem site', score: 93, conf: 76 },
  { name: 'Pet Amigo', segment: 'Pet shop', city: 'Curitiba', status: 'Desatualizado', score: 62, conf: 69 },
  { name: 'Auto Center Sul', segment: 'Automotivo', city: 'S. J. Pinhais', status: 'Fora do ar', score: 90, conf: 83 },
  { name: 'Café Aroma', segment: 'Alimentação', city: 'Colombo', status: 'Redes sociais', score: 85, conf: 72 },
];

const KANBAN = [
  { label: 'Descobertos', color: '#71717a', items: [{ n: 'Barbearia Nobre', s: 95, seg: 'Beleza' }, { n: 'Clínica Vida', s: 93, seg: 'Saúde' }] },
  { label: 'Contatados', color: '#60a5fa', items: [{ n: 'Studio Forma', s: 91, seg: 'Academia' }, { n: 'Café Aroma', s: 85, seg: 'Alimentação' }] },
  { label: 'Interessados', color: '#fbbf24', items: [{ n: 'Oficina Prime', s: 87, seg: 'Automotivo' }] },
  { label: 'Propostas', color: '#fb923c', items: [{ n: 'Auto Center Sul', s: 90, seg: 'Automotivo' }] },
  { label: 'Fechados', color: '#22C55E', items: [{ n: 'Padaria Trigo', s: 18, seg: 'Alimentação' }] },
];

const CAMPAIGNS = [
  { name: 'Colombo · Barbearias', channel: 'WhatsApp', status: 'Enviada', delivered: 42, replies: 9, rate: '21%' },
  { name: 'Curitiba · Academias', channel: 'Gmail', status: 'Na fila', delivered: 0, replies: 0, rate: '—' },
  { name: 'Automotivo · Sul', channel: 'Instagram', status: 'Revisão', delivered: 0, replies: 0, rate: '—' },
];

const CONVERSATIONS = [
  { name: 'Barbearia Nobre', preview: 'Podemos ver a demonstração?', when: '2 min', unread: true },
  { name: 'Studio Forma', preview: 'Quanto custa o site?', when: '18 min', unread: true },
  { name: 'Oficina Prime', preview: 'Manda mais exemplos', when: '1h', unread: true },
  { name: 'Padaria Trigo', preview: 'Já temos site, obrigado.', when: '3h', unread: false },
];

const EVENTS = [
  { type: 'login_success', sev: 'info', detail: 'MFA validado · IP autorizado', actor: 'marcos', when: 'há 12 min' },
  { type: 'auth_failure', sev: 'medium', detail: 'senha incorreta · 3 tentativas', actor: 'desconhecido', when: 'há 40 min' },
  { type: 'rls_denied', sev: 'medium', detail: 'acesso cross-org bloqueado', actor: 'sistema', when: 'há 1h' },
  { type: 'session_revoked', sev: 'info', detail: 'dispositivo removido', actor: 'marcos', when: 'há 2h' },
];

function statusTag(s: string) {
  const g = s === 'Site ok' || s === 'Enviada' ? 'g' : s === 'Revisão' ? 'a' : '';
  return <span className={'tag ' + g}>{s}</span>;
}

export default function App() {
  const [token, setToken] = useState<string>(() => localStorage.getItem('svr_token') || '');
  const [user, setUser] = useState<User | null>(null);
  const [tab, setTab] = useState<Tab>('overview');
  const [step, setStep] = useState<'creds' | 'mfa'>('creds');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [mfaCode, setMfaCode] = useState('');
  const [challenge, setChallenge] = useState('');
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(false);
  const [booting, setBooting] = useState(true);
  const [showPass, setShowPass] = useState(false);

  useEffect(() => {
    const last = localStorage.getItem('svr_last_user');
    if (last) setUsername(last);
    if (!token) { setBooting(false); return; }
    getMe(token).then((d) => {
      if (d?.user) setUser(d.user);
      else { localStorage.removeItem('svr_token'); setToken(''); }
    }).catch(() => { localStorage.removeItem('svr_token'); setToken(''); })
      .finally(() => setBooting(false));
  }, [token]);

  async function onLogin() {
    setErr(''); setLoading(true);
    localStorage.setItem('svr_last_user', username.trim());
    try {
      const d = await login(username, password, true);
      if (d.mfa_required && d.challenge) { setChallenge(d.challenge); setStep('mfa'); }
      else if (d.token && d.user) { localStorage.setItem('svr_token', d.token); setToken(d.token); setUser(d.user as User); }
      else setErr(d.message || 'Usuário ou senha incorretos.');
    } catch (e: any) { setErr(e.message || 'Falha no login.'); }
    finally { setLoading(false); }
  }

  async function onVerifyMfa() {
    setErr(''); setLoading(true);
    try {
      const d = await verifyMfa(challenge, mfaCode);
      if (d.token && d.user) { localStorage.setItem('svr_token', d.token); setToken(d.token); setUser(d.user as User); }
      else setErr(d.message || 'Código MFA inválido.');
    } catch (e: any) { setErr(e.message || 'Código MFA inválido.'); }
    finally { setLoading(false); }
  }

  function logout() {
    localStorage.removeItem('svr_token');
    setToken(''); setUser(null); setStep('creds'); setMfaCode(''); setChallenge(''); setPassword(''); setErr('');
  }

  if (booting) {
    return <div className="login-wrap"><div style={{ color: 'var(--gray)' }}>Carregando...</div></div>;
  }

  if (!token || !user) {
    return (
      <div className="login-wrap">
        <div className="login-card">
          <div className="logo">S</div>
          <h2>Entrar na SVR Prospect</h2>
          <p>Acesso seguro à plataforma. Use suas credenciais.</p>
          {err && <div className="login-err">{err}</div>}
          {step === 'creds' ? (
            <>
              <div className="field"><label>Usuário ou e-mail</label><input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="marcos ou thaynan" autoComplete="username" /></div>
              <div className="field"><label>Senha</label><div style={{ position: 'relative' }}><input type={showPass ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Sua senha" autoComplete="current-password" onKeyDown={(e) => e.key === 'Enter' && onLogin()} style={{ paddingRight: 70 }} /><button type="button" onClick={() => setShowPass(v => !v)} style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: 'var(--gray)', cursor: 'pointer', fontSize: 12 }}>{showPass ? 'ocultar' : 'mostrar'}</button></div></div>
              <button className="btn" style={{ width: '100%', justifyContent: 'center' }} disabled={loading} onClick={onLogin}>{loading ? 'Aguarde…' : 'Continuar'}</button>
            </>
          ) : (
            <>
              <div style={{ background: 'rgba(249,115,22,.08)', border: '1px solid rgba(249,115,22,.2)', borderRadius: 10, padding: 12, marginBottom: 16, fontSize: 12.5, color: '#fed7aa' }}>
                <b style={{ color: '#fff' }}>{username}</b>, digite o código de 6 dígitos do seu autenticador (ou código de backup).
              </div>
              <div className="field"><label>Código MFA</label><input value={mfaCode} onChange={(e) => setMfaCode(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="000000" inputMode="numeric" maxLength={6} onKeyDown={(e) => e.key === 'Enter' && onVerifyMfa()} style={{ fontSize: 22, letterSpacing: 8, textAlign: 'center', fontFamily: "'JetBrains Mono', monospace" }} /></div>
              <button className="btn" style={{ width: '100%', justifyContent: 'center' }} disabled={loading} onClick={onVerifyMfa}>{loading ? 'Aguarde…' : 'Verificar e entrar'}</button>
              <button className="btn ghost" style={{ width: '100%', justifyContent: 'center', marginTop: 8 }} onClick={() => { setStep('creds'); setMfaCode(''); setErr(''); }}>Voltar</button>
            </>
          )}
          <div className="login-foot">SVR Prospect · acesso restrito · MFA obrigatório</div>
        </div>
      </div>
    );
  }

  let lastSection = '';
  return (
    <div className="app">
      <aside className="side">
        <div className="brand"><div className="logo">S</div><div><b>SVR Prospect</b><small>Inteligência comercial</small></div></div>
        <nav className="nav">
          {NAV.map((n) => {
            const showSec = n.section && n.section !== lastSection;
            if (n.section) lastSection = n.section;
            return (
              <span key={n.v}>
                {showSec && <div className="sec">{n.section}</div>}
                <a className={tab === n.v ? 'on' : ''} onClick={() => setTab(n.v)}>
                  <span>{n.label}</span>
                  {n.badge && <span className="badge">{n.badge}</span>}
                </a>
              </span>
            );
          })}
        </nav>
        <div className="side-foot">
          <div className="status"><span className="led"></span> Worker online</div>
          <div className="user"><div className="av">{(user.name || 'U').slice(0, 2).toUpperCase()}</div><div style={{ flex: 1 }}><b>{user.name}</b><small>{user.role} · SVR Agência</small></div></div>
          <button className="btn ghost" style={{ width: '100%', justifyContent: 'center', marginTop: 8 }} onClick={logout}>Sair</button>
        </div>
      </aside>
      <div className="main">
        <div className="topbar">
          <div className="search">Buscar empresas, leads, conversas…</div>
          <div className="topright"><div className="chip"><span className="led"></span>Online</div></div>
        </div>
        <div className="content">
          <div className="page-head"><h1>{NAV.find(n => n.v === tab)?.label}</h1><p>Painel operacional da SVR Prospect</p></div>

          {tab === 'overview' && <>
            <div className="grid4">
              <div className="card"><div className="k">Empresas</div><div className="v">1.284</div><div className="delta">▲ 8,2% vs mês anterior</div></div>
              <div className="card"><div className="k">Sem site</div><div className="v" style={{ color: 'var(--orange2)' }}>486</div><div className="delta">▲ 11,4% vs mês anterior</div></div>
              <div className="card"><div className="k">Interessados</div><div className="v">32</div><div className="delta">▲ 4 novos esta semana</div></div>
              <div className="card"><div className="k">Pipeline</div><div className="v">R$ 24,5k</div><div className="delta">▲ 6 propostas ativas</div></div>
            </div>
            <div className="panel"><div className="ph"><b>Temperatura dos leads</b></div>
              <table><thead><tr><th>Empresa</th><th>Status</th><th>Score</th></tr></thead><tbody>
                {COMPANIES.slice(0,5).map(c => <tr key={c.name}><td>{c.name}</td><td>{statusTag(c.status)}</td><td className="score">{c.score}</td></tr>)}
              </tbody></table>
            </div>
          </>}

          {tab === 'companies' && (
            <div className="panel"><div className="ph"><b>Empresas</b></div>
              <table><thead><tr><th>Empresa</th><th>Segmento</th><th>Cidade</th><th>Status</th><th>Confiança</th><th>Score</th></tr></thead><tbody>
                {COMPANIES.map(c => <tr key={c.name}><td><b>{c.name}</b></td><td>{c.segment}</td><td>{c.city}</td><td>{statusTag(c.status)}</td><td>{c.conf}%</td><td className="score">{c.score}</td></tr>)}
              </tbody></table>
            </div>
          )}

          {tab === 'crm' && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5,1fr)', gap: 12 }}>
              {KANBAN.map(col => (
                <div key={col.label} className="panel" style={{ margin: 0 }}>
                  <div className="ph"><b style={{ fontSize: 12 }}>{col.label}</b><span style={{ marginLeft: 'auto', fontSize: 11, color: 'var(--gray2)' }}>{col.items.length}</span></div>
                  <div style={{ padding: 10 }}>
                    {col.items.map(it => (
                      <div key={it.n} style={{ background: '#1a1a20', border: '1px solid #2d2d36', borderRadius: 10, padding: 11, marginBottom: 8 }}>
                        <div style={{ fontWeight: 600, fontSize: 12.5, marginBottom: 4 }}>{it.n}</div>
                        <div style={{ fontSize: 11, color: 'var(--gray2)' }}>{it.seg} · score {it.s}</div>
                        <div style={{ height: 3, borderRadius: 2, background: '#2a2a32', marginTop: 8 }}><div style={{ height: '100%', width: it.s + '%', background: col.color, borderRadius: 2 }} /></div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          {tab === 'campaigns' && (
            <div className="panel"><div className="ph"><b>Campanhas</b></div>
              <table><thead><tr><th>Nome</th><th>Canal</th><th>Estado</th><th>Entregues</th><th>Respostas</th><th>Taxa</th></tr></thead><tbody>
                {CAMPAIGNS.map(c => <tr key={c.name}><td><b>{c.name}</b></td><td>{c.channel}</td><td>{statusTag(c.status)}</td><td>{c.delivered}</td><td>{c.replies}</td><td className="score">{c.rate}</td></tr>)}
              </tbody></table>
            </div>
          )}

          {tab === 'conversations' && (
            <div className="panel"><div className="ph"><b>Inbox</b><span style={{ marginLeft: 'auto' }} className="tag">3 novas</span></div>
              <div>
                {CONVERSATIONS.map(c => (
                  <div key={c.name} style={{ padding: '14px 18px', borderBottom: '1px solid #1a1a20', display: 'flex', gap: 12, alignItems: 'center' }}>
                    <div className="av">{c.name.slice(0,2).toUpperCase()}</div>
                    <div style={{ flex: 1 }}><div style={{ fontWeight: 600, fontSize: 13 }}>{c.name} <span style={{ color: 'var(--gray2)', fontSize: 11, fontWeight: 400, marginLeft: 8 }}>{c.when}</span></div><div style={{ color: 'var(--gray)', fontSize: 12, marginTop: 2 }}>{c.preview}</div></div>
                    {c.unread && <span style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--orange)' }} />}
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'automations' && (<>
            <div className="grid4">
              <div className="card"><div className="k">Fluxos ativos</div><div className="v">3</div><div className="delta">2 pausados</div></div>
              <div className="card"><div className="k">Runs hoje</div><div className="v">18</div><div className="delta">94% sucesso</div></div>
              <div className="card"><div className="k">Aguardando</div><div className="v">1</div><div className="delta" style={{ color: 'var(--amber)' }}>ação pendente</div></div>
              <div className="card"><div className="k">Falhas 24h</div><div className="v" style={{ color: 'var(--red)' }}>2</div><div className="delta" style={{ color: 'var(--red)' }}>retry automático</div></div>
            </div>
            <div className="panel"><div className="ph"><b>Fluxo: Prospecção diária</b><span className="tag g" style={{ marginLeft: 8 }}>ativo</span></div>
              <div style={{ padding: 18, display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', fontSize: 13 }}>
                {['Agendar 9h','Pesquisar Colombo','Score > 80','Validar elegibilidade','Preparar abordagem','Registrar CRM'].map((s, i, arr) => (
                  <span key={s} style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
                    <span style={{ background: '#1f1f26', border: '1px solid var(--line2)', borderRadius: 10, padding: '10px 14px', fontWeight: 600 }}>{s}</span>
                    {i < arr.length - 1 && <span style={{ color: 'var(--gray2)' }}>→</span>}
                  </span>
                ))}
              </div>
            </div>
          </>)}

          {tab === 'analytics' && (<>
            <div className="grid4">
              <div className="card"><div className="k">Encontrados</div><div className="v">1.284</div></div>
              <div className="card"><div className="k">Elegíveis</div><div className="v">660</div></div>
              <div className="card"><div className="k">Vendas</div><div className="v" style={{ color: 'var(--green)' }}>13</div></div>
              <div className="card"><div className="k">CAC</div><div className="v">R$ 42</div></div>
            </div>
            <div className="panel"><div className="ph"><b>Funil</b></div>
              <div style={{ padding: 18 }}>
                {[['Descobertos',1284],['Contatados',660],['Interessados',148],['Propostas',42],['Fechados',13]].map(([l,v]) => (
                  <div key={String(l)} style={{ marginBottom: 10 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 4 }}><span style={{ color: 'var(--gray)' }}>{l}</span><b>{v as number}</b></div>
                    <div style={{ height: 8, background: '#1a1a20', borderRadius: 4 }}><div style={{ height: '100%', width: Math.max((v as number)/1284*100,4)+'%', background: 'var(--orange)', borderRadius: 4 }} /></div>
                  </div>
                ))}
              </div>
            </div>
          </>)}

          {tab === 'security' && (<>
            <div className="grid4">
              <div className="card"><div className="k">Sessões ativas</div><div className="v">4</div><div className="delta">todas com MFA</div></div>
              <div className="card"><div className="k">Logins 24h</div><div className="v">12</div><div className="delta">3 dispositivos</div></div>
              <div className="card"><div className="k">Falhas auth</div><div className="v" style={{ color: 'var(--red)' }}>2</div><div className="delta" style={{ color: 'var(--red)' }}>rate-limit ativo</div></div>
              <div className="card"><div className="k">Bloqueios RLS</div><div className="v" style={{ color: 'var(--amber)' }}>7</div><div className="delta">isolamento ok</div></div>
            </div>
            <div className="panel"><div className="ph"><b>Eventos de segurança</b></div>
              <table><thead><tr><th>Tipo</th><th>Severidade</th><th>Detalhe</th><th>Ator</th><th>Quando</th></tr></thead><tbody>
                {EVENTS.map((e, i) => <tr key={i}><td style={{ fontFamily: 'var(--font-mono, monospace)', fontSize: 12 }}>{e.type}</td><td><span className={'tag ' + (e.sev === 'info' ? 'g' : 'a')}>{e.sev}</span></td><td>{e.detail}</td><td>{e.actor}</td><td>{e.when}</td></tr>)}
              </tbody></table>
            </div>
          </>)}

          {tab === 'integrations' && (
            <div className="panel"><div className="ph"><b>Integrações</b></div>
              <table><thead><tr><th>Serviço</th><th>Status</th><th>Detalhes</th></tr></thead><tbody>
                {([['WhatsApp Business','Conectado','Webhooks ativos · modelos aprovados'],['Gmail','Conectado','gmail.send · refresh token rotativo'],['Instagram Profissional','Pendente','Aguardando aprovação de permissões'],['Supabase','Conectado','RLS ativo · 30 tabelas']] as [string,string,string][]).map(([name, st, detail]) => (
                  <tr key={name}><td><b>{name}</b></td><td>{statusTag(st)}</td><td style={{ color: 'var(--gray)' }}>{detail}</td></tr>
                ))}
              </tbody></table>
            </div>
          )}

          {tab === 'billing' && (<>
            <div className="grid4">
              <div className="card"><div className="k">Plano atual</div><div className="v" style={{ fontSize: 22 }}>Agency</div><div className="delta">R$ 249,90/mês</div></div>
              <div className="card"><div className="k">Próxima cobrança</div><div className="v" style={{ fontSize: 20 }}>01 jan</div></div>
              <div className="card"><div className="k">Uso — buscas</div><div className="v">4.2k</div></div>
              <div className="card"><div className="k">Uso — mensagens</div><div className="v">148</div></div>
            </div>
            <div className="panel"><div className="ph"><b>Planos</b></div>
              <table><thead><tr><th>Plano</th><th>Preço</th><th>Perfil</th><th>Estado</th></tr></thead><tbody>
                {([['Free','R$ 0','avaliação limitada','disponível'],['Starter','R$ 39,90','freelancer','disponível'],['Professional','R$ 99,90','automações','disponível'],['Agency','R$ 249,90','equipes','atual']] as [string,string,string,string][]).map(([plan, price, profile, state]) => (
                  <tr key={plan}><td><b>{plan}</b></td><td>{price}</td><td style={{ color: 'var(--gray)' }}>{profile}</td><td>{statusTag(state === 'atual' ? 'Enviada' : state)}</td></tr>
                ))}
              </tbody></table>
            </div>
          </>)}

        </div>
      </div>
    </div>
  );
}
