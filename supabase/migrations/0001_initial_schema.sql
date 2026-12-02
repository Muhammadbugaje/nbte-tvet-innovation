-- ============================================================================
-- NBTE TVET Innovation Portal — Initial Supabase / PostgreSQL Schema
-- Mirrors the local-first portalStore data model (DATA_VERSION 9).
-- Migration version: 1 (initial)
--
-- Design notes
--   * All business tables use TEXT primary keys. The portal generates stable
--     text ids (inst-fpb, proj-001, user-001, enq-001 …) that are also the
--     foreign keys, so the browser store and the database share one id space.
--   * profiles has no hard dependency on auth.users in this phase: login is
--     the portal's demo auth. A nullable auth_uid column is reserved so
--     Supabase Auth (JWT) can be switched on later without a schema change.
--   * RLS is enabled everywhere. Policies marked "demo-auth phase" allow the
--     anon key full access because there is no JWT yet; they are replaced by
--     the authenticated policies when Supabase Auth is wired (Phase 2).
-- ============================================================================

-- Enable extensions
create extension if not exists "pgcrypto";
create extension if not exists "citext";

-- ----------------------------------------------------------------------------
-- 1. Institutions (mirrors InstitutionRecord) — created first: profiles and
--    projects both reference it.
-- ----------------------------------------------------------------------------

create table public.institutions (
  id text primary key,
  code text not null unique,
  name text not null,
  state text not null,
  zone text not null,
  category text not null,
  ownership text not null check (ownership in ('Federal', 'State', 'Private')),
  status text not null check (status in (
    'proposed',
    'under_review',
    'approved',
    'suspended',
    'delisted',
    'approved_for_submission'
  )) default 'proposed',
  portal_enabled boolean not null default false,
  status_reason text,
  hub_status text check (hub_status in ('under consideration', 'approved', 'not participating')) default 'not participating',
  hub_support text,
  desk_officer_name text,
  desk_officer_designation text,
  desk_officer_email citext,
  desk_officer_phone text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_institutions_code on public.institutions(code);
create index idx_institutions_status on public.institutions(status);
create index idx_institutions_state on public.institutions(state);
create index idx_institutions_zone on public.institutions(zone);

-- ----------------------------------------------------------------------------
-- 2. Profiles (portal user accounts, mirrors UserRecord)
-- ----------------------------------------------------------------------------

create table public.profiles (
  id text primary key,
  email citext not null unique,
  full_name text not null,
  role text not null check (role in (
    'superadmin',
    'nbte_desk_officer',
    'ir_officer',
    'review_committee',
    'ict_publisher',
    'institution_desk_officer',
    'industry_partner'
  )),
  institution_id text references public.institutions(id) on delete set null,
  status text not null check (status in ('active', 'inactive')) default 'active',
  -- Demo-auth phase: the portal checks these locally. Move to Supabase Auth
  -- (bcrypt via auth.users) when real login lands in Phase 2.
  password text,
  -- Industry registration fields
  organisation text,
  phone text,
  account_type text check (account_type in ('organisation', 'personal')),
  avatar_url text,
  -- Reserved for Supabase Auth linkage (Phase 2)
  auth_uid uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_profiles_email on public.profiles(email);
create index idx_profiles_role on public.profiles(role);
create index idx_profiles_institution_id on public.profiles(institution_id);

-- ----------------------------------------------------------------------------
-- 3. Categories (project taxonomy, mirrors CategoryRecord)
-- ----------------------------------------------------------------------------

create table public.categories (
  id text primary key,
  code text not null unique,
  name text not null,
  description text,
  tone text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create index idx_categories_code on public.categories(code);
create index idx_categories_active on public.categories(active);

-- ----------------------------------------------------------------------------
-- 4. Projects (mirrors ProjectRecord)
-- ----------------------------------------------------------------------------

create table public.projects (
  id text primary key,
  project_ref text unique,
  institution_id text not null references public.institutions(id) on delete cascade,
  institution_name text not null,
  title text not null,
  category text not null,
  project_type text not null,
  status text not null check (status in (
    'draft',
    'submitted',
    'under_review',
    'hold',
    'approved',
    'published',
    'rejected',
    'withdrawn'
  )) default 'draft',
  summary text,
  summary_clearance text check (summary_clearance in ('pending', 'cleared', 'returned')) default 'pending',
  photo_clearance text check (photo_clearance in ('pending', 'cleared', 'returned', 'no_photo')) default 'pending',
  has_photo boolean not null default false,
  photo_url text,
  photo_caption text,
  restrictions text default 'None',
  declarations boolean[] default '{}',
  clearance_reference text,
  authorising_officer text,
  authorising_designation text,
  documents jsonb default '[]'::jsonb,
  answers jsonb default '{}'::jsonb,
  summary_version integer not null default 1,
  photo_version integer not null default 1,
  caption_version integer not null default 1,
  restrictions_version integer not null default 1,
  approved_snapshot jsonb,
  score integer,
  grade text,
  assigned_reviewer_id text references public.profiles(id) on delete set null,
  assigned_reviewer_name text,
  assigned_at timestamptz,
  review_due_at timestamptz,
  hold_note text,
  action_owner text,
  hold_due_at timestamptz,
  public_slug text unique,
  published_at timestamptz,
  unpublish_reason text,
  withdraw_reason text,
  submitted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_projects_institution_id on public.projects(institution_id);
create index idx_projects_status on public.projects(status);
create index idx_projects_category on public.projects(category);
create index idx_projects_public_slug on public.projects(public_slug);
create index idx_projects_published_at on public.projects(published_at);
create index idx_projects_assigned_reviewer_id on public.projects(assigned_reviewer_id);
create index idx_projects_created_at on public.projects(created_at);

-- ----------------------------------------------------------------------------
-- 5. Reviews (mirrors ReviewRecord)
-- ----------------------------------------------------------------------------

create table public.reviews (
  id text primary key,
  project_id text not null references public.projects(id) on delete cascade,
  project_ref text not null,
  reviewer_id text not null references public.profiles(id) on delete cascade,
  reviewer text not null,
  round integer not null default 1,
  checks jsonb not null default '{}'::jsonb,
  scores jsonb not null default '{}'::jsonb,
  total integer not null default 0,
  grade text,
  decision text not null check (decision in ('approved', 'hold', 'reject', 'return')) default 'return',
  reason_codes text[] default '{}',
  note text,
  action_owner text,
  due_at timestamptz,
  conflict boolean not null default false,
  chair text,
  departmental_auth text,
  versions_seen jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_reviews_project_id on public.reviews(project_id);
create index idx_reviews_reviewer_id on public.reviews(reviewer_id);
create index idx_reviews_decision on public.reviews(decision);

-- ----------------------------------------------------------------------------
-- 6. Enquiries (mirrors EnquiryRecord)
-- ----------------------------------------------------------------------------

create table public.enquiries (
  id text primary key,
  reference text not null unique,
  project_id text references public.projects(id) on delete set null,
  project_ref text,
  project_title text,
  partner_name text not null,
  organisation text not null,
  email citext not null,
  phone text,
  -- Reason category chosen by the enquirer (Partnership, Funding, …)
  reason text,
  -- Free-text details when reason = 'Other'
  reason_other text,
  message text not null,
  consent boolean not null default false,
  status text not null check (status in ('new', 'held', 'routed', 'responded', 'closed')) default 'new',
  priority text not null check (priority in ('low', 'normal', 'high')) default 'normal',
  routed_to text,
  routed_to_id text references public.institutions(id) on delete set null,
  routed_by text,
  routed_at timestamptz,
  response_due_at timestamptz,
  institution_response text,
  close_outcome text,
  ir_notes text default '',
  messages jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_enquiries_reference on public.enquiries(reference);
create index idx_enquiries_status on public.enquiries(status);
create index idx_enquiries_project_id on public.enquiries(project_id);
create index idx_enquiries_email on public.enquiries(email);

-- ----------------------------------------------------------------------------
-- 7. Notifications (mirrors NotificationRecord)
-- ----------------------------------------------------------------------------

create table public.notifications (
  id text primary key,
  audience text not null check (audience in (
    'superadmin',
    'nbte_desk_officer',
    'ir_officer',
    'review_committee',
    'ict_publisher',
    'institution_desk_officer',
    'industry_partner',
    'all'
  )) default 'all',
  title text not null,
  body text not null,
  link text,
  tone text check (tone in ('success', 'warning', 'info', 'primary')) default 'info',
  -- Users who have read this notification
  read_by text[] not null default '{}',
  created_at timestamptz not null default now()
);

create index idx_notifications_audience on public.notifications(audience);
create index idx_notifications_created_at on public.notifications(created_at);

-- ----------------------------------------------------------------------------
-- 8. Activity / Audit trail (mirrors ActivityRecord)
-- ----------------------------------------------------------------------------

create table public.activity (
  id text primary key,
  actor text not null,
  role text,
  action text not null,
  old_value text,
  new_value text,
  project_id text references public.projects(id) on delete set null,
  time text,
  tone text check (tone in ('success', 'warning', 'info', 'primary')) default 'info',
  created_at timestamptz not null default now()
);

create index idx_activity_project_id on public.activity(project_id);
create index idx_activity_created_at on public.activity(created_at);
create index idx_activity_actor on public.activity(actor);

-- ----------------------------------------------------------------------------
-- 9. Request types (mirrors RequestTypeRecord)
-- ----------------------------------------------------------------------------

create table public.request_types (
  id text primary key,
  code text not null unique,
  name text not null,
  description text,
  "group" text not null check ("group" in ('Submission', 'Registry', 'Industry', 'Support', 'Access')),
  sla_days integer not null default 7,
  requires_approval boolean not null default true,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create index idx_request_types_code on public.request_types(code);
create index idx_request_types_active on public.request_types(active);

-- ----------------------------------------------------------------------------
-- 10. Business rules (mirrors RuleRecord)
-- ----------------------------------------------------------------------------

create table public.rules (
  id text primary key,
  code text not null unique,
  name text not null,
  description text,
  module text not null,
  severity text not null check (severity in ('info', 'warning', 'critical')) default 'info',
  enabled boolean not null default true,
  created_at timestamptz not null default now()
);

create index idx_rules_code on public.rules(code);
create index idx_rules_enabled on public.rules(enabled);

-- ----------------------------------------------------------------------------
-- 11. Settings (singleton — exactly one row, mirrors PortalSettings)
-- ----------------------------------------------------------------------------

create table public.settings (
  id text primary key default 'singleton',
  portal_name text not null default 'NBTE TVET Research & Innovation Portal',
  support_email citext,
  organisation text not null default 'National Board for Technical Education',
  brand_tagline text not null default 'Research & Innovation',
  contact_phone text,
  contact_address text,
  academic_year text not null default '2026',
  simulated_email boolean not null default true,
  publication_gate boolean not null default true,
  show_demo_credentials boolean not null default true,
  allow_self_registration boolean not null default false,
  require_email_verification boolean not null default true,
  default_role text not null default 'institution_desk_officer',
  review_pass_score integer not null default 60,
  submission_open boolean not null default true,
  maintenance_mode boolean not null default false,
  items_per_page integer not null default 9,
  demo_ribbon boolean not null default true,
  default_review_days integer not null default 14,
  default_enquiry_days integer not null default 7,
  show_scores_to_institutions boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Enforce "one settings row ever" at the database level
create unique index settings_single_row on public.settings ((true));

-- ----------------------------------------------------------------------------
-- 12. Role permissions (role x module action matrix)
-- ----------------------------------------------------------------------------

create table public.role_permissions (
  id text primary key,
  role text not null,
  module text not null,
  actions text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(role, module)
);

create index idx_role_permissions_role on public.role_permissions(role);

-- ----------------------------------------------------------------------------
-- 13. App metadata (sync bookkeeping: data version, last sync)
-- ----------------------------------------------------------------------------

create table public.app_meta (
  key text primary key,
  value text,
  updated_at timestamptz not null default now()
);

-- ============================================================================
-- Row Level Security (RLS)
-- ============================================================================
-- RLS is enabled on every table. Two policy families exist:
--   * "demo-auth phase" — permissive policies for the anon key, because the
--     portal still uses its own demo login (no JWT yet).
--   * authenticated policies — the Phase 2 target once Supabase Auth is on.
-- When Supabase Auth lands, drop the anon policies; nothing else changes.
-- ============================================================================

alter table public.institutions enable row level security;
alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.projects enable row level security;
alter table public.reviews enable row level security;
alter table public.enquiries enable row level security;
alter table public.notifications enable row level security;
alter table public.activity enable row level security;
alter table public.request_types enable row level security;
alter table public.rules enable row level security;
alter table public.settings enable row level security;
alter table public.role_permissions enable row level security;
alter table public.app_meta enable row level security;

-- ----------------------------------------------------------------------------
-- Demo-auth phase: anon key may read and write every table
-- ----------------------------------------------------------------------------
create policy "anon_all_institutions" on public.institutions
  for all to anon using (true) with check (true);
create policy "anon_all_profiles" on public.profiles
  for all to anon using (true) with check (true);
create policy "anon_all_categories" on public.categories
  for all to anon using (true) with check (true);
create policy "anon_all_projects" on public.projects
  for all to anon using (true) with check (true);
create policy "anon_all_reviews" on public.reviews
  for all to anon using (true) with check (true);
create policy "anon_all_enquiries" on public.enquiries
  for all to anon using (true) with check (true);
create policy "anon_all_notifications" on public.notifications
  for all to anon using (true) with check (true);
create policy "anon_all_activity" on public.activity
  for all to anon using (true) with check (true);
create policy "anon_all_request_types" on public.request_types
  for all to anon using (true) with check (true);
create policy "anon_all_rules" on public.rules
  for all to anon using (true) with check (true);
create policy "anon_all_settings" on public.settings
  for all to anon using (true) with check (true);
create policy "anon_all_role_permissions" on public.role_permissions
  for all to anon using (true) with check (true);
create policy "anon_all_app_meta" on public.app_meta
  for all to anon using (true) with check (true);

-- ----------------------------------------------------------------------------
-- Phase 2 (authenticated / JWT) policies — kept ready, harmless today
-- ----------------------------------------------------------------------------
create policy "profiles_select_own"
  on public.profiles for select
  to authenticated
  using ( auth.uid()::text = id );

create policy "profiles_select_all_authenticated"
  on public.profiles for select
  to authenticated
  using ( true );

create policy "profiles_update_own"
  on public.profiles for update
  to authenticated
  using ( auth.uid()::text = id )
  with check ( auth.uid()::text = id );

create policy "institutions_select_all_authenticated"
  on public.institutions for select
  to authenticated
  using ( true );

create policy "institutions_write_superadmin"
  on public.institutions for all
  to authenticated
  using ( exists (select 1 from public.profiles where id = auth.uid()::text and role = 'superadmin') )
  with check ( exists (select 1 from public.profiles where id = auth.uid()::text and role = 'superadmin') );

create policy "categories_select_all_authenticated"
  on public.categories for select
  to authenticated
  using ( true );

create policy "categories_write_superadmin"
  on public.categories for all
  to authenticated
  using ( exists (select 1 from public.profiles where id = auth.uid()::text and role = 'superadmin') )
  with check ( exists (select 1 from public.profiles where id = auth.uid()::text and role = 'superadmin') );

create policy "projects_select_all_authenticated"
  on public.projects for select
  to authenticated
  using ( true );

create policy "projects_select_public_published"
  on public.projects for select
  to anon
  using ( status = 'published' );

create policy "projects_update_owner_or_admin"
  on public.projects for update
  to authenticated
  using (
    exists (
      select 1 from public.profiles
      where id = auth.uid()::text
        and (
          role = 'superadmin'
          or (role = 'institution_desk_officer' and institution_id = projects.institution_id)
          or role = 'nbte_desk_officer'
        )
    )
  );

create policy "projects_delete_superadmin"
  on public.projects for delete
  to authenticated
  using ( exists (select 1 from public.profiles where id = auth.uid()::text and role = 'superadmin') );

create policy "reviews_select_all_authenticated"
  on public.reviews for select
  to authenticated
  using ( true );

create policy "reviews_update_owner_or_admin"
  on public.reviews for update
  to authenticated
  using (
    exists (
      select 1 from public.profiles
      where id = auth.uid()::text
        and (role = 'superadmin' or role = 'review_committee' or id = reviews.reviewer_id)
    )
  );

create policy "enquiries_select_all_authenticated"
  on public.enquiries for select
  to authenticated
  using ( true );

create policy "enquiries_update_owner_or_admin"
  on public.enquiries for update
  to authenticated
  using (
    exists (
      select 1 from public.profiles
      where id = auth.uid()::text
        and (role = 'superadmin' or role = 'nbte_desk_officer' or role = 'ir_officer')
    )
  );

create policy "notifications_select_all_authenticated"
  on public.notifications for select
  to authenticated
  using ( true );

create policy "activity_select_all_authenticated"
  on public.activity for select
  to authenticated
  using ( true );

create policy "request_types_select_all_authenticated"
  on public.request_types for select
  to authenticated
  using ( true );

create policy "rules_select_all_authenticated"
  on public.rules for select
  to authenticated
  using ( true );

create policy "settings_select_all_authenticated"
  on public.settings for select
  to authenticated
  using ( true );

create policy "settings_write_superadmin"
  on public.settings for all
  to authenticated
  using ( exists (select 1 from public.profiles where id = auth.uid()::text and role = 'superadmin') )
  with check ( exists (select 1 from public.profiles where id = auth.uid()::text and role = 'superadmin') );

create policy "role_permissions_select_all_authenticated"
  on public.role_permissions for select
  to authenticated
  using ( true );

create policy "app_meta_select_all_authenticated"
  on public.app_meta for select
  to authenticated
  using ( true );

-- ----------------------------------------------------------------------------
-- Updated-at triggers
-- ----------------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger trg_institutions_updated_at
  before update on public.institutions
  for each row execute function public.set_updated_at();

create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

create trigger trg_projects_updated_at
  before update on public.projects
  for each row execute function public.set_updated_at();

create trigger trg_reviews_updated_at
  before update on public.reviews
  for each row execute function public.set_updated_at();

create trigger trg_enquiries_updated_at
  before update on public.enquiries
  for each row execute function public.set_updated_at();

create trigger trg_settings_updated_at
  before update on public.settings
  for each row execute function public.set_updated_at();

create trigger trg_role_permissions_updated_at
  before update on public.role_permissions
  for each row execute function public.set_updated_at();

create trigger trg_app_meta_updated_at
  before update on public.app_meta
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- Grant access to API roles (demo-auth phase: anon needs write access too)
-- ----------------------------------------------------------------------------

grant usage on schema public to anon, authenticated, service_role;

grant select on all tables in schema public to anon, authenticated, service_role;

grant insert, update, delete on all tables in schema public to anon, authenticated;
grant insert, update, delete on all tables in schema public to service_role;

-- anon does not need sequence access (all ids are text)
