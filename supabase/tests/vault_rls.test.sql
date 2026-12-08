-- Row-level security tests. Run with `npm run test:db` (needs `supabase start`).
begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

-- Fixtures ------------------------------------------------------------------
insert into auth.users (id, email, email_confirmed_at, aud, role) values
  ('00000000-0000-0000-0000-00000000000a', 'owner@test.dev', now(), 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000000b', 'stranger@test.dev', now(), 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000000c', 'unverified@test.dev', null, 'authenticated', 'authenticated');
insert into public.allowed_emails (email) values ('owner@test.dev'), ('unverified@test.dev');

create function pg_temp.login(uid text) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
$$;

-- Owner -----------------------------------------------------------------------
select pg_temp.login('00000000-0000-0000-0000-00000000000a');

select lives_ok(
  $$ insert into public.vaults (kdf, salt, key_check)
     values ('{"name":"PBKDF2"}', 'c2FsdA==', '{"iv":"aXY=","data":"ZGF0YQ=="}') $$,
  'owner creates their vault');
select is((select count(*) from public.vaults)::int, 1, 'owner reads their vault');
select lives_ok(
  $$ insert into public.vault_items (encrypted, v) values ('{"iv":"aXY=","data":"ZGF0YQ=="}', 1) $$,
  'owner creates an item');
select is((select count(*) from public.vault_items)::int, 1, 'owner reads their items');
select lives_ok(
  $$ select public.rekey_vault(
       '{"kdf":{"name":"PBKDF2"},"salt":"bmV3","keyCheck":{"iv":"aXY=","data":"bmV3"}}',
       (select jsonb_agg(jsonb_build_object('id', id, 'encrypted', '{"iv":"aXY=","data":"bmV3"}'::jsonb))
          from public.vault_items)) $$,
  'owner re-keys the vault');
select is((select salt from public.vaults), 'bmV3', 're-key swapped the salt');
select throws_ok(
  $$ select public.rekey_vault(
       '{"kdf":{},"salt":"eA==","keyCheck":{"iv":"aXY=","data":"eA=="}}',
       '[{"id":"00000000-0000-0000-0000-0000000000ff","encrypted":{"iv":"aXY=","data":"eA=="}}]') $$,
  'P0001', null, 're-key with an unknown item rolls back');
select is((select salt from public.vaults), 'bmV3', 'failed re-key left the vault untouched');

-- Shape checks: no plaintext or extra fields.
select throws_ok(
  $$ insert into public.vault_items (encrypted, v) values ('"plain"', 1) $$,
  '23514', null, 'rejects a non-object payload');
select throws_ok(
  $$ insert into public.vault_items (encrypted, v)
     values ('{"iv":"aXY=","data":"ZA==","title":"leak"}', 1) $$,
  '23514', null, 'rejects extra payload fields');

-- Vault metadata can't be deleted.
select throws_ok($$ delete from public.vaults $$, '42501', null, 'owner cannot delete the vault');

select lives_ok($$ delete from public.vault_items $$, 'owner deletes items');

-- Stranger (signed in, not allowed) ----------------------------------------
select pg_temp.login('00000000-0000-0000-0000-00000000000b');
select is((select count(*) from public.vaults)::int, 0, 'stranger sees no vaults');
select throws_ok(
  $$ insert into public.vaults (kdf, salt, key_check)
     values ('{}', 'eA==', '{"iv":"aXY=","data":"eA=="}') $$,
  '42501', null, 'stranger cannot create a vault, even their own');

-- Allowed email that isn't confirmed ----------------------------------------
select pg_temp.login('00000000-0000-0000-0000-00000000000c');
select is(public.is_vault_user(), false, 'unconfirmed email is not a vault user');

-- Anonymous keep-alive ping --------------------------------------------------
select set_config('role', 'anon', true);
select lives_ok($$ select public.keep_alive() $$, 'anon can call keep_alive');

select * from finish();
rollback;
