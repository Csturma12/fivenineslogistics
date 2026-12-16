-- Requests submitted by anonymous website visitors (Request Capacity drawer and
-- the capacity/consultation forms). Written only by server actions with the
-- service role; RLS is on with no policies, so anon/authenticated keys cannot
-- read or write it.
create table if not exists public.fn_web_requests (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique,
  source text not null,
  mode text not null,
  contact_name text,
  contact_email text,
  contact_phone text,
  company text,
  details jsonb not null default '{}'::jsonb,
  status text not null default 'new' check (status in ('new', 'completed')),
  created_at timestamptz not null default now()
);

create index if not exists fn_web_requests_created_at_idx on public.fn_web_requests (created_at desc);

alter table public.fn_web_requests enable row level security;
revoke all on public.fn_web_requests from anon, authenticated;
