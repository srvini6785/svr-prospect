-- Seed: dois usuários com senhas e MFA (demo). Ajustar hashes por execução real.
insert into user_profiles (user_id, organization_id, password_hash, mfa_enabled, mfa_secret) values
  ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222', '9141e0fa627c14d6d6289032e5023eba307bf19d5eceb218808cd34660711db3', true,  'NLYNYRE4MFRM'),
  ('33333333-3333-3333-3333-333333333333', '22222222-2222-2222-2222-222222222222', 'bd4044fb994b274177a2b78159880846ee0c8347ad5b05d69adb0e073cefcc8a', true,  'THAYNA4OMFRM');

insert into auth_sessions (token, user_id, organization_id) values
  ('seed_session_nlyny_0000000000000000000000000000000', '11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222');
