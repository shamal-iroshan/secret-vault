-- Local dev seed: lets the default dev email use the vault.
-- (Production: insert your own email, see docs/supabase-setup.md.)
insert into public.allowed_emails (email) values ('example@email.com')
on conflict do nothing;
