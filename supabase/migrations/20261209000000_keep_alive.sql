-- Keep-alive ping. Free Supabase projects pause after ~1 week without
-- activity; a scheduled job calls this to run a real (trivial) query.
-- Reveals nothing: it only returns the server time.
create or replace function public.keep_alive()
returns timestamptz
language sql
stable
security invoker
set search_path = ''
as $$
  select now();
$$;

revoke all on function public.keep_alive() from public;
grant execute on function public.keep_alive() to anon, authenticated;
