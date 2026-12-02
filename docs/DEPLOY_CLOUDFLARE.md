# Deploy no Cloudflare — SVR Prospect

Arquitetura de produção: **um único Cloudflare Worker** serve a UI (assets estáticos de `apps/api/public`) e a API Hono no mesmo domínio.

## Deploy rápido

Pré-requisitos: Node 20+, conta Cloudflare, `wrangler` (via `npx`).

```bash
# na raiz do repo
npm install
npx wrangler login
npx wrangler deploy
```

Saída esperada: `https://svr-prospect-api.<seu-subdominio>.workers.dev`

## Verificação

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

> Também aceitam TOTP se você configurar o autenticador com os segredos definidos em `apps/api/src/store.ts` / `supabase/migrations/0003_seed_users.sql`. **Após o primeiro acesso, altere senhas e configure `AUTH_SECRET`.**

## Segredos (recomendado em produção)

```bash
npx wrangler secret put AUTH_SECRET          # string longa e aleatória (>= 32 chars)
npx wrangler secret put SUPABASE_URL         # opcional, para persistência real
npx wrangler secret put SUPABASE_ANON_KEY
npx wrangler secret put SUPABASE_SERVICE_ROLE_KEY
```

Sem `AUTH_SECRET`, o Worker usa um segredo de desenvolvimento embutido — **troque antes de uso real**.

## Persistência real (Supabase)

Sem Supabase configurado, os dados ficam em **memória no isolate do Worker** e podem resetar em cold start/redeploy. Para persistência real:

1. Crie projeto em https://supabase.com.
2. SQL Editor → rode as migrations em ordem: `0001_init.sql`, `0002_auth_tables.sql`, `0003_seed_users.sql`.
3. Configure os segredos do Worker (acima).
4. Auth → Providers: e-mail ativo, signup público desligado.

> O runtime da API atualmente usa store em memória para "rodar já". A integração Supabase no runtime é o próximo passo de hardening para persistência durável.

## Frontend separado (opcional — Cloudflare Pages)

Se preferir o React de `apps/web` em Pages separado:

```bash
npm run -w @svr/web build
npx wrangler pages deploy apps/web/dist --project-name svr-prospect
```

Env: `VITE_API_URL=https://svr-prospect-api.<seu-subdominio>.workers.dev`

## O que está funcional

- Login com MFA (TOTP/backup), sessão, logout, troca de senha
- Dashboard com KPIs derivados do estado real
- Empresas: listar, filtrar, buscar, adicionar, editar, remover, exportar CSV
- CRM Kanban: mover leads entre colunas, criar abordagem (cria conversa)
- Campanhas: criar, iniciar/pausar, métricas
- Conversas: inbox, leitura, envio de mensagens
- Automações: criar, ativar/pausar, executar
- Integrações: estado de configuração (requer credenciais externas para ativação real)
- Segurança: eventos, kill-switch (pausa campanhas e invalida sessões anteriores), export CSV
- Configurações: perfil, alteração de senha, limpeza de cache

## Limitações conhecidas

- **Persistência**: sem Supabase, dados são em memória (resetam em redeploy/cold start).
- **Integrações externas**: WhatsApp/Gmail/Instagram/Supabase exigem OAuth/credenciais reais.
- **Pesquisa**: sem fontes externas conectadas, gera leads de demonstração rotulados "Pesquisa interna (demo)".
- **Billing/gráficos históricos**: ilustrativos/hipotéticos conforme a especificação.

## Troubleshooting

- **404 na raiz**: confirme que está usando o `wrangler.toml` da raiz (tem `[assets]` apontando para `apps/api/public`).
- **Login falha**: confira se o deploy está atualizado; veja `npx wrangler tail`.
- **Sessão caiu após kill-switch**: comportamento esperado — faça login novamente.
- **Dados sumiram após deploy**: esperado com store em memória; configure Supabase para persistência.

## Checklist pós-deploy

- [ ] `/health` retorna `{"ok":true,...}`
- [ ] `/api` retorna status ok
- [ ] `/` carrega a UI de login
- [ ] Login com `marcos` / `nlyny` + MFA funciona
- [ ] Login com `thaynan` / `oynne` + MFA funciona
- [ ] `AUTH_SECRET` configurado (produção)
- [ ] Senhas/MFA seed trocados (produção)
- [ ] Segredos Supabase configurados (se usando persistência real)