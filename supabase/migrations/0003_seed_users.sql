-- Seed: dois usuários protegidos (Marcos / Thaynan)
-- Senhas (apenas para referência do owner, NÃO armazenar em claro em produção):
--   marcos  / nlyny
--   thaynan / oynne

-- Organização
insert into organizations (id, name, slug, plan)
values ('22222222-2222-2222-2222-222222222222', 'SVR Agência', 'svr-agencia', 'agency')
on conflict (id) do nothing;

-- Usuários (auth.users espelho mínimo / tabela local users)
insert into users (id, email)
values
  ('11111111-1111-1111-1111-111111111111', 'marcos@svrprospect.com'),
  ('33333333-3333-3333-3333-333333333333', 'thaynan@svrprospect.com')
on conflict (id) do nothing;

-- Memberships
insert into memberships (id, organization_id, user_id, role)
values
  ('44444444-4444-4444-4444-444444444444', '22222222-2222-2222-2222-222222222222', '11111111-1111-1111-1111-111111111111', 'owner'),
  ('55555555-5555-5555-5555-555555555555', '22222222-2222-2222-2222-222222222222', '33333333-3333-3333-3333-333333333333', 'admin')
on conflict (id) do nothing;

-- Perfis com senha hash (sha256) + MFA TOTP secret (base32)
-- marcos / nlyny
-- thaynan / oynne
insert into user_profiles (user_id, organization_id, email, password_hash, mfa_enabled, mfa_secret)
values
  ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222', 'marcos@svrprospect.com',  '58c9592cee9217572475d3e3046d9356f75d79b5e8790f4a44f147fc5637fbf4', true, 'JBSWY3DPEHPK3PXP'),
  ('33333333-3333-3333-3333-333333333333', '22222222-2222-2222-2222-222222222222', 'thaynan@svrprospect.com', '06acc70339bf626fa438232b9db0212253696c3ae067bdf07db822f8331780ac', true, 'KRSXG5CTMVRXEZLU')
on conflict (user_id, organization_id) do update
  set email = excluded.email,
      password_hash = excluded.password_hash,
      mfa_enabled = excluded.mfa_enabled,
      mfa_secret = excluded.mfa_secret;
