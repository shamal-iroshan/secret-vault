-- Private single-user vault.
-- Postgres only ever stores ciphertext; row-level security makes sure only an
-- allowed, verified email can read or write it.

-- ---------------------------------------------------------------------------
-- Allow-list
-- ---------------------------------------------------------------------------
-- Add your email(s) here (lowercase). Keep in sync with the ALLOWED_EMAIL env var:
--   insert into public.allowed_emails (email) values ('you@example.com');
create table public.allowed_emails (
  email text primary key check (email = lower(email))
);
-- RLS on with no policies: clients can't read or change the list.
alter table public.allowed_emails enable row level security;

/** True when the caller is signed in with a confirmed, allowed email. */
create or replace function public.is_vault_user()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from auth.users u
    join public.allowed_emails a on a.email = lower(u.email)
    where u.id = auth.uid()
      and u.email_confirmed_at is not null
  );
$$;

revoke all on function public.is_vault_user() from public, anon;
grant execute on function public.is_vault_user() to authenticated;

/** An AES-GCM payload: exactly { iv, data }, both strings, size-limited. */
create or replace function public.is_payload(p jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case when jsonb_typeof(p) is distinct from 'object' then false else
    (select array_agg(k order by k) from jsonb_object_keys(p) k) = array['data', 'iv']
    and jsonb_typeof(p -> 'iv') = 'string' and length(p ->> 'iv') <= 64
    and jsonb_typeof(p -> 'data') = 'string' and length(p ->> 'data') <= 900000
  end;
$$;

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table public.vaults (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  kdf jsonb not null check (jsonb_typeof(kdf) = 'object'),
  salt text not null check (length(salt) <= 128),
  key_check jsonb not null check (public.is_payload(key_check)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.vault_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.vaults (user_id) on delete cascade,
  encrypted jsonb not null check (public.is_payload(encrypted)),
  v smallint not null default 1 check (v = 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index vault_items_user_id_idx on public.vault_items (user_id);

create trigger vaults_touch before update on public.vaults
  for each row execute function public.touch_updated_at();
create trigger vault_items_touch before update on public.vault_items
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------
alter table public.vaults enable row level security;
alter table public.vault_items enable row level security;

-- Vault metadata: owner can read, create, update. Never delete.
create policy "owner reads vault" on public.vaults
  for select to authenticated
  using (user_id = (select auth.uid()) and (select public.is_vault_user()));
create policy "owner creates vault" on public.vaults
  for insert to authenticated
  with check (user_id = (select auth.uid()) and (select public.is_vault_user()));
create policy "owner updates vault" on public.vaults
  for update to authenticated
  using (user_id = (select auth.uid()) and (select public.is_vault_user()))
  with check (user_id = (select auth.uid()));

-- Items: full CRUD for the owner.
create policy "owner reads items" on public.vault_items
  for select to authenticated
  using (user_id = (select auth.uid()) and (select public.is_vault_user()));
create policy "owner creates items" on public.vault_items
  for insert to authenticated
  with check (user_id = (select auth.uid()) and (select public.is_vault_user()));
create policy "owner updates items" on public.vault_items
  for update to authenticated
  using (user_id = (select auth.uid()) and (select public.is_vault_user()))
  with check (user_id = (select auth.uid()));
create policy "owner deletes items" on public.vault_items
  for delete to authenticated
  using (user_id = (select auth.uid()) and (select public.is_vault_user()));

-- Clients only touch these columns; ids, owners and timestamps are server-set.
revoke all on public.vaults, public.vault_items from anon, authenticated;
grant select on public.vaults, public.vault_items to authenticated;
grant insert (kdf, salt, key_check) on public.vaults to authenticated;
grant update (kdf, salt, key_check) on public.vaults to authenticated;
grant insert (encrypted, v) on public.vault_items to authenticated;
grant update (encrypted) on public.vault_items to authenticated;
grant delete on public.vault_items to authenticated;

-- ---------------------------------------------------------------------------
-- Atomic re-key
-- ---------------------------------------------------------------------------
-- Re-encrypts every item and swaps the vault's salt/key check in one
-- transaction, so the vault is never left half re-keyed. Runs as the caller,
-- so the RLS policies above still apply.
create or replace function public.rekey_vault(p_meta jsonb, p_items jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  expected int := jsonb_array_length(p_items);
  updated int;
begin
  if not public.is_vault_user() then
    raise exception 'not allowed' using errcode = '42501';
  end if;

  update public.vault_items i
     set encrypted = x.encrypted
    from jsonb_to_recordset(p_items) as x(id uuid, encrypted jsonb)
   where i.id = x.id and i.user_id = auth.uid();
  get diagnostics updated = row_count;
  if updated <> expected then
    raise exception 'rekey: expected % items, updated %', expected, updated;
  end if;

  update public.vaults
     set kdf = p_meta -> 'kdf',
         salt = p_meta ->> 'salt',
         key_check = p_meta -> 'keyCheck'
   where user_id = auth.uid();
  if not found then
    raise exception 'rekey: vault not found';
  end if;
end;
$$;

revoke all on function public.rekey_vault(jsonb, jsonb) from public, anon;
grant execute on function public.rekey_vault(jsonb, jsonb) to authenticated;

-- Live sync of items across tabs/devices.
alter publication supabase_realtime add table public.vault_items;
