-- Storage RLS tests for encrypted file attachments. Run with `npm run test:db`.
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

-- Fixtures ------------------------------------------------------------------
insert into auth.users (id, email, email_confirmed_at, aud, role) values
  ('00000000-0000-0000-0000-00000000000a', 'owner@test.dev', now(), 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000000b', 'stranger@test.dev', now(), 'authenticated', 'authenticated');
insert into public.allowed_emails (email) values ('owner@test.dev');

create function pg_temp.login(uid text) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
$$;

select is(
  (select public from storage.buckets where id = 'vault-files'), false,
  'the vault-files bucket is private');

-- Owner -----------------------------------------------------------------------
select pg_temp.login('00000000-0000-0000-0000-00000000000a');

select lives_ok(
  $$ insert into storage.objects (bucket_id, name)
     values ('vault-files', '00000000-0000-0000-0000-00000000000a/3f2b8c1e-4d5a-4b6c-8d7e-9f0a1b2c3d4e') $$,
  'owner uploads into their own folder');
select is((select count(*) from storage.objects where bucket_id = 'vault-files')::int, 1,
  'owner reads their files');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name)
     values ('vault-files', '00000000-0000-0000-0000-00000000000b/3f2b8c1e-4d5a-4b6c-8d7e-9f0a1b2c3d4f') $$,
  '42501', null, 'owner cannot upload into another user''s folder');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name)
     values ('vault-files', '3f2b8c1e-4d5a-4b6c-8d7e-9f0a1b2c3d50') $$,
  '42501', null, 'owner cannot upload outside a folder');
update storage.objects set name = name || '-x' where bucket_id = 'vault-files';
select is(
  (select count(*) from storage.objects where bucket_id = 'vault-files' and name like '%-x')::int,
  0, 'objects cannot be modified (no update policy)');

-- Stranger (signed in, not allowed) ----------------------------------------
select pg_temp.login('00000000-0000-0000-0000-00000000000b');
select is((select count(*) from storage.objects where bucket_id = 'vault-files')::int, 0,
  'stranger sees no files');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name)
     values ('vault-files', '00000000-0000-0000-0000-00000000000b/3f2b8c1e-4d5a-4b6c-8d7e-9f0a1b2c3d51') $$,
  '42501', null, 'stranger cannot upload, even into their own folder');

-- Anonymous ---------------------------------------------------------------------
select set_config('role', 'anon', true);
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select is((select count(*) from storage.objects where bucket_id = 'vault-files')::int, 0,
  'anonymous users see no files');

select * from finish();
rollback;
