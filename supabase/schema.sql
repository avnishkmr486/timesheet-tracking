-- Timesheet Tracking: database schema
-- Run this once in Supabase: SQL Editor > New query > paste > Run.
-- Every table is prefixed tt_ so it can live next to other apps in the same project.
-- Safe to re-run.

-- 2. Uploads (one row per imported file) ---------------------------------
create table if not exists public.tt_uploads (
  id             uuid primary key default gen_random_uuid(),
  file_name      text not null,
  sheet_name     text,
  uploaded_by    text,
  uploaded_at    timestamptz not null default now(),
  total_rows     int not null default 0,
  inserted_rows  int not null default 0,
  duplicate_rows int not null default 0,
  invalid_rows   int not null default 0,
  date_from      date,
  date_to        date
);

-- 3. Timesheet entries ----------------------------------------------------
-- row_hash is a fingerprint of the entry's content plus its occurrence number
-- inside the file. Re-uploading the same rows produces the same hashes, and the
-- unique constraint makes the database ignore them.
create table if not exists public.tt_entries (
  id          bigint generated always as identity primary key,
  row_hash    text not null unique,
  upload_id   uuid references public.tt_uploads(id) on delete cascade,
  employee    text not null,
  emp_id      text,
  team        text,
  client      text,
  project     text,
  task_type   text,
  task_id     text,
  description text,
  work_date   date not null,
  hours       numeric(6,2) not null,
  billable    boolean,
  created_at  timestamptz not null default now()
);
-- Added later: safe to run on an existing database.
alter table public.tt_entries add column if not exists stage text;       -- e.g. Design, Development, Testing
alter table public.tt_entries add column if not exists department text;  -- e.g. Engineering, Quality
alter table public.tt_entries add column if not exists band text;        -- employee band / grade
create index if not exists tt_entries_date_idx     on public.tt_entries (work_date);
create index if not exists tt_entries_employee_idx on public.tt_entries (employee);
create index if not exists tt_entries_upload_idx   on public.tt_entries (upload_id);

-- 4. Settings (anomaly rules etc.) ---------------------------------------
create table if not exists public.tt_settings (
  id          text primary key,
  value       jsonb not null,
  updated_by  text,
  updated_at  timestamptz not null default now()
);

-- 5. Anomaly reviews (confirmed / dismissed + note) ----------------------
create table if not exists public.tt_anomaly_reviews (
  key          text primary key,
  status       text not null check (status in ('open','confirmed','dismissed')),
  note         text,
  reviewed_by  text,
  reviewed_at  timestamptz not null default now()
);

-- 6. Access: open to anyone with the app link (no login) ---------------
-- The app uses the publishable key without signing in, so the anon role needs access.
alter table public.tt_uploads         enable row level security;
alter table public.tt_entries         enable row level security;
alter table public.tt_settings        enable row level security;
alter table public.tt_anomaly_reviews enable row level security;

do $$
declare t text;
begin
  foreach t in array array['tt_uploads','tt_entries','tt_settings','tt_anomaly_reviews'] loop
    execute format('drop policy if exists "%s members all" on public.%I', t, t);
    execute format('drop policy if exists "%s open access" on public.%I', t, t);
    execute format(
      'create policy "%s open access" on public.%I for all to anon, authenticated
         using (true) with check (true)', t, t);
  end loop;
end $$;

grant select, insert, update, delete on
  public.tt_uploads, public.tt_entries, public.tt_settings, public.tt_anomaly_reviews
  to anon, authenticated;

-- 7. AI insights usage log -------------------------------------------------
-- Written only by the tt-insights Edge Function (service role), to cap calls per day.
-- Row level security is on with no policies, so the publishable key can't read or write it.
create table if not exists public.tt_ai_usage (
  id            bigint generated always as identity primary key,
  created_at    timestamptz not null default now(),
  input_tokens  integer,
  output_tokens integer,
  model         text
);
alter table public.tt_ai_usage enable row level security;
revoke all on public.tt_ai_usage from anon, authenticated;
