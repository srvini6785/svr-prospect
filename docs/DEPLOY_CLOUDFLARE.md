# Deploy no Cloudflare — SVR Prospect

Guia operacional completo. Orçamento zero: Pages (frontend) + Workers (API) + Supabase (banco/auth). Nada de cartão até você decidir.

Pré-requisitos:
- Node 20+
- Conta Cloudflare gratuita
- Projeto Supabase gratuito
- Wrangler instalado (`npm i -g wrangler`)

---

## 1. Supabase — banco e auth

1. Crie um projeto em https://supabase.com (região `sa-east-1` se disponível).
2. Painel → **SQL Editor** → cole e rode `supabase/migrations/0001_init.sql`.
3. Painel → **Settings → API** → copie:
   - Project URL → `SUPABASE_URL`
   - `anon` public key → `SUPABASE_ANON_KEY`
   - `service_role` key → `SUPABASE_SERVICE_ROLE_KEY` (**nunca** no frontend)
4. Painel → **Authentication → Providers**: e-mail ativo, signup público **desligado**.
5. Crie seu usuário manualmente em **Authentication → Users** e insira em `memberships` com role `owner`.

Teste rápido no SQL Editor:

```sql
select table_name from information_schema.tables
where table_schema = 'public' order by 1;
```

Deve listar as 30 tabelas. Confirme RLS ligado:

```sql
select relname, relrowsecurity from pg_class
where relkind = 'r' and relnamespace = 'public'::regnamespace;
```

`relrowsecurity` deve ser `true` em todas.

---

## 2. API — Cloudflare Workers

O `apps/api` usa Hono, que roda nativo no Workers.

### 2.1 Instalar dependências do Worker

```bash
cd apps/api
npm i hono zod
npm i -D wrangler @cloudflare/workers-types
```

### 2.2 `wrangler.toml`

Já existe na raiz do repositório apontando para `apps/api/src/worker.ts`. **Não rode `wrangler deploy` na raiz de um workspace sem esse arquivo** — o Wrangler reclama "run in the root of a workspace". O `wrangler.toml` da raiz resolve isso:

```toml
name = "svr-prospect-api"
main = "apps/api/src/worker.ts"
compatibility_date = "2026-01-01"
```

Cópia alternativa por app fica em `apps/api/wrangler.toml` — use com `--config apps/api/wrangler.toml`.

### 2.3 `src/worker.ts`

Adaptador fino — reaproveita o app Hono existente:

```ts
import app from './index';

export default app;
```

### 2.4 Login e deploy

```bash
cd apps/api
npx wrangler login
npx wrangler secret put SUPABASE_URL
npx wrangler secret put SUPABASE_ANON_KEY
npx wrangler secret put SUPABASE_SERVICE_ROLE_KEY
npx wrangler deploy
```

Saída: `https://svr-prospect-api.<seu-subdominio>.workers.dev`.

Teste:

```bash
curl https://svr-prospect-api.<seu>.workers.dev/health
```

Esperado: `{"ok":true,"service":"svr-prospect-api"}`.

**Limite Free:** 100k req/dia, 10ms CPU por request. Análise pesada fica no worker local, não aqui.

---

## 3. Frontend — Cloudflare Pages

> **404 ao abrir o site?** Quase sempre é uma destas três:
> 1. Root directory errado (deve ser `apps/web`, não a raiz do repo).
> 2. Output directory errado (deve ser `dist`, relativo ao root acima).
> 3. Projeto Pages vazio — o deploy do Worker não publica frontend.
>
> Se o 404 for em `*.workers.dev` na raiz `/`, é o Worker: ele responde JSON em `/`, não HTML. O site é o Pages.

### 3.1 Build

```bash
cd apps/web
npm i
npm run build
```

Gera `apps/web/dist`.

### 3.2 Deploy via Git (recomendado)

1. Suba o repo no GitHub.
2. Cloudflare Dashboard → **Workers & Pages → Create → Pages → Connect to Git**.
3. Configuração:
   - Root directory: `apps/web`
   - Build command: `npm run build`
   - Build output directory: `dist`
   - Node version: `20`
4. Variáveis de ambiente (Pages → Settings → Environment variables):
   - `VITE_API_URL` = URL do Worker acima

No código do `apps/web`, leia `import.meta.env.VITE_API_URL` para chamar a API.

### 3.3 Deploy direto (sem Git)

```bash
cd apps/web
npm run build
npx wrangler pages deploy dist --project-name svr-prospect
```

Saída: `https://svr-prospect.pages.dev`.

**Limite Free:** 500 builds/mês, banda ilimitada. HTTPS automático.

---

## 4. Variáveis por ambiente

| Variável | Onde | Valor |
|---|---|---|
| `SUPABASE_URL` | Worker secret | URL do projeto |
| `SUPABASE_ANON_KEY` | Worker secret | chave anon |
| `SUPABASE_SERVICE_ROLE_KEY` | Worker secret | chave service_role |
| `VITE_API_URL` | Pages env | URL do Worker |
| `SVR_API_URL` | `.env` local-worker | URL do Worker |
| `SVR_WORKER_TOKEN` | `.env` local-worker | token gerado |

Nunca commite `.env`. `.gitignore` já cobre.

---

## 5. Worker local (análise pesada)

Roda na sua máquina, fora do Cloudflare.

```bash
cd apps/local-worker
python -m venv .venv
.venv\Scripts\activate
pip install playwright && playwright install chromium
python main.py
```

Ele consulta a fila por conexão de saída (sem porta exposta) e devolve o resultado. Desligar o computador pausa o processamento — custo zero.

---

## 6. Checklist pós-deploy

- [ ] `/health` retorna ok no Worker
- [ ] Frontend carrega em `.pages.dev` com HTTPS
- [ ] Login falha com senha errada e sucesso com MFA
- [ ] `curl` de outro org retorna vazio (RLS)
- [ ] Nenhum secret no bundle: `grep -r "service_role" apps/web/dist` → vazio
- [ ] Worker local conecta e processa 1 job
- [ ] Kill-switch pausa campanhas

---

## 7. Custos reais

| Serviço | Plano Free | Custo |
|---|---|---|
| Pages | 500 builds/mês | R$ 0 |
| Workers | 100k req/dia, 10ms CPU | R$ 0 |
| Supabase | 500 MB db, 50k MAU | R$ 0 |
| GitHub Actions | 2000 min/mês | R$ 0 |

Estourou quota → serviço pausa, não cobra. Upgrade só manual.

---

## 8. Troubleshooting

- **`Error: No such module "hono"`** → rode `npm i` dentro de `apps/api`.
- **Workers CPU limit** → mova lógica pesada para o worker local.
- **RLS retorna vazio em tudo** → seu usuário não está em `memberships`.
- **Pages build falha em `tsc -b`** → rode `npm run build` local antes e corrija tipos.
- **CORS** → adicione middleware `cors()` no Hono restringindo à origem do Pages.
