-- These SECURITY DEFINER functions bypass RLS on rate_cons / rate_con_drafts and
-- had no caller checks, so any signed-in Supabase user (carriers, customers) could
-- read every rate con including sell/cost rates, or insert new ones.
-- Staff tools authenticate via WorkOS and call these server-side with the service role.
-- Applied to project pzupanvsfrgudoghpjpq on 2026-12-12.

begin;

revoke execute on function public.get_rate_con_draft(uuid) from public, anon, authenticated;
revoke execute on function public.list_recent_rate_cons(integer) from public, anon, authenticated;
revoke execute on function public.save_rate_con_draft(jsonb) from public, anon, authenticated;
revoke execute on function public.submit_rate_con(jsonb) from public, anon, authenticated;

grant execute on function public.get_rate_con_draft(uuid) to service_role;
grant execute on function public.list_recent_rate_cons(integer) to service_role;
grant execute on function public.save_rate_con_draft(jsonb) to service_role;
grant execute on function public.submit_rate_con(jsonb) to service_role;

-- New functions in public are no longer callable by anon/authenticated unless granted explicitly.
alter default privileges in schema public revoke execute on functions from anon, authenticated;

commit;
