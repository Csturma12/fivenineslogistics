-- These SECURITY DEFINER functions bypass RLS on rate_cons / rate_con_drafts and
-- had no caller checks, so any signed-in Supabase user (carriers, customers) could
-- read every rate con including sell/cost rates, or insert new ones.
-- Staff tools authenticate via WorkOS and call these server-side with the service role.
-- Applied to project pzupanvsfrgudoghpjpq on 2026-12-12.
--
-- The functions were created outside these migrations, so a fresh database
-- (Supabase preview branches) does not have them; each lock-down is skipped
-- when its function is absent instead of failing the whole migration.

begin;

do $mig$
declare
  fn text;
begin
  foreach fn in array array[
    'public.get_rate_con_draft(uuid)',
    'public.list_recent_rate_cons(integer)',
    'public.save_rate_con_draft(jsonb)',
    'public.submit_rate_con(jsonb)'
  ] loop
    if to_regprocedure(fn) is null then
      raise notice 'Skipping lock-down of %: function does not exist', fn;
      continue;
    end if;
    execute format('revoke execute on function %s from public, anon, authenticated', fn);
    execute format('grant execute on function %s to service_role', fn);
  end loop;
end $mig$;

-- New functions in public are no longer callable by anon/authenticated unless granted explicitly.
alter default privileges in schema public revoke execute on functions from anon, authenticated;

commit;
