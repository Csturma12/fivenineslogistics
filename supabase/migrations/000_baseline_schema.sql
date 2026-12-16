-- Baseline of the production public schema (generated from the live catalog).
-- Runs before every other migration so fresh Supabase preview branches get the
-- tables, functions, triggers and RLS policies the app expects. Every statement
-- is guarded or idempotent, so re-running it against production is a no-op.

create extension if not exists pgcrypto with schema extensions;
create extension if not exists "uuid-ossp" with schema extensions;

create table if not exists public.fn_bids (
  "id" uuid default gen_random_uuid() not null,
  "load_id" uuid not null,
  "user_id" uuid not null,
  "amount" numeric(12,2) not null,
  "note" text default ''::text not null,
  "status" text default 'submitted'::text not null,
  "counter_amount" numeric(12,2),
  "version" integer default 1 not null,
  "updated_at" timestamp with time zone default now() not null
);
alter table public.fn_bids add column if not exists "id" uuid default gen_random_uuid();
alter table public.fn_bids add column if not exists "load_id" uuid;
alter table public.fn_bids add column if not exists "user_id" uuid;
alter table public.fn_bids add column if not exists "amount" numeric(12,2);
alter table public.fn_bids add column if not exists "note" text default ''::text;
alter table public.fn_bids add column if not exists "status" text default 'submitted'::text;
alter table public.fn_bids add column if not exists "counter_amount" numeric(12,2);
alter table public.fn_bids add column if not exists "version" integer default 1;
alter table public.fn_bids add column if not exists "updated_at" timestamp with time zone default now();

create table if not exists public.fn_bookings (
  "id" uuid default gen_random_uuid() not null,
  "load_id" uuid not null,
  "user_id" uuid not null,
  "amount" numeric(12,2) not null,
  "status" text default 'awaiting_dispatch'::text not null,
  "source" text not null,
  "created_at" timestamp with time zone default now() not null
);
alter table public.fn_bookings add column if not exists "id" uuid default gen_random_uuid();
alter table public.fn_bookings add column if not exists "load_id" uuid;
alter table public.fn_bookings add column if not exists "user_id" uuid;
alter table public.fn_bookings add column if not exists "amount" numeric(12,2);
alter table public.fn_bookings add column if not exists "status" text default 'awaiting_dispatch'::text;
alter table public.fn_bookings add column if not exists "source" text;
alter table public.fn_bookings add column if not exists "created_at" timestamp with time zone default now();

create table if not exists public.fn_company_documents (
  "id" uuid default gen_random_uuid() not null,
  "title" text not null,
  "path" text not null,
  "created_at" timestamp with time zone default now() not null
);
alter table public.fn_company_documents add column if not exists "id" uuid default gen_random_uuid();
alter table public.fn_company_documents add column if not exists "title" text;
alter table public.fn_company_documents add column if not exists "path" text;
alter table public.fn_company_documents add column if not exists "created_at" timestamp with time zone default now();

create table if not exists public.fn_documents (
  "id" uuid default gen_random_uuid() not null,
  "user_id" uuid not null,
  "kind" text not null,
  "path" text not null,
  "name" text not null,
  "created_at" timestamp with time zone default now() not null,
  "included_kinds" text[] default '{}'::text[] not null,
  "reviewed_by" uuid,
  "reviewed_at" timestamp with time zone
);
alter table public.fn_documents add column if not exists "id" uuid default gen_random_uuid();
alter table public.fn_documents add column if not exists "user_id" uuid;
alter table public.fn_documents add column if not exists "kind" text;
alter table public.fn_documents add column if not exists "path" text;
alter table public.fn_documents add column if not exists "name" text;
alter table public.fn_documents add column if not exists "created_at" timestamp with time zone default now();
alter table public.fn_documents add column if not exists "included_kinds" text[] default '{}'::text[];
alter table public.fn_documents add column if not exists "reviewed_by" uuid;
alter table public.fn_documents add column if not exists "reviewed_at" timestamp with time zone;

create table if not exists public.fn_load_documents (
  "id" uuid default gen_random_uuid() not null,
  "user_id" uuid not null,
  "load_number" text not null,
  "kind" text not null,
  "path" text not null,
  "name" text not null,
  "created_at" timestamp with time zone default now() not null
);
alter table public.fn_load_documents add column if not exists "id" uuid default gen_random_uuid();
alter table public.fn_load_documents add column if not exists "user_id" uuid;
alter table public.fn_load_documents add column if not exists "load_number" text;
alter table public.fn_load_documents add column if not exists "kind" text;
alter table public.fn_load_documents add column if not exists "path" text;
alter table public.fn_load_documents add column if not exists "name" text;
alter table public.fn_load_documents add column if not exists "created_at" timestamp with time zone default now();

create table if not exists public.fn_load_sync_state (
  "id" text not null,
  "version" bigint default 0 not null
);
alter table public.fn_load_sync_state add column if not exists "id" text;
alter table public.fn_load_sync_state add column if not exists "version" bigint default 0;

create table if not exists public.fn_loads (
  "id" uuid default gen_random_uuid() not null,
  "external_id" text not null,
  "customer_account_id" text,
  "status" text not null,
  "origin_city" text not null,
  "origin_state" text not null,
  "dest_city" text not null,
  "dest_state" text not null,
  "pickup_date" date,
  "delivery_date" date,
  "equipment" text,
  "weight_lbs" numeric,
  "dimensions" text,
  "carrier_offer_usd" numeric(12,2),
  "auto_book" boolean default false not null,
  "reserved_by" uuid,
  "tracking_location" text,
  "tracking_at" timestamp with time zone,
  "updated_at" timestamp with time zone default now() not null,
  "customer_scope_withdrawn" boolean default false not null,
  "customer_scope_blocked_ids" text[] default '{}'::text[] not null
);
alter table public.fn_loads add column if not exists "id" uuid default gen_random_uuid();
alter table public.fn_loads add column if not exists "external_id" text;
alter table public.fn_loads add column if not exists "customer_account_id" text;
alter table public.fn_loads add column if not exists "status" text;
alter table public.fn_loads add column if not exists "origin_city" text;
alter table public.fn_loads add column if not exists "origin_state" text;
alter table public.fn_loads add column if not exists "dest_city" text;
alter table public.fn_loads add column if not exists "dest_state" text;
alter table public.fn_loads add column if not exists "pickup_date" date;
alter table public.fn_loads add column if not exists "delivery_date" date;
alter table public.fn_loads add column if not exists "equipment" text;
alter table public.fn_loads add column if not exists "weight_lbs" numeric;
alter table public.fn_loads add column if not exists "dimensions" text;
alter table public.fn_loads add column if not exists "carrier_offer_usd" numeric(12,2);
alter table public.fn_loads add column if not exists "auto_book" boolean default false;
alter table public.fn_loads add column if not exists "reserved_by" uuid;
alter table public.fn_loads add column if not exists "tracking_location" text;
alter table public.fn_loads add column if not exists "tracking_at" timestamp with time zone;
alter table public.fn_loads add column if not exists "updated_at" timestamp with time zone default now();
alter table public.fn_loads add column if not exists "customer_scope_withdrawn" boolean default false;
alter table public.fn_loads add column if not exists "customer_scope_blocked_ids" text[] default '{}'::text[];

create table if not exists public.fn_notifications (
  "id" uuid default gen_random_uuid() not null,
  "recipient" text not null,
  "subject" text not null,
  "detail" text not null,
  "created_at" timestamp with time zone default now() not null,
  "sent_at" timestamp with time zone,
  "last_error" text
);
alter table public.fn_notifications add column if not exists "id" uuid default gen_random_uuid();
alter table public.fn_notifications add column if not exists "recipient" text;
alter table public.fn_notifications add column if not exists "subject" text;
alter table public.fn_notifications add column if not exists "detail" text;
alter table public.fn_notifications add column if not exists "created_at" timestamp with time zone default now();
alter table public.fn_notifications add column if not exists "sent_at" timestamp with time zone;
alter table public.fn_notifications add column if not exists "last_error" text;

create table if not exists public.fn_profiles (
  "user_id" uuid not null,
  "email" text not null,
  "role" text not null,
  "company" text default ''::text not null,
  "details" jsonb default '{}'::jsonb not null,
  "status" text default 'draft'::text not null,
  "highway_status" text default 'awaiting_invitation'::text not null,
  "customer_account_id" text,
  "review_note" text default ''::text not null,
  "version" integer default 1 not null,
  "updated_at" timestamp with time zone default now() not null
);
alter table public.fn_profiles add column if not exists "user_id" uuid;
alter table public.fn_profiles add column if not exists "email" text;
alter table public.fn_profiles add column if not exists "role" text;
alter table public.fn_profiles add column if not exists "company" text default ''::text;
alter table public.fn_profiles add column if not exists "details" jsonb default '{}'::jsonb;
alter table public.fn_profiles add column if not exists "status" text default 'draft'::text;
alter table public.fn_profiles add column if not exists "highway_status" text default 'awaiting_invitation'::text;
alter table public.fn_profiles add column if not exists "customer_account_id" text;
alter table public.fn_profiles add column if not exists "review_note" text default ''::text;
alter table public.fn_profiles add column if not exists "version" integer default 1;
alter table public.fn_profiles add column if not exists "updated_at" timestamp with time zone default now();

create table if not exists public.fn_requests (
  "id" uuid default gen_random_uuid() not null,
  "user_id" uuid not null,
  "kind" text not null,
  "load_id" uuid,
  "details" jsonb default '{}'::jsonb not null,
  "status" text default 'new'::text not null,
  "created_at" timestamp with time zone default now() not null
);
alter table public.fn_requests add column if not exists "id" uuid default gen_random_uuid();
alter table public.fn_requests add column if not exists "user_id" uuid;
alter table public.fn_requests add column if not exists "kind" text;
alter table public.fn_requests add column if not exists "load_id" uuid;
alter table public.fn_requests add column if not exists "details" jsonb default '{}'::jsonb;
alter table public.fn_requests add column if not exists "status" text default 'new'::text;
alter table public.fn_requests add column if not exists "created_at" timestamp with time zone default now();

create table if not exists public.fn_web_requests (
  "id" uuid default gen_random_uuid() not null,
  "reference" text not null,
  "source" text not null,
  "mode" text not null,
  "contact_name" text,
  "contact_email" text,
  "contact_phone" text,
  "company" text,
  "details" jsonb default '{}'::jsonb not null,
  "status" text default 'new'::text not null,
  "created_at" timestamp with time zone default now() not null
);
alter table public.fn_web_requests add column if not exists "id" uuid default gen_random_uuid();
alter table public.fn_web_requests add column if not exists "reference" text;
alter table public.fn_web_requests add column if not exists "source" text;
alter table public.fn_web_requests add column if not exists "mode" text;
alter table public.fn_web_requests add column if not exists "contact_name" text;
alter table public.fn_web_requests add column if not exists "contact_email" text;
alter table public.fn_web_requests add column if not exists "contact_phone" text;
alter table public.fn_web_requests add column if not exists "company" text;
alter table public.fn_web_requests add column if not exists "details" jsonb default '{}'::jsonb;
alter table public.fn_web_requests add column if not exists "status" text default 'new'::text;
alter table public.fn_web_requests add column if not exists "created_at" timestamp with time zone default now();

create table if not exists public.loads (
  "id" uuid default gen_random_uuid() not null,
  "external_id" text,
  "reference" text,
  "status" text default 'available'::text not null,
  "origin_city" text,
  "origin_state" text,
  "dest_city" text,
  "dest_state" text,
  "pickup_date" date,
  "delivery_date" date,
  "equipment" text,
  "mode" text,
  "weight_lbs" integer,
  "commodity" text,
  "distance_mi" integer,
  "rate_usd" numeric,
  "stops" integer default 2,
  "notes" text,
  "booked_by_email" text,
  "booked_by_company" text,
  "booked_at" timestamp with time zone,
  "posted_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null
);
alter table public.loads add column if not exists "id" uuid default gen_random_uuid();
alter table public.loads add column if not exists "external_id" text;
alter table public.loads add column if not exists "reference" text;
alter table public.loads add column if not exists "status" text default 'available'::text;
alter table public.loads add column if not exists "origin_city" text;
alter table public.loads add column if not exists "origin_state" text;
alter table public.loads add column if not exists "dest_city" text;
alter table public.loads add column if not exists "dest_state" text;
alter table public.loads add column if not exists "pickup_date" date;
alter table public.loads add column if not exists "delivery_date" date;
alter table public.loads add column if not exists "equipment" text;
alter table public.loads add column if not exists "mode" text;
alter table public.loads add column if not exists "weight_lbs" integer;
alter table public.loads add column if not exists "commodity" text;
alter table public.loads add column if not exists "distance_mi" integer;
alter table public.loads add column if not exists "rate_usd" numeric;
alter table public.loads add column if not exists "stops" integer default 2;
alter table public.loads add column if not exists "notes" text;
alter table public.loads add column if not exists "booked_by_email" text;
alter table public.loads add column if not exists "booked_by_company" text;
alter table public.loads add column if not exists "booked_at" timestamp with time zone;
alter table public.loads add column if not exists "posted_at" timestamp with time zone default now();
alter table public.loads add column if not exists "updated_at" timestamp with time zone default now();

create table if not exists public.ops_snapshots (
  "id" bigint generated always as identity not null,
  "metrics" jsonb not null,
  "details" jsonb,
  "source" text default 'sync'::text not null,
  "updated_at" timestamp with time zone default now() not null,
  "created_at" timestamp with time zone default now() not null
);
alter table public.ops_snapshots add column if not exists "metrics" jsonb;
alter table public.ops_snapshots add column if not exists "details" jsonb;
alter table public.ops_snapshots add column if not exists "source" text default 'sync'::text;
alter table public.ops_snapshots add column if not exists "updated_at" timestamp with time zone default now();
alter table public.ops_snapshots add column if not exists "created_at" timestamp with time zone default now();

create table if not exists public.portal_access_requests (
  "id" uuid default gen_random_uuid() not null,
  "email" text not null,
  "full_name" text,
  "company" text,
  "role" text default 'customer'::text not null,
  "status" text default 'pending'::text not null,
  "note" text,
  "created_at" timestamp with time zone default now() not null,
  "authorized_at" timestamp with time zone
);
alter table public.portal_access_requests add column if not exists "id" uuid default gen_random_uuid();
alter table public.portal_access_requests add column if not exists "email" text;
alter table public.portal_access_requests add column if not exists "full_name" text;
alter table public.portal_access_requests add column if not exists "company" text;
alter table public.portal_access_requests add column if not exists "role" text default 'customer'::text;
alter table public.portal_access_requests add column if not exists "status" text default 'pending'::text;
alter table public.portal_access_requests add column if not exists "note" text;
alter table public.portal_access_requests add column if not exists "created_at" timestamp with time zone default now();
alter table public.portal_access_requests add column if not exists "authorized_at" timestamp with time zone;

create table if not exists public.rate_con_drafts (
  "id" uuid default gen_random_uuid() not null,
  "payload" jsonb default '{}'::jsonb not null,
  "created_at" timestamp with time zone default now() not null
);
alter table public.rate_con_drafts add column if not exists "id" uuid default gen_random_uuid();
alter table public.rate_con_drafts add column if not exists "payload" jsonb default '{}'::jsonb;
alter table public.rate_con_drafts add column if not exists "created_at" timestamp with time zone default now();

create table if not exists public.rate_cons (
  "id" uuid default gen_random_uuid() not null,
  "shipment_id" text not null,
  "status" text default 'submitted'::text not null,
  "source" text default 'manual'::text not null,
  "source_subject" text,
  "source_from" text,
  "source_message_id" text,
  "raw_text" text,
  "customer_name" text,
  "broker_name" text,
  "load_number" text,
  "ref_number" text,
  "po_number" text,
  "bol_number" text,
  "pickup_name" text,
  "pickup_address" text,
  "origin_city" text,
  "origin_state" text,
  "origin_zip" text,
  "pickup_date" timestamp with time zone,
  "pickup_window" text,
  "pickup_contact" text,
  "pickup_phone" text,
  "consignee_name" text,
  "delivery_address" text,
  "dest_city" text,
  "dest_state" text,
  "dest_zip" text,
  "delivery_date" timestamp with time zone,
  "delivery_window" text,
  "delivery_contact" text,
  "delivery_phone" text,
  "equipment" text,
  "commodity" text,
  "weight" numeric,
  "pieces" integer,
  "miles" integer,
  "rate_sell" numeric,
  "rate_cost" numeric,
  "special_instructions" text,
  "notes" text,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null
);
alter table public.rate_cons add column if not exists "id" uuid default gen_random_uuid();
alter table public.rate_cons add column if not exists "shipment_id" text;
alter table public.rate_cons add column if not exists "status" text default 'submitted'::text;
alter table public.rate_cons add column if not exists "source" text default 'manual'::text;
alter table public.rate_cons add column if not exists "source_subject" text;
alter table public.rate_cons add column if not exists "source_from" text;
alter table public.rate_cons add column if not exists "source_message_id" text;
alter table public.rate_cons add column if not exists "raw_text" text;
alter table public.rate_cons add column if not exists "customer_name" text;
alter table public.rate_cons add column if not exists "broker_name" text;
alter table public.rate_cons add column if not exists "load_number" text;
alter table public.rate_cons add column if not exists "ref_number" text;
alter table public.rate_cons add column if not exists "po_number" text;
alter table public.rate_cons add column if not exists "bol_number" text;
alter table public.rate_cons add column if not exists "pickup_name" text;
alter table public.rate_cons add column if not exists "pickup_address" text;
alter table public.rate_cons add column if not exists "origin_city" text;
alter table public.rate_cons add column if not exists "origin_state" text;
alter table public.rate_cons add column if not exists "origin_zip" text;
alter table public.rate_cons add column if not exists "pickup_date" timestamp with time zone;
alter table public.rate_cons add column if not exists "pickup_window" text;
alter table public.rate_cons add column if not exists "pickup_contact" text;
alter table public.rate_cons add column if not exists "pickup_phone" text;
alter table public.rate_cons add column if not exists "consignee_name" text;
alter table public.rate_cons add column if not exists "delivery_address" text;
alter table public.rate_cons add column if not exists "dest_city" text;
alter table public.rate_cons add column if not exists "dest_state" text;
alter table public.rate_cons add column if not exists "dest_zip" text;
alter table public.rate_cons add column if not exists "delivery_date" timestamp with time zone;
alter table public.rate_cons add column if not exists "delivery_window" text;
alter table public.rate_cons add column if not exists "delivery_contact" text;
alter table public.rate_cons add column if not exists "delivery_phone" text;
alter table public.rate_cons add column if not exists "equipment" text;
alter table public.rate_cons add column if not exists "commodity" text;
alter table public.rate_cons add column if not exists "weight" numeric;
alter table public.rate_cons add column if not exists "pieces" integer;
alter table public.rate_cons add column if not exists "miles" integer;
alter table public.rate_cons add column if not exists "rate_sell" numeric;
alter table public.rate_cons add column if not exists "rate_cost" numeric;
alter table public.rate_cons add column if not exists "special_instructions" text;
alter table public.rate_cons add column if not exists "notes" text;
alter table public.rate_cons add column if not exists "created_at" timestamp with time zone default now();
alter table public.rate_cons add column if not exists "updated_at" timestamp with time zone default now();

create table if not exists public.shipment_events (
  "id" uuid default gen_random_uuid() not null,
  "shipment_id" text not null,
  "event_type" text default 'status'::text not null,
  "status" text,
  "location" text,
  "note" text,
  "occurred_at" timestamp with time zone default now() not null,
  "raw" jsonb,
  "created_at" timestamp with time zone default now() not null
);
alter table public.shipment_events add column if not exists "id" uuid default gen_random_uuid();
alter table public.shipment_events add column if not exists "shipment_id" text;
alter table public.shipment_events add column if not exists "event_type" text default 'status'::text;
alter table public.shipment_events add column if not exists "status" text;
alter table public.shipment_events add column if not exists "location" text;
alter table public.shipment_events add column if not exists "note" text;
alter table public.shipment_events add column if not exists "occurred_at" timestamp with time zone default now();
alter table public.shipment_events add column if not exists "raw" jsonb;
alter table public.shipment_events add column if not exists "created_at" timestamp with time zone default now();

create table if not exists public.shipments (
  "id" uuid default gen_random_uuid() not null,
  "shipment_id" text not null,
  "ref_number" text,
  "bol_number" text,
  "pro_number" text,
  "status" text default 'new'::text not null,
  "origin_city" text,
  "origin_state" text,
  "origin_zip" text,
  "dest_city" text,
  "dest_state" text,
  "dest_zip" text,
  "pickup_date" timestamp with time zone,
  "delivery_date" timestamp with time zone,
  "customer_name" text,
  "carrier_name" text,
  "carrier_mc" text,
  "equipment" text,
  "weight" numeric,
  "rate_sell" numeric,
  "rate_cost" numeric,
  "current_location" text,
  "eta" timestamp with time zone,
  "last_status_note" text,
  "raw" jsonb,
  "received_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null,
  "created_at" timestamp with time zone default now() not null
);
alter table public.shipments add column if not exists "id" uuid default gen_random_uuid();
alter table public.shipments add column if not exists "shipment_id" text;
alter table public.shipments add column if not exists "ref_number" text;
alter table public.shipments add column if not exists "bol_number" text;
alter table public.shipments add column if not exists "pro_number" text;
alter table public.shipments add column if not exists "status" text default 'new'::text;
alter table public.shipments add column if not exists "origin_city" text;
alter table public.shipments add column if not exists "origin_state" text;
alter table public.shipments add column if not exists "origin_zip" text;
alter table public.shipments add column if not exists "dest_city" text;
alter table public.shipments add column if not exists "dest_state" text;
alter table public.shipments add column if not exists "dest_zip" text;
alter table public.shipments add column if not exists "pickup_date" timestamp with time zone;
alter table public.shipments add column if not exists "delivery_date" timestamp with time zone;
alter table public.shipments add column if not exists "customer_name" text;
alter table public.shipments add column if not exists "carrier_name" text;
alter table public.shipments add column if not exists "carrier_mc" text;
alter table public.shipments add column if not exists "equipment" text;
alter table public.shipments add column if not exists "weight" numeric;
alter table public.shipments add column if not exists "rate_sell" numeric;
alter table public.shipments add column if not exists "rate_cost" numeric;
alter table public.shipments add column if not exists "current_location" text;
alter table public.shipments add column if not exists "eta" timestamp with time zone;
alter table public.shipments add column if not exists "last_status_note" text;
alter table public.shipments add column if not exists "raw" jsonb;
alter table public.shipments add column if not exists "received_at" timestamp with time zone default now();
alter table public.shipments add column if not exists "updated_at" timestamp with time zone default now();
alter table public.shipments add column if not exists "created_at" timestamp with time zone default now();

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'fn_bids_pkey' and conrelid = 'public.fn_bids'::regclass) then
    alter table public.fn_bids add constraint "fn_bids_pkey" PRIMARY KEY (id);
  end if;
end $$;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'fn_bookings_pkey' and conrelid = 'public.fn_bookings'::regclass) then
    alter table public.fn_bookings add constraint "fn_bookings_pkey" PRIMARY KEY (id);
  end if;
end $$;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'fn_company_documents_pkey' and conrelid = 'public.fn_company_documents'::regclass) then
    alter table public.fn_company_documents add constraint "fn_company_documents_pkey" PRIMARY KEY (id);
  end if;
end $$;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'fn_documents_pkey' and conrelid = 'public.fn_documents'::regclass) then
    alter table public.fn_documents add constraint "fn_documents_pkey" PRIMARY KEY (id);
  end if;
end $$;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'fn_load_documents_pkey' and conrelid = 'public.fn_load_documents'::regclass) then
    alter table public.fn_load_documents add constraint "fn_load_documents_pkey" PRIMARY KEY (id);
  end if;
end $$;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'fn_load_sync_state_pkey' and conrelid = 'public.fn_load_sync_state'::regclass) then
    alter table public.fn_load_sync_state add constraint "fn_load_sync_state_pkey" PRIMARY KEY (id);
  end if;
end $$;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'fn_loads_pkey' and conrelid = 'public.fn_loads'::regclass) then
    alter table public.fn_loads add constraint "fn_loads_pkey" PRIMARY KEY (id);
  end if;
end $$;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'fn_notifications_pkey' and conrelid = 'public.fn_notifications'::regclass) then
    alter table public.fn_notifications add constraint "fn_notifications_pkey" PRIMARY KEY (id);
  end if;
end $$;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'fn_profiles_pkey' and conrelid = 'public.fn_profiles'::regclass) then
    alter table public.fn_profiles add constraint "fn_profiles_pkey" PRIMARY KEY (user_id);
  end if;
end $$;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'fn_requests_pkey' and conrelid = 'public.fn_requests'::regclass) then
    alter table public.fn_requests add constraint "fn_requests_pkey" PRIMARY KEY (id);
  end if;
end $$;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'fn_web_requests_pkey' and conrelid = 'public.fn_web_requests'::regclass) then
    alter table public.fn_web_requests add constraint "fn_web_requests_pkey" PRIMARY KEY (id);
  end if;
end $$;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'loads_pkey' and conrelid = 'public.loads'::regclass) then
    alter table public.loads add constraint "loads_pkey" PRIMARY KEY (id);
  end if;
end $$;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'ops_snapshots_pkey' and conrelid = 'public.ops_snapshots'::regclass) then
    alter table public.ops_snapshots add constraint "ops_snapshots_pkey" PRIMARY KEY (id);
  end if;
end $$;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'portal_access_requests_pkey' and conrelid = 'public.portal_access_requests'::regclass) then
    alter table public.portal_access_requests add constraint "portal_access_requests_pkey" PRIMARY KEY (id);
  end if;
end $$;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'rate_con_drafts_pkey' and conrelid = 'public.rate_con_drafts'::regclass) then
    alter table public.rate_con_drafts add constraint "rate_con_drafts_pkey" PRIMARY KEY (id);
  end if;
end $$;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'rate_cons_pkey' and conrelid = 'public.rate_cons'::regclass) then
    alter table public.rate_cons add constraint "rate_cons_pkey" PRIMARY KEY (id);
  end if;
end $$;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'shipment_events_pkey' and conrelid = 'public.shipment_events'::regclass) then
    alter table public.shipment_events add constraint "shipment_events_pkey" PRIMARY KEY (id);
  end if;
end $$;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'shipments_pkey' and conrelid = 'public.shipments'::regclass) then
    alter table public.shipments add constraint "shipments_pkey" PRIMARY KEY (id);
  end if;
end $$;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'fn_bids_load_id_user_id_key' and conrelid = 'public.fn_bids'::regclass) then
    alter table public.fn_bids add constraint "fn_bids_load_id_user_id_key" UNIQUE (load_id, user_id);
  end if;
end $$;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'fn_bookings_load_id_key' and conrelid = 'public.fn_bookings'::regclass) then
    alter table public.fn_bookings add constraint "fn_bookings_load_id_key" UNIQUE (load_id);
  end if;
end $$;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'fn_company_documents_path_key' and conrelid = 'public.fn_company_documents'::regclass) then
    alter table public.fn_company_documents add constraint "fn_company_documents_path_key" UNIQUE (path);
  end if;
end $$;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'fn_documents_path_key' and conrelid = 'public.fn_documents'::regclass) then
    alter table public.fn_documents add constraint "fn_documents_path_key" UNIQUE (path);
  end if;
end $$;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'fn_load_documents_path_key' and conrelid = 'public.fn_load_documents'::regclass) then
    alter table public.fn_load_documents add constraint "fn_load_documents_path_key" UNIQUE (path);
  end if;
end $$;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'fn_loads_external_id_key' and conrelid = 'public.fn_loads'::regclass) then
    alter table public.fn_loads add constraint "fn_loads_external_id_key" UNIQUE (external_id);
  end if;
end $$;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'fn_web_requests_reference_key' and conrelid = 'public.fn_web_requests'::regclass) then
    alter table public.fn_web_requests add constraint "fn_web_requests_reference_key" UNIQUE (reference);
  end if;
end $$;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'loads_external_id_key' and conrelid = 'public.loads'::regclass) then
    alter table public.loads add constraint "loads_external_id_key" UNIQUE (external_id);
  end if;
end $$;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'rate_cons_shipment_id_key' and conrelid = 'public.rate_cons'::regclass) then
    alter table public.rate_cons add constraint "rate_cons_shipment_id_key" UNIQUE (shipment_id);
  end if;
end $$;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'shipments_shipment_id_key' and conrelid = 'public.shipments'::regclass) then
    alter table public.shipments add constraint "shipments_shipment_id_key" UNIQUE (shipment_id);
  end if;
end $$;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'fn_bids_amount_check' and conrelid = 'public.fn_bids'::regclass) then
    alter table public.fn_bids add constraint "fn_bids_amount_check" CHECK (((amount > (0)::numeric) AND (amount <= (1000000)::numeric)));
  end if;
end $$;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'fn_bids_counter_amount_check' and conrelid = 'public.fn_bids'::regclass) then
    alter table public.fn_bids add constraint "fn_bids_counter_amount_check" CHECK (((counter_amount > (0)::numeric) AND (counter_amount <= (1000000)::numeric)));
  end if;
end $$;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'fn_bids_note_check' and conrelid = 'public.fn_bids'::regclass) then
    alter table public.fn_bids add constraint "fn_bids_note_check" CHECK ((length(note) <= 1000));
  end if;
end $$;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'fn_bids_status_check' and conrelid = 'public.fn_bids'::regclass) then
    alter table public.fn_bids add constraint "fn_bids_status_check" CHECK ((status = ANY (ARRAY['submitted'::text, 'countered'::text, 'accepted'::text, 'declined'::text])));
  end if;
end $$;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'fn_bookings_amount_check' and conrelid = 'public.fn_bookings'::regclass) then
    alter table public.fn_bookings add constraint "fn_bookings_amount_check" CHECK ((amount > (0)::numeric));
  end if;
end $$;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'fn_bookings_source_check' and conrelid = 'public.fn_bookings'::regclass) then
    alter table public.fn_bookings add constraint "fn_bookings_source_check" CHECK ((source = ANY (ARRAY['auto_book'::text, 'bid'::text, 'counter'::text])));
  end if;
end $$;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'fn_bookings_status_check' and conrelid = 'public.fn_bookings'::regclass) then
    alter table public.fn_bookings add constraint "fn_bookings_status_check" CHECK ((status = ANY (ARRAY['awaiting_dispatch'::text, 'confirmed'::text, 'cancelled'::text])));
  end if;
end $$;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'fn_documents_included_kinds_check' and conrelid = 'public.fn_documents'::regclass) then
    alter table public.fn_documents add constraint "fn_documents_included_kinds_check" CHECK (((included_kinds <@ ARRAY['packet'::text, 'coi'::text, 'w9'::text, 'noa'::text]) AND (array_position(included_kinds, NULL::text) IS NULL) AND (cardinality(included_kinds) <= 4)));
  end if;
end $$;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'fn_documents_kind_check' and conrelid = 'public.fn_documents'::regclass) then
    alter table public.fn_documents add constraint "fn_documents_kind_check" CHECK ((kind = ANY (ARRAY['packet'::text, 'combined'::text, 'coi'::text, 'w9'::text, 'noa'::text, 'bol'::text, 'po'::text, 'packing_list'::text, 'other'::text])));
  end if;
end $$;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'fn_documents_review_check' and conrelid = 'public.fn_documents'::regclass) then
    alter table public.fn_documents add constraint "fn_documents_review_check" CHECK ((((cardinality(included_kinds) = 0) AND (reviewed_by IS NULL) AND (reviewed_at IS NULL)) OR ((kind = 'combined'::text) AND (reviewed_by IS NOT NULL) AND (reviewed_at IS NOT NULL))));
  end if;
end $$;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'fn_load_documents_kind_check' and conrelid = 'public.fn_load_documents'::regclass) then
    alter table public.fn_load_documents add constraint "fn_load_documents_kind_check" CHECK ((kind = ANY (ARRAY['pod'::text, 'invoice'::text])));
  end if;
end $$;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'fn_load_documents_load_number_check' and conrelid = 'public.fn_load_documents'::regclass) then
    alter table public.fn_load_documents add constraint "fn_load_documents_load_number_check" CHECK (((length(load_number) >= 1) AND (length(load_number) <= 40)));
  end if;
end $$;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'fn_load_sync_state_id_check' and conrelid = 'public.fn_load_sync_state'::regclass) then
    alter table public.fn_load_sync_state add constraint "fn_load_sync_state_id_check" CHECK ((id <> ''::text));
  end if;
end $$;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'fn_loads_carrier_offer_usd_check' and conrelid = 'public.fn_loads'::regclass) then
    alter table public.fn_loads add constraint "fn_loads_carrier_offer_usd_check" CHECK ((carrier_offer_usd > (0)::numeric));
  end if;
end $$;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'fn_loads_check' and conrelid = 'public.fn_loads'::regclass) then
    alter table public.fn_loads add constraint "fn_loads_check" CHECK (((NOT auto_book) OR (carrier_offer_usd IS NOT NULL)));
  end if;
end $$;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'fn_loads_status_check' and conrelid = 'public.fn_loads'::regclass) then
    alter table public.fn_loads add constraint "fn_loads_status_check" CHECK ((status = ANY (ARRAY['available'::text, 'booked'::text, 'in_transit'::text, 'delivered'::text, 'cancelled'::text])));
  end if;
end $$;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'fn_loads_weight_lbs_check' and conrelid = 'public.fn_loads'::regclass) then
    alter table public.fn_loads add constraint "fn_loads_weight_lbs_check" CHECK ((weight_lbs > (0)::numeric));
  end if;
end $$;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'fn_profiles_highway_status_check' and conrelid = 'public.fn_profiles'::regclass) then
    alter table public.fn_profiles add constraint "fn_profiles_highway_status_check" CHECK ((highway_status = ANY (ARRAY['awaiting_invitation'::text, 'invited'::text, 'verified'::text])));
  end if;
end $$;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'fn_profiles_role_check' and conrelid = 'public.fn_profiles'::regclass) then
    alter table public.fn_profiles add constraint "fn_profiles_role_check" CHECK ((role = ANY (ARRAY['carrier'::text, 'customer'::text])));
  end if;
end $$;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'fn_profiles_status_check' and conrelid = 'public.fn_profiles'::regclass) then
    alter table public.fn_profiles add constraint "fn_profiles_status_check" CHECK ((status = ANY (ARRAY['draft'::text, 'submitted'::text, 'approved'::text, 'changes_requested'::text, 'suspended'::text])));
  end if;
end $$;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'fn_requests_kind_check' and conrelid = 'public.fn_requests'::regclass) then
    alter table public.fn_requests add constraint "fn_requests_kind_check" CHECK ((kind = ANY (ARRAY['load'::text, 'pod'::text, 'invoice'::text])));
  end if;
end $$;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'fn_requests_status_check' and conrelid = 'public.fn_requests'::regclass) then
    alter table public.fn_requests add constraint "fn_requests_status_check" CHECK ((status = ANY (ARRAY['new'::text, 'reviewing'::text, 'completed'::text])));
  end if;
end $$;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'fn_web_requests_status_check' and conrelid = 'public.fn_web_requests'::regclass) then
    alter table public.fn_web_requests add constraint "fn_web_requests_status_check" CHECK ((status = ANY (ARRAY['new'::text, 'completed'::text])));
  end if;
end $$;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'loads_status_check' and conrelid = 'public.loads'::regclass) then
    alter table public.loads add constraint "loads_status_check" CHECK ((status = ANY (ARRAY['available'::text, 'booked'::text, 'in_transit'::text, 'delivered'::text, 'cancelled'::text])));
  end if;
end $$;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'portal_access_requests_role_check' and conrelid = 'public.portal_access_requests'::regclass) then
    alter table public.portal_access_requests add constraint "portal_access_requests_role_check" CHECK ((role = ANY (ARRAY['customer'::text, 'carrier'::text])));
  end if;
end $$;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'portal_access_requests_status_check' and conrelid = 'public.portal_access_requests'::regclass) then
    alter table public.portal_access_requests add constraint "portal_access_requests_status_check" CHECK ((status = ANY (ARRAY['pending'::text, 'authorized'::text, 'denied'::text])));
  end if;
end $$;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'fn_bids_load_id_fkey' and conrelid = 'public.fn_bids'::regclass) then
    alter table public.fn_bids add constraint "fn_bids_load_id_fkey" FOREIGN KEY (load_id) REFERENCES fn_loads(id);
  end if;
end $$;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'fn_bids_user_id_fkey' and conrelid = 'public.fn_bids'::regclass) then
    alter table public.fn_bids add constraint "fn_bids_user_id_fkey" FOREIGN KEY (user_id) REFERENCES fn_profiles(user_id);
  end if;
end $$;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'fn_bookings_load_id_fkey' and conrelid = 'public.fn_bookings'::regclass) then
    alter table public.fn_bookings add constraint "fn_bookings_load_id_fkey" FOREIGN KEY (load_id) REFERENCES fn_loads(id);
  end if;
end $$;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'fn_bookings_user_id_fkey' and conrelid = 'public.fn_bookings'::regclass) then
    alter table public.fn_bookings add constraint "fn_bookings_user_id_fkey" FOREIGN KEY (user_id) REFERENCES fn_profiles(user_id);
  end if;
end $$;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'fn_documents_reviewed_by_fkey' and conrelid = 'public.fn_documents'::regclass) then
    alter table public.fn_documents add constraint "fn_documents_reviewed_by_fkey" FOREIGN KEY (reviewed_by) REFERENCES auth.users(id);
  end if;
end $$;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'fn_documents_user_id_fkey' and conrelid = 'public.fn_documents'::regclass) then
    alter table public.fn_documents add constraint "fn_documents_user_id_fkey" FOREIGN KEY (user_id) REFERENCES fn_profiles(user_id);
  end if;
end $$;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'fn_load_documents_user_id_fkey' and conrelid = 'public.fn_load_documents'::regclass) then
    alter table public.fn_load_documents add constraint "fn_load_documents_user_id_fkey" FOREIGN KEY (user_id) REFERENCES fn_profiles(user_id);
  end if;
end $$;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'fn_loads_reserved_by_fkey' and conrelid = 'public.fn_loads'::regclass) then
    alter table public.fn_loads add constraint "fn_loads_reserved_by_fkey" FOREIGN KEY (reserved_by) REFERENCES fn_profiles(user_id);
  end if;
end $$;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'fn_profiles_user_id_fkey' and conrelid = 'public.fn_profiles'::regclass) then
    alter table public.fn_profiles add constraint "fn_profiles_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id);
  end if;
end $$;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'fn_requests_load_id_fkey' and conrelid = 'public.fn_requests'::regclass) then
    alter table public.fn_requests add constraint "fn_requests_load_id_fkey" FOREIGN KEY (load_id) REFERENCES fn_loads(id);
  end if;
end $$;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'fn_requests_user_id_fkey' and conrelid = 'public.fn_requests'::regclass) then
    alter table public.fn_requests add constraint "fn_requests_user_id_fkey" FOREIGN KEY (user_id) REFERENCES fn_profiles(user_id);
  end if;
end $$;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'shipment_events_shipment_id_fkey' and conrelid = 'public.shipment_events'::regclass) then
    alter table public.shipment_events add constraint "shipment_events_shipment_id_fkey" FOREIGN KEY (shipment_id) REFERENCES shipments(shipment_id) ON DELETE CASCADE;
  end if;
end $$;

CREATE INDEX IF NOT EXISTS fn_bids_owner ON public.fn_bids USING btree (user_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS fn_bookings_owner ON public.fn_bookings USING btree (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS fn_documents_owner ON public.fn_documents USING btree (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS fn_load_documents_load ON public.fn_load_documents USING btree (load_number, kind);
CREATE INDEX IF NOT EXISTS fn_load_documents_owner ON public.fn_load_documents USING btree (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS fn_loads_customer ON public.fn_loads USING btree (customer_account_id, pickup_date DESC);
CREATE INDEX IF NOT EXISTS fn_loads_open ON public.fn_loads USING btree (pickup_date, id) WHERE ((status = 'available'::text) AND (reserved_by IS NULL));
CREATE INDEX IF NOT EXISTS fn_notifications_pending ON public.fn_notifications USING btree (created_at) WHERE (sent_at IS NULL);
CREATE INDEX IF NOT EXISTS fn_requests_owner ON public.fn_requests USING btree (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS fn_web_requests_created_at_idx ON public.fn_web_requests USING btree (created_at DESC);
CREATE INDEX IF NOT EXISTS loads_lane_idx ON public.loads USING btree (origin_state, dest_state);
CREATE INDEX IF NOT EXISTS loads_pickup_date_idx ON public.loads USING btree (pickup_date);
CREATE INDEX IF NOT EXISTS loads_status_idx ON public.loads USING btree (status);
CREATE INDEX IF NOT EXISTS ops_snapshots_updated_at_idx ON public.ops_snapshots USING btree (updated_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS portal_access_requests_email_key ON public.portal_access_requests USING btree (lower(email));
CREATE INDEX IF NOT EXISTS rate_con_drafts_created_at_idx ON public.rate_con_drafts USING btree (created_at DESC);
CREATE INDEX IF NOT EXISTS rate_cons_created_at_idx ON public.rate_cons USING btree (created_at DESC);
CREATE INDEX IF NOT EXISTS shipment_events_shipment_idx ON public.shipment_events USING btree (shipment_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS shipments_pickup_date_idx ON public.shipments USING btree (pickup_date DESC);
CREATE INDEX IF NOT EXISTS shipments_status_idx ON public.shipments USING btree (status);
CREATE INDEX IF NOT EXISTS shipments_updated_at_idx ON public.shipments USING btree (updated_at DESC);

CREATE OR REPLACE FUNCTION public.fn_add_document(p_user uuid, p_kind text, p_path text, p_name text)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
  perform 1 from fn_profiles where user_id=p_user for update;
  insert into fn_documents(user_id,kind,path,name) values(p_user,p_kind,p_path,p_name);
  update fn_profiles set status=case when status='suspended' then status else 'draft' end,
    version=version+1,updated_at=now() where user_id=p_user;
end $function$;

CREATE OR REPLACE FUNCTION public.fn_bid_action(p_actor uuid, p_staff boolean, p_action text, p_load uuid, p_amount numeric DEFAULT NULL::numeric, p_note text DEFAULT ''::text, p_bid uuid DEFAULT NULL::uuid, p_version integer DEFAULT NULL::integer)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare l fn_loads; b fn_bids; p fn_profiles; winner uuid; price numeric; result uuid; origin text;
begin
  select * into l from fn_loads where id=p_load for update;
  if not found then raise exception 'Load not found'; end if;
  if l.status <> 'available' or l.reserved_by is not null or l.updated_at < now()-interval '24 hours'
    or l.pickup_date < (now() at time zone 'America/Chicago')::date then raise exception 'Load is no longer available. Refresh the board.'; end if;
  if p_action in ('accept','deny','counter') and not p_staff then raise exception 'Staff required'; end if;
  if p_action in ('submit','auto_book','accept_counter') then
    select * into p from fn_profiles where user_id=p_actor for update;
    if not fn_carrier_ready(p_actor)
      then raise exception 'Approved carrier setup required'; end if;
  end if;
  if p_action='submit' then
    if p_amount is null or p_amount<=0 or p_amount>1000000 then raise exception 'Invalid bid amount'; end if;
    insert into fn_bids(load_id,user_id,amount,note) values(p_load,p_actor,p_amount,p_note)
    on conflict(load_id,user_id) do update set amount=excluded.amount,note=excluded.note,status='submitted',counter_amount=null,version=fn_bids.version+1,updated_at=now()
    returning id into result;
    insert into fn_notifications(recipient,subject,detail) values('sturma@blbxcritical.com','New carrier bid',p.company||' bid $'||p_amount||' on load '||l.external_id||'. Review in /agent-desk.');
    return result;
  end if;
  if p_action='auto_book' then
    if not l.auto_book or l.carrier_offer_usd is null or p_amount is distinct from l.carrier_offer_usd then raise exception 'Offer changed. Refresh before booking.'; end if;
    winner:=p_actor; price:=l.carrier_offer_usd; origin:='auto_book';
  else
    select * into b from fn_bids where id=p_bid and load_id=p_load for update;
    if not found or b.version is distinct from p_version or b.status not in ('submitted','countered') then raise exception 'Bid changed. Refresh before responding.'; end if;
    if p_action='accept_counter' and (b.user_id<>p_actor or b.status<>'countered') then raise exception 'Counteroffer not available'; end if;
    if p_action in ('deny','counter') then
      if p_action='counter' and (p_amount is null or p_amount<=0 or p_amount>1000000) then raise exception 'Enter a positive counteroffer'; end if;
      update fn_bids set status=case when p_action='deny' then 'declined' else 'countered' end,
        counter_amount=case when p_action='counter' then p_amount else null end,version=version+1,updated_at=now() where id=b.id;
      insert into fn_notifications(recipient,subject,detail) select email,'Your load bid has an update','Sign in to your Five Nines portal to review your bid.' from fn_profiles where user_id=b.user_id;
      return b.id;
    end if;
    if p_action not in ('accept','accept_counter') then raise exception 'Unknown action'; end if;
    -- Staff cannot silently accept their own counter: carrier must consent to it.
    if p_action='accept' and b.status<>'submitted' then raise exception 'Awaiting carrier response to counteroffer'; end if;
    winner:=b.user_id; price:=case when p_action='accept_counter' then b.counter_amount else b.amount end;
    origin:=case when p_action='accept_counter' then 'counter' else 'bid' end;
    select * into p from fn_profiles where user_id=winner for update;
    if not fn_carrier_ready(winner) then raise exception 'Carrier setup is not approved'; end if;
    update fn_bids set status='accepted',version=version+1,updated_at=now() where id=b.id;
  end if;
  update fn_loads set reserved_by=winner where id=p_load;
  insert into fn_notifications(recipient,subject,detail)
    select other_profile.email,'Load no longer available','Another carrier has reserved a load you bid on. Check your portal for other opportunities.'
    from fn_bids other join fn_profiles other_profile on other_profile.user_id=other.user_id
    where other.load_id=p_load and other.user_id<>winner and other.status in ('submitted','countered');
  update fn_bids set status='declined',version=version+1,updated_at=now()
    where load_id=p_load and user_id<>winner and status in ('submitted','countered');
  update fn_bids set status='accepted',version=version+1,updated_at=now()
    where load_id=p_load and user_id=winner and status in ('submitted','countered');
  insert into fn_bookings(load_id,user_id,amount,source) values(p_load,winner,price,origin) returning id into result;
  insert into fn_notifications(recipient,subject,detail) values('sturma@blbxcritical.com','Carrier reservation - dispatch action required',p.company||' reserved load '||l.external_id||' for $'||price||'. Review in /agent-desk and complete TAI assignment.');
  insert into fn_notifications(recipient,subject,detail) values(p.email,'Load reserved - awaiting dispatch','Your load reservation was received. Dispatch will confirm assignment and send the rate confirmation.');
  return result;
end $function$;

CREATE OR REPLACE FUNCTION public.fn_bump_load_sync_insert()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
  insert into fn_load_sync_state(id,version) values ('carrier:*',1)
    on conflict(id) do update set version=fn_load_sync_state.version+1;
  insert into fn_load_sync_state(id,version)
    select 'customer:'||customer_account_id,1
    from new_rows where customer_account_id is not null
    group by customer_account_id order by customer_account_id
      on conflict(id) do update set version=fn_load_sync_state.version+1;
  return null;
end $function$;

CREATE OR REPLACE FUNCTION public.fn_bump_load_sync_update()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
  insert into fn_load_sync_state(id,version) values ('carrier:*',1)
      on conflict(id) do update set version=fn_load_sync_state.version+1;
  insert into fn_load_sync_state(id,version)
    select 'customer:'||customer_account_id,1
    from (
      select customer_account_id from old_rows
      union
      select customer_account_id from new_rows
    ) accounts
    where customer_account_id is not null
    order by customer_account_id
    on conflict(id) do update set version=fn_load_sync_state.version+1;
  return null;
end $function$;

CREATE OR REPLACE FUNCTION public.fn_carrier_ready(p_user uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare p fn_profiles; expiry date;
begin
  select * into p from fn_profiles where user_id=p_user;
  if not found or p.role<>'carrier' or p.status<>'approved' or p.highway_status<>'verified'
    or nullif(btrim(p.company),'') is null
    or exists(select 1 from unnest(array['contact','phone','dot','equipment','lanes']) required(field)
      where nullif(btrim(p.details->>required.field),'') is null)
    or (p.details->>'contract_ack') is distinct from 'yes'
    or coalesce(p.details->>'factoring','') not in ('yes','no')
    or coalesce(p.details->>'insurance_expiry','') !~ '^\d{4}-\d{2}-\d{2}$'
    then return false; end if;
  begin
    expiry:=(p.details->>'insurance_expiry')::date;
  exception when datetime_field_overflow or invalid_datetime_format then
    return false;
  end;
  if expiry<(now() at time zone 'America/Chicago')::date then return false; end if;
  -- A newly uploaded master packet requires a fresh staff content review even
  -- when older individual files or an earlier reviewed packet cover every kind.
  if exists(select 1 from fn_documents d where d.user_id=p_user and d.kind='combined'
    and (d.reviewed_by is null or d.reviewed_at is null)) then return false; end if;
  return not exists(
    select 1 from unnest(array['packet','coi','w9'] ||
      case when p.details->>'factoring'='yes' then array['noa'] else array[]::text[] end) required(kind)
    where not exists(
      select 1 from fn_documents d where d.user_id=p_user and
        (d.kind=required.kind or (d.kind='combined' and d.reviewed_by is not null
          and d.reviewed_at is not null and required.kind=any(d.included_kinds)))
    )
  );
end $function$;

CREATE OR REPLACE FUNCTION public.fn_customer_request(p_user uuid, p_kind text, p_load uuid, p_details jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare p fn_profiles; result uuid;
begin
  select * into p from fn_profiles where user_id=p_user;
  if p.role is distinct from 'customer' or p.status='suspended' then raise exception 'Customer access required'; end if;
  if p_kind in ('pod','invoice') and not exists(select 1 from fn_loads where id=p_load and customer_account_id=p.customer_account_id and p.status='approved') then raise exception 'Shipment not found'; end if;
  if p_kind='load' and p_load is not null then raise exception 'Invalid load request'; end if;
  insert into fn_requests(user_id,kind,load_id,details) values(p_user,p_kind,p_load,p_details) returning id into result;
  insert into fn_notifications(recipient,subject,detail) values('sturma@blbxcritical.com','Customer '||p_kind||' request',p.company||' submitted a request. Review it in /agent-desk. Request '||result);
  return result;
end $function$;

CREATE OR REPLACE FUNCTION public.fn_ingest_loads(p_rows jsonb)
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare total integer;
begin
  insert into fn_loads(external_id,customer_account_id,status,origin_city,origin_state,dest_city,dest_state,pickup_date,delivery_date,equipment,weight_lbs,dimensions,carrier_offer_usd,auto_book,tracking_location,tracking_at,updated_at)
    select external_id,customer_account_id,status,origin_city,origin_state,dest_city,dest_state,pickup_date,delivery_date,equipment,weight_lbs,dimensions,carrier_offer_usd,auto_book,tracking_location,tracking_at,updated_at
    from jsonb_populate_recordset(null::fn_loads,p_rows)
  on conflict(external_id) do update set customer_account_id=excluded.customer_account_id,status=excluded.status,
    origin_city=excluded.origin_city,origin_state=excluded.origin_state,dest_city=excluded.dest_city,dest_state=excluded.dest_state,
    pickup_date=excluded.pickup_date,delivery_date=excluded.delivery_date,equipment=excluded.equipment,weight_lbs=excluded.weight_lbs,dimensions=excluded.dimensions,
    carrier_offer_usd=excluded.carrier_offer_usd,auto_book=excluded.auto_book,tracking_location=excluded.tracking_location,tracking_at=excluded.tracking_at,updated_at=excluded.updated_at,
    customer_scope_withdrawn=fn_loads.customer_scope_withdrawn
      or (fn_loads.customer_account_id is not null
        and fn_loads.customer_account_id is distinct from excluded.customer_account_id),
    customer_scope_blocked_ids=case
      when excluded.updated_at>fn_loads.updated_at then '{}'::text[]
      when fn_loads.customer_account_id is not null
        and fn_loads.customer_account_id is distinct from excluded.customer_account_id
        and not (fn_loads.customer_account_id=any(fn_loads.customer_scope_blocked_ids))
        then array_append(fn_loads.customer_scope_blocked_ids,fn_loads.customer_account_id)
      else fn_loads.customer_scope_blocked_ids end
  where excluded.updated_at>fn_loads.updated_at
     or (excluded.updated_at=fn_loads.updated_at
       and (excluded.customer_account_id is null
         or not (excluded.customer_account_id=any(fn_loads.customer_scope_blocked_ids))));
  get diagnostics total=row_count;
  return total;
end $function$;

CREATE OR REPLACE FUNCTION public.fn_profile_from_auth_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
end $function$;

CREATE OR REPLACE FUNCTION public.fn_review_profile(p_actor uuid, p_staff boolean, p_user uuid, p_version integer, p_status text, p_highway text, p_account text, p_note text, p_document_reviews jsonb DEFAULT '[]'::jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  p fn_profiles; d fn_documents; item jsonb; doc_id uuid;
  seen uuid[]:='{}'; coverage text[]; account_id text;
begin
  if p_staff is distinct from true or p_actor is null
    then raise exception 'Staff required'; end if;
  if p_status is null or p_status not in ('approved','changes_requested','suspended')
    then raise exception 'Choose a review outcome'; end if;
  if p_highway is null or p_highway not in ('awaiting_invitation','invited','verified')
    then raise exception 'Invalid Highway status'; end if;
  if p_note is null or length(p_note)>1000
    then raise exception 'Invalid review note'; end if;
  if p_account is not null and length(p_account)>120
    then raise exception 'Invalid customer account'; end if;
  account_id:=nullif(btrim(coalesce(p_account,'')),'');
  if jsonb_typeof(p_document_reviews) is distinct from 'array'
    then raise exception 'Invalid document review checklist'; end if;
  if jsonb_array_length(p_document_reviews)>100
    then raise exception 'Too many document reviews'; end if;

  select * into p from fn_profiles where user_id=p_user for update;
  if not found then raise exception 'Profile not found'; end if;
  if p.version is distinct from p_version
    then raise exception 'Profile changed. Refresh before reviewing'; end if;
  if p.role<>'carrier' and jsonb_array_length(p_document_reviews)>0
    then raise exception 'Only carrier packets can be reviewed'; end if;

  for item in select value from jsonb_array_elements(p_document_reviews) loop
    if jsonb_typeof(item) is distinct from 'object'
      or jsonb_typeof(item->'id') is distinct from 'string'
      or jsonb_typeof(item->'confirmed') is distinct from 'boolean'
      or jsonb_typeof(item->'included_kinds') is distinct from 'array'
      then raise exception 'Invalid document review'; end if;
    doc_id:=(item->>'id')::uuid;
    if doc_id=any(seen) then raise exception 'Duplicate document review'; end if;
    seen:=array_append(seen,doc_id);
    if jsonb_array_length(item->'included_kinds')>4 or exists(
      select 1 from jsonb_array_elements(item->'included_kinds') entry(value)
      where jsonb_typeof(entry.value)<>'string'
        or (entry.value#>>'{}') not in ('packet','coi','w9','noa')
    ) then raise exception 'Invalid included document kind'; end if;
    -- Match DOCUMENT_KINDS in the portal contract, independent of input order.
    select coalesce(array_agg(value order by
      array_position(array['packet','coi','w9','noa']::text[],value)),'{}'::text[])
      into coverage from jsonb_array_elements_text(item->'included_kinds') entry(value);
    if cardinality(coverage)<>(select count(distinct value) from unnest(coverage) entry(value))
      then raise exception 'Duplicate included document kind'; end if;
    select * into d from fn_documents where id=doc_id and user_id=p_user for update;
    if not found or d.kind not in ('packet','combined')
      then raise exception 'Packet not found for this carrier'; end if;
    if (item->>'confirmed')::boolean is false then
      if cardinality(coverage)<>0
        then raise exception 'An unconfirmed packet cannot include document kinds'; end if;
      -- Revocation is part of this transaction. A legacy standalone packet has
      -- no staff coverage to revoke and retains its original kind.
      if d.kind='combined' then
        update fn_documents set included_kinds='{}',reviewed_by=null,reviewed_at=null
          where id=d.id;
      end if;
      continue;
    end if;
    -- Legacy packet files can be classified without reuploading. Staff inspects
    -- the actual private file; a filename is not proof of its contents or MIME.
    -- Compare coverage as a set so older alphabetical arrays keep their audit
    -- timestamp when staff submits the same confirmed contents again.
    if d.kind='packet' or d.reviewed_by is null
      or cardinality(d.included_kinds)<>cardinality(coverage)
      or not (d.included_kinds @> coverage and d.included_kinds <@ coverage) then
      update fn_documents set kind='combined',included_kinds=coverage,
        reviewed_by=p_actor,reviewed_at=now() where id=d.id;
    end if;
  end loop;

  if p_status='approved' and (
    nullif(btrim(p.company),'') is null
    or nullif(btrim(p.details->>'contact'),'') is null
    or nullif(btrim(p.details->>'phone'),'') is null
    or (p.role='customer' and account_id is null)
  ) then raise exception 'Complete required company details before approval'; end if;
  update fn_profiles set status=p_status,highway_status=p_highway,
    customer_account_id=case when p.role='customer' then account_id else null end,
    review_note=p_note,version=version+1,updated_at=now() where user_id=p_user;
  if p_status='approved' and p.role='carrier' and not fn_carrier_ready(p_user)
    then raise exception 'Approval needs complete documents, current insurance and Highway verification'; end if;
end $function$;

CREATE OR REPLACE FUNCTION public.fn_save_profile(p_user uuid, p_company text, p_details jsonb, p_submit boolean)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
end $function$;

CREATE OR REPLACE FUNCTION public.get_rate_con_draft(draft_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  draft public.rate_con_drafts;
begin
  select * into draft from public.rate_con_drafts where id = draft_id;
  if draft.id is null then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  return jsonb_build_object('ok', true, 'id', draft.id, 'payload', draft.payload);
end;
$function$;

CREATE OR REPLACE FUNCTION public.list_recent_rate_cons(max_rows integer DEFAULT 20)
 RETURNS SETOF rate_cons
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select * from public.rate_cons order by created_at desc limit least(coalesce(max_rows, 20), 50);
$function$;

CREATE OR REPLACE FUNCTION public.save_rate_con_draft(payload jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  draft public.rate_con_drafts;
begin
  insert into public.rate_con_drafts (payload) values (coalesce(payload, '{}'::jsonb))
  returning * into draft;
  return jsonb_build_object('ok', true, 'id', draft.id, 'payload', draft.payload);
end;
$function$;

CREATE OR REPLACE FUNCTION public.set_loads_updated_at()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
  new.updated_at = now();
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.submit_rate_con(payload jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  sid text;
  rc public.rate_cons;
  pickup_ts timestamptz;
  delivery_ts timestamptz;
  weight_n numeric;
  pieces_n integer;
  miles_n integer;
  sell_n numeric;
  cost_n numeric;
begin
  sid := nullif(trim(coalesce(payload->>'shipment_id', payload->>'load_number', '')), '');
  if sid is null then
    sid := 'RC-' || to_char(now() at time zone 'utc', 'YYYYMMDD') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));
  end if;

  begin pickup_ts := nullif(payload->>'pickup_date','')::timestamptz; exception when others then pickup_ts := null; end;
  begin delivery_ts := nullif(payload->>'delivery_date','')::timestamptz; exception when others then delivery_ts := null; end;
  begin weight_n := nullif(payload->>'weight','')::numeric; exception when others then weight_n := null; end;
  begin pieces_n := nullif(payload->>'pieces','')::integer; exception when others then pieces_n := null; end;
  begin miles_n := nullif(payload->>'miles','')::integer; exception when others then miles_n := null; end;
  begin sell_n := nullif(payload->>'rate_sell','')::numeric; exception when others then sell_n := null; end;
  begin cost_n := nullif(payload->>'rate_cost','')::numeric; exception when others then cost_n := null; end;

  insert into public.rate_cons (
    shipment_id, status, source, source_subject, source_from, source_message_id, raw_text,
    customer_name, broker_name, load_number, ref_number, po_number, bol_number,
    pickup_name, pickup_address, origin_city, origin_state, origin_zip, pickup_date, pickup_window, pickup_contact, pickup_phone,
    consignee_name, delivery_address, dest_city, dest_state, dest_zip, delivery_date, delivery_window, delivery_contact, delivery_phone,
    equipment, commodity, weight, pieces, miles, rate_sell, rate_cost, special_instructions, notes
  ) values (
    sid,
    coalesce(nullif(payload->>'status',''), 'submitted'),
    coalesce(nullif(payload->>'source',''), 'manual'),
    payload->>'source_subject',
    payload->>'source_from',
    payload->>'source_message_id',
    payload->>'raw_text',
    payload->>'customer_name',
    payload->>'broker_name',
    coalesce(nullif(payload->>'load_number',''), sid),
    payload->>'ref_number',
    payload->>'po_number',
    payload->>'bol_number',
    payload->>'pickup_name',
    payload->>'pickup_address',
    payload->>'origin_city',
    payload->>'origin_state',
    payload->>'origin_zip',
    pickup_ts,
    payload->>'pickup_window',
    payload->>'pickup_contact',
    payload->>'pickup_phone',
    payload->>'consignee_name',
    payload->>'delivery_address',
    payload->>'dest_city',
    payload->>'dest_state',
    payload->>'dest_zip',
    delivery_ts,
    payload->>'delivery_window',
    payload->>'delivery_contact',
    payload->>'delivery_phone',
    payload->>'equipment',
    payload->>'commodity',
    weight_n,
    pieces_n,
    miles_n,
    sell_n,
    cost_n,
    payload->>'special_instructions',
    payload->>'notes'
  )
  on conflict (shipment_id) do update set
    status = excluded.status,
    source = excluded.source,
    source_subject = excluded.source_subject,
    source_from = excluded.source_from,
    source_message_id = excluded.source_message_id,
    raw_text = excluded.raw_text,
    customer_name = excluded.customer_name,
    broker_name = excluded.broker_name,
    load_number = excluded.load_number,
    ref_number = excluded.ref_number,
    po_number = excluded.po_number,
    bol_number = excluded.bol_number,
    pickup_name = excluded.pickup_name,
    pickup_address = excluded.pickup_address,
    origin_city = excluded.origin_city,
    origin_state = excluded.origin_state,
    origin_zip = excluded.origin_zip,
    pickup_date = excluded.pickup_date,
    pickup_window = excluded.pickup_window,
    pickup_contact = excluded.pickup_contact,
    pickup_phone = excluded.pickup_phone,
    consignee_name = excluded.consignee_name,
    delivery_address = excluded.delivery_address,
    dest_city = excluded.dest_city,
    dest_state = excluded.dest_state,
    dest_zip = excluded.dest_zip,
    delivery_date = excluded.delivery_date,
    delivery_window = excluded.delivery_window,
    delivery_contact = excluded.delivery_contact,
    delivery_phone = excluded.delivery_phone,
    equipment = excluded.equipment,
    commodity = excluded.commodity,
    weight = excluded.weight,
    pieces = excluded.pieces,
    miles = excluded.miles,
    rate_sell = excluded.rate_sell,
    rate_cost = excluded.rate_cost,
    special_instructions = excluded.special_instructions,
    notes = excluded.notes,
    updated_at = now()
  returning * into rc;

  insert into public.shipments (
    shipment_id, ref_number, bol_number, status,
    origin_city, origin_state, origin_zip,
    dest_city, dest_state, dest_zip,
    pickup_date, delivery_date,
    customer_name, equipment, weight,
    rate_sell, rate_cost, last_status_note, raw
  ) values (
    rc.shipment_id, rc.ref_number, rc.bol_number, 'new',
    rc.origin_city, rc.origin_state, rc.origin_zip,
    rc.dest_city, rc.dest_state, rc.dest_zip,
    rc.pickup_date, rc.delivery_date,
    rc.customer_name, rc.equipment, rc.weight,
    rc.rate_sell, rc.rate_cost,
    left(coalesce(rc.special_instructions, rc.notes, ''), 240),
    jsonb_build_object('rate_con_id', rc.id, 'source', rc.source, 'payload', payload)
  )
  on conflict (shipment_id) do update set
    ref_number = excluded.ref_number,
    bol_number = excluded.bol_number,
    origin_city = excluded.origin_city,
    origin_state = excluded.origin_state,
    origin_zip = excluded.origin_zip,
    dest_city = excluded.dest_city,
    dest_state = excluded.dest_state,
    dest_zip = excluded.dest_zip,
    pickup_date = excluded.pickup_date,
    delivery_date = excluded.delivery_date,
    customer_name = excluded.customer_name,
    equipment = excluded.equipment,
    weight = excluded.weight,
    rate_sell = excluded.rate_sell,
    rate_cost = excluded.rate_cost,
    last_status_note = excluded.last_status_note,
    raw = excluded.raw,
    updated_at = now();

  insert into public.loads (
    external_id, reference, status,
    origin_city, origin_state, dest_city, dest_state,
    pickup_date, delivery_date, equipment, weight_lbs, commodity,
    distance_mi, rate_usd, notes
  ) values (
    rc.shipment_id, rc.ref_number, 'available',
    rc.origin_city, rc.origin_state, rc.dest_city, rc.dest_state,
    rc.pickup_date::date, rc.delivery_date::date, rc.equipment,
    case when rc.weight is null then null else round(rc.weight)::integer end,
    rc.commodity, rc.miles, coalesce(rc.rate_cost, rc.rate_sell),
    rc.special_instructions
  )
  on conflict (external_id) do update set
    reference = excluded.reference,
    origin_city = excluded.origin_city,
    origin_state = excluded.origin_state,
    dest_city = excluded.dest_city,
    dest_state = excluded.dest_state,
    pickup_date = excluded.pickup_date,
    delivery_date = excluded.delivery_date,
    equipment = excluded.equipment,
    weight_lbs = excluded.weight_lbs,
    commodity = excluded.commodity,
    distance_mi = excluded.distance_mi,
    rate_usd = excluded.rate_usd,
    notes = excluded.notes,
    updated_at = now();

  return jsonb_build_object('ok', true, 'rate_con', to_jsonb(rc), 'shipment_id', rc.shipment_id);
end;
$function$;

do $$ begin
  if not exists (select 1 from pg_trigger where tgname = 'fn_load_sync_insert' and tgrelid = 'public.fn_loads'::regclass) then
    CREATE TRIGGER fn_load_sync_insert AFTER INSERT ON public.fn_loads REFERENCING NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION fn_bump_load_sync_insert();
  end if;
end $$;
do $$ begin
  if not exists (select 1 from pg_trigger where tgname = 'fn_load_sync_update' and tgrelid = 'public.fn_loads'::regclass) then
    CREATE TRIGGER fn_load_sync_update AFTER UPDATE ON public.fn_loads REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION fn_bump_load_sync_update();
  end if;
end $$;
do $$ begin
  if not exists (select 1 from pg_trigger where tgname = 'loads_set_updated_at' and tgrelid = 'public.loads'::regclass) then
    CREATE TRIGGER loads_set_updated_at BEFORE UPDATE ON public.loads FOR EACH ROW EXECUTE FUNCTION set_loads_updated_at();
  end if;
end $$;

alter table public.fn_bids enable row level security;
alter table public.fn_bookings enable row level security;
alter table public.fn_company_documents enable row level security;
alter table public.fn_documents enable row level security;
alter table public.fn_load_documents enable row level security;
alter table public.fn_load_sync_state enable row level security;
alter table public.fn_loads enable row level security;
alter table public.fn_notifications enable row level security;
alter table public.fn_profiles enable row level security;
alter table public.fn_requests enable row level security;
alter table public.fn_web_requests enable row level security;
alter table public.loads enable row level security;
alter table public.ops_snapshots enable row level security;
alter table public.portal_access_requests enable row level security;
alter table public.rate_con_drafts enable row level security;
alter table public.rate_cons enable row level security;
alter table public.shipment_events enable row level security;
alter table public.shipments enable row level security;

