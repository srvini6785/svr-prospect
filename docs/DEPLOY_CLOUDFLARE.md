# Deploy no Cloudflare — SVR Prospect

Guia para colocar a versão de produção no ar. Arquitetura atual: **um único Worker** serve a UI (assets estáticos) e a API no mesmo domínio.

## Deploy rápido (recomendado)

Pré-requisitos: Node 20+, conta Cloudflare gratuita, `wrangler` (via `npx`).

```bash
# na raiz do repo
npm install
npx wrangler login
npx wrangler deploy
```

Saída esperada: `https://svr-prospect-api.<seu-subdominio>.workers.dev`

Teste:

```bash
curl https://svr-prospect-api.<seu-subdominio>.workers.dev/health
# {"ok":true,"service":"svr-prospect-api"}

curl https://svr-prospect-api.<seu-subdominio>.workers.dev/api
# {"service":"svr-prospect-api","status":"ok","version":"1.0.0","health":"/health"}
```

Abra a URL raiz no navegador — a UI de login deve carregar.

## Usuários iniciais (seed)

| Usuário | Senha | Código MFA (backup) | Papel |
|---------|-------|---------------------|-------|
| `marcos` | `nlyny` | `847291` | owner |
| `thaynan` | `oynne` | `563084` | admin |

> Também aceitam TOTP se você configurar o autenticador com os segredos definidos em `apps/api/src/index.ts` / `supabase/migrations/0003_seed_users.sql`. Após o primeiro acesso, altere senhas e segredos e configure `AUTH_SECRET`.

## Segredos (recomendado em produção)

```bash
npx wrangler secret put AUTH_SECRET          # string longa e aleatória (>= 32 chars)
npx wrangler secret put SUPABASE_URL         # opcional, para persistência real
npx wrangler secret put SUPABASE_ANON_KEY
npx wrangler secret put SUPABASE_SERVICE_ROLE_KEY
```

Sem `AUTH_SECRET`, o Worker usa um segredo de desenvolvimento embutido — troque antes de uso real.

## Supabase (persistência real)

1. Crie projeto em https://supabase.com.
2. SQL Editor → rode as migrations em ordem: `0001_init.sql`, `0002_auth_tables.sql`, `0003_seed_users.sql`.
3. Configure os segredos do Worker (acima).
4. Auth → Providers: e-mail ativo, signup público desligado.

## Frontend separado (opcional — Cloudflare Pages)

Se preferir o React de `apps/web` em Pages separado:

```bash
cd apps/web
npm install
npm run build
npx wrangler pages deploy dist --project-name svr-prospect
```

Config no Pages (Git): Root `apps/web`, Build `npm run build`, Output `dist`, Node 20.  
Env: `VITE_API_URL=https://svr-prospect-api.<seu-subdominio>.workers.dev`

## Troubleshooting

- **404 na raiz**: confirme que está usando o `wrangler.toml` da raiz (tem `[assets]` apontando para `apps/api/public`).
- **Login não funciona entre requisições**: certifique-se de que o deploy inclui a versão atual da API (tokens de sessão são stateless/HMAC).
- **`Error: No such module "hono"`**: rode `npm install` na raiz.
- **Quer forçar novo deploy**: `npx wrangler deploy`.
- **Ver logs**: `npx wrangler tail`.

## Checklist pós-deploy

- [ ] `/health` retorna `{"ok":true,...}`
- [ ] `/api` retorna status ok
- [ ] `/` carrega a UI de login
- [ ] Login com `marcos` / `nlyny` + código `847291` funciona
- [ ] Login com `thaynan` / `oynne` + código `563084` funciona
- [ ] `AUTH_SECRET` configurado (produção)
- [ ] Segredos Supabase configurados (se usando persistência real)
