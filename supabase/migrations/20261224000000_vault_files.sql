-- Encrypted file attachments.
-- Files are encrypted in the browser, each with its own random key that only
-- exists inside the (encrypted) vault item. Storage only ever holds ciphertext,
-- uploaded as application/octet-stream under `<user id>/<random uuid>`, so
-- neither file names nor types reach the server.

-- Private bucket. 26 MiB leaves room for the encryption header on a 25 MB
-- file (the app enforces 25 MB). Supabase's free plan caps uploads at 50 MB.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('vault-files', 'vault-files', false, 27262976, array['application/octet-stream'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- The vault owner may read, upload and delete objects in their own folder.
-- No update policy: objects are immutable (a changed file is a new object).
create policy "vault owner reads files" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'vault-files'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select public.is_vault_user())
  );

create policy "vault owner uploads files" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'vault-files'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select public.is_vault_user())
  );

create policy "vault owner deletes files" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'vault-files'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select public.is_vault_user())
  );
