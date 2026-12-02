# SVR Prospect

Plataforma de inteligência comercial: descoberta de empresas, qualificação, CRM, campanhas, inbox, automações e segurança — construída para rodar já no Cloudflare Workers.

## Status atual

- **UI de produção**: SPA servida pelo Worker em `apps/api/public/index.html` (mesmo domínio da API).
- **API**: Hono + Zod em `apps/api/src`, com auth MFA, CRUD de empresas, kanban, campanhas, conversas, automações, integrações, eventos de segurança e kill-switch.
- **Estado**: em memória por padrão (reseta em cold start/redeploy). Para persistência real, conecte Supabase e aplique as migrations em `supabase/migrations`.
- **Auth seed**: `marcos / nlyny` (owner, backup MFA `847291`) e `thaynan / oynne` (admin, backup MFA `563084`).

## Stack

- **Frontend**: SPA estática (HTML/CSS/JS) servida via Workers Assets. App React/Vite opcional em `apps/web`.
- **Backend**: Hono, Zod, Cloudflare Workers (`nodejs_compat`).
- **Dados alvo**: Supabase (Postgres/Auth/RLS) — migrations incluídas.
- **Testes**: Vitest.

## Rodar local

```bash
npm install
npx wrangler dev
```

Acesse o endereço local exibido pelo Wrangler. Login: `marcos` / `nlyny` + MFA `847291`.

## Deploy (Cloudflare)

```bash
npm install
npx wrangler login
npx wrangler secret put AUTH_SECRET   # recomendado (>= 32 chars)
npx wrangler deploy
```

Detalhes em [`docs/DEPLOY_CLOUDFLARE.md`](docs/DEPLOY_CLOUDFLARE.md).

## Estrutura

```
apps/
  api/          # Worker Hono + SPA pública em public/
  web/          # App React/Vite (opcional)
supabase/
  migrations/   # Schema, auth, seed
docs/
tests/
```

## Segurança

- MFA obrigatório no login (TOTP ou código de backup).
- Tokens de sessão assinados (HMAC SHA-256), revogação em logout e kill-switch.
- Headers de segurança (CSP, X-Frame-Options, etc.).
- Rate limit best-effort em `/api/auth/*`.
- RLS deny-by-default no schema Supabase.
- **Troque senhas, segredos MFA e `AUTH_SECRET` antes de uso real.**

## Limitações conhecidas

- Sem Supabase configurado, os dados ficam em memória no isolate do Worker (não persistem entre deploys/cold starts).
- Integrações WhatsApp/Gmail/Instagram/Supabase são estados de configuração — exigem credenciais/OAuth para ativação real.
- A pesquisa cria leads de demonstração rotulados como "Pesquisa interna (demo)" quando não há fontes externas conectadas.
- Alguns painéis (gráficos históricos) são ilustrativos. O billing é hipotético conforme a especificação.

Veja `SVR_Prospect_Especificacao_Expandida.pdf` para a visão completa do produto.