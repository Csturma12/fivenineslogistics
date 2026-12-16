-- Portal logins created outside the app (scripts/create-customer-logins.mjs, the
-- Supabase dashboard) had no fn_profiles row, so the portal showed "Choose your
-- portal" and fn_save_profile raised "Profile not found".
--
-- Only app_metadata.role is trusted: it is server-controlled. user_metadata is
-- writable by the user, so a role there never creates a profile.
-- Backfilled and auto-created profiles start as 'draft' with no TAI customer ID.
-- Staff link the account and approve them in /agent-desk before any shipment access.
-- Applied to project pzupanvsfrgudoghpjpq on 2026-12-12.
--
-- fn_profiles and fn_notifications were created outside these migrations, so a
-- fresh database (Supabase preview branches) does not have them. The whole fix is
-- skipped there instead of failing; statements run via EXECUTE so nothing that
-- references the missing tables is parsed when they are absent.

begin;

do $mig$
begin
  if to_regclass('public.fn_profiles') is null or to_regclass('public.fn_notifications') is null then
    raise notice 'Skipping 003: public.fn_profiles or public.fn_notifications does not exist';
    return;
  end if;

  execute $sql$
    create or replace function public.fn_profile_from_auth_user()
    returns trigger
    language plpgsql
    security definer
    set search_path = public, pg_temp
    as $$
    declare
      assigned text := new.raw_app_meta_data->>'role';
    begin
      if assigned in ('customer','carrier') and new.email is not null then
        insert into public.fn_profiles(user_id,email,role,company,details)
        values (
          new.id,
          lower(new.email),
          assigned,
          left(coalesce(nullif(btrim(new.raw_app_meta_data->>'company'),''),''),160),
          case when nullif(btrim(new.raw_user_meta_data->>'full_name'),'') is null then '{}'::jsonb
               else jsonb_build_object('contact',left(btrim(new.raw_user_meta_data->>'full_name'),120)) end
        )
        on conflict (user_id) do nothing;
      end if;
      return new;
    end $$
  $sql$;

  execute 'revoke execute on function public.fn_profile_from_auth_user() from public, anon, authenticated';

  execute 'drop trigger if exists fn_profile_from_auth_user on auth.users';
  execute $sql$
    create trigger fn_profile_from_auth_user
      after insert or update of raw_app_meta_data, email on auth.users
      for each row execute function public.fn_profile_from_auth_user()
  $sql$;

  -- Backfill existing logins through the same rules.
  execute $sql$
    insert into public.fn_profiles(user_id,email,role,company,details)
    select u.id,
           lower(u.email),
           u.raw_app_meta_data->>'role',
           left(coalesce(nullif(btrim(u.raw_app_meta_data->>'company'),''),''),160),
           case when nullif(btrim(u.raw_user_meta_data->>'full_name'),'') is null then '{}'::jsonb
                else jsonb_build_object('contact',left(btrim(u.raw_user_meta_data->>'full_name'),120)) end
    from auth.users u
    where u.raw_app_meta_data->>'role' in ('customer','carrier')
      and u.email is not null
    on conflict (user_id) do nothing
  $sql$;

  -- fn_save_profile: lock the row, reject bad input instead of writing NULLs,
  -- and do not page staff about a suspended account resubmitting.
  execute $sql$
    create or replace function public.fn_save_profile(p_user uuid, p_company text, p_details jsonb, p_submit boolean)
    returns void
    language plpgsql
    set search_path = public, pg_temp
    as $$
    declare
      p public.fn_profiles;
    begin
      if p_user is null then raise exception 'Profile not found'; end if;
      if p_details is null or jsonb_typeof(p_details) <> 'object'
        then raise exception 'Invalid profile details'; end if;
      if p_company is not null and length(p_company) > 160
        then raise exception 'Invalid company name'; end if;

      select * into p from public.fn_profiles where user_id = p_user for update;
      if not found then raise exception 'Profile not found'; end if;

      update public.fn_profiles set
        company = coalesce(btrim(p_company), ''),
        details = p_details,
        status = case when status = 'suspended' then status
                      when coalesce(p_submit, false) then 'submitted'
                      else 'draft' end,
        version = version + 1,
        updated_at = now()
      where user_id = p_user;

      if coalesce(p_submit, false) and p.status <> 'suspended' then
        insert into public.fn_notifications(recipient,subject,detail)
        values ('sturma@blbxcritical.com', 'Portal setup submitted',
          coalesce(nullif(btrim(p_company),''), p.email) || ' submitted setup for review in /agent-desk.');
      end if;
    end $$
  $sql$;

  execute 'revoke execute on function public.fn_save_profile(uuid,text,jsonb,boolean) from public, anon, authenticated';
  execute 'grant execute on function public.fn_save_profile(uuid,text,jsonb,boolean) to service_role';
end $mig$;

commit;
