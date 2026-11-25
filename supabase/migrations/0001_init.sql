-- Creator x Restaurant Collabs: initial schema (PRD v2, roadmap Phase 0-1).
--
-- Covers accounts and approval, creator and restaurant profiles, comp menus, admin
-- pairing, the full Tier 1 collab flow, video delivery and email notifications.
-- Matching, feedback/tier unlocks and Tier 2/3 deals are added in later migrations.
--
-- Trust model: clients READ through row level security. Anything that moves a collab
-- forward (offer, accept, visit, deliver, approve...) goes through the security definer
-- functions at the bottom, which check who is calling and what state the collab is in.
-- Clients have no direct write access to collabs, pairs, videos or notifications.

-- ---------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------

create type public.user_role as enum ('creator', 'restaurant', 'admin');

-- draft: still filling in the profile. pending: waiting on admin. approved / rejected.
create type public.approval_status as enum ('draft', 'pending', 'approved', 'rejected');

create type public.collab_status as enum (
  'offered',             -- restaurant sent an offer, waiting on the creator
  'declined',            -- creator said no
  'cancelled',           -- withdrawn or cancelled before the visit
  'booked',              -- creator accepted the terms and picked a visit date
  'visited',             -- restaurant confirmed the visit; video is due
  'no_show',             -- restaurant reported the creator didn't come
  'delivered',           -- video uploaded, waiting on the restaurant
  'revision_requested',  -- restaurant used its one revision
  'approved',            -- restaurant approved; it can download the file
  'closed',              -- restaurant declined the revised video
  'expired'              -- video never arrived and the restaurant closed the collab
);

-- ---------------------------------------------------------------------------
-- Accounts
-- ---------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  -- Null until the user picks creator or restaurant during onboarding.
  role public.user_role,
  approval_status public.approval_status not null default 'draft',
  display_name text,
  review_note text,
  submitted_at timestamptz,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

-- Kept apart from profiles so it can be shared only after an offer is accepted (PRD 6.4).
create table public.contact_details (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  email text,
  phone text
);

create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, new.raw_user_meta_data ->> 'display_name');
  insert into public.contact_details (user_id, email)
  values (new.id, new.email);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Accounts that signed up before this migration ran get their rows too.
insert into public.profiles (id, display_name)
select id, raw_user_meta_data ->> 'display_name' from auth.users
on conflict (id) do nothing;
insert into public.contact_details (user_id, email)
select id, email from auth.users
on conflict (user_id) do nothing;

-- ---------------------------------------------------------------------------
-- Profiles (PRD 5.1, 5.2)
-- ---------------------------------------------------------------------------

create table public.creator_profiles (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  cuisines text[] not null default '{}',
  cuisine_notes text,
  city text,
  availability text,
  bio text,
  updated_at timestamptz not null default now()
);

create table public.creator_platforms (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references public.creator_profiles (user_id) on delete cascade,
  platform text not null,
  handle text not null,
  follower_count integer check (follower_count >= 0),
  unique (creator_id, platform)
);

-- At least 3 are required before a creator can submit for review: the quality bar.
create table public.portfolio_samples (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references public.creator_profiles (user_id) on delete cascade,
  url text not null,
  caption text,
  created_at timestamptz not null default now()
);

create index portfolio_samples_creator_id_idx on public.portfolio_samples (creator_id);

create table public.restaurant_profiles (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  name text not null,
  cuisines text[] not null default '{}',
  specialties text,
  address text,
  city text,
  vibe_tags text[] not null default '{}',
  vibe_notes text,
  seeking_platforms text[] not null default '{}',
  seeking_style text,
  min_audience integer check (min_audience >= 0),
  -- How many collabs it wants per month (PRD 5.3).
  monthly_collab_budget integer not null default 4 check (monthly_collab_budget between 1 and 100),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Comp menus (PRD 5.3)
-- ---------------------------------------------------------------------------

create table public.comp_menus (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurant_profiles (user_id) on delete cascade,
  name text not null,
  notes text,
  archived_at timestamptz,
  created_at timestamptz not null default now()
);

create index comp_menus_restaurant_id_idx on public.comp_menus (restaurant_id);

create table public.comp_menu_items (
  id uuid primary key default gen_random_uuid(),
  menu_id uuid not null references public.comp_menus (id) on delete cascade,
  name text not null,
  retail_value_cents integer not null check (retail_value_cents >= 0),
  position integer not null default 0
);

create index comp_menu_items_menu_id_idx on public.comp_menu_items (menu_id);

-- ---------------------------------------------------------------------------
-- Pairs and collabs (PRD 3, 5.5)
-- ---------------------------------------------------------------------------

-- A restaurant-creator pair. Created by an admin in Phase 1; by matching later.
create table public.pairs (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurant_profiles (user_id) on delete cascade,
  creator_id uuid not null references public.creator_profiles (user_id) on delete cascade,
  tier smallint not null default 1 check (tier between 1 and 3),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (restaurant_id, creator_id)
);

create index pairs_creator_id_idx on public.pairs (creator_id);

-- Versioned so every collab records the exact text both sides accepted (PRD 5.7).
create table public.content_terms (
  version integer primary key,
  title text not null,
  body text not null,
  creator_may_post boolean not null,
  -- True until a lawyer has reviewed this version. The app shows a banner while true.
  is_draft boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.collabs (
  id uuid primary key default gen_random_uuid(),
  pair_id uuid not null references public.pairs (id) on delete cascade,
  restaurant_id uuid not null references public.restaurant_profiles (user_id) on delete cascade,
  creator_id uuid not null references public.creator_profiles (user_id) on delete cascade,
  tier smallint not null default 1,
  status public.collab_status not null default 'offered',

  -- The comp menu is copied onto the offer, so editing the menu later never changes
  -- what a creator already accepted, and the creator can't swap items.
  comp_menu_id uuid references public.comp_menus (id) on delete set null,
  comp_menu_name text not null,
  comp_notes text,
  comp_items jsonb not null,
  comp_total_cents integer not null,

  visit_window_start date not null,
  visit_window_end date not null,
  visit_date date,
  delivery_deadline date not null,
  deadline_extended boolean not null default false,
  terms_version integer not null references public.content_terms (version),

  revision_count integer not null default 0,
  revision_note text,
  close_reason text,
  -- Where the creator posted it on their own channel, if they did (optional).
  creator_post_url text,

  offered_at timestamptz not null default now(),
  accepted_at timestamptz,
  visited_at timestamptz,
  delivered_at timestamptz,
  approved_at timestamptz,
  ended_at timestamptz,

  check (visit_window_end >= visit_window_start),
  check (delivery_deadline >= visit_window_end)
);

create index collabs_restaurant_id_idx on public.collabs (restaurant_id);
create index collabs_creator_id_idx on public.collabs (creator_id);
create index collabs_pair_id_idx on public.collabs (pair_id);

create table public.collab_terms_acceptances (
  collab_id uuid not null references public.collabs (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  terms_version integer not null references public.content_terms (version),
  accepted_at timestamptz not null default now(),
  primary key (collab_id, user_id)
);

create table public.videos (
  id uuid primary key default gen_random_uuid(),
  collab_id uuid not null references public.collabs (id) on delete cascade,
  version integer not null,
  storage_path text not null unique,
  file_name text,
  size_bytes bigint,
  mime_type text,
  created_at timestamptz not null default now(),
  unique (collab_id, version)
);

-- ---------------------------------------------------------------------------
-- Notifications (PRD 5.9). Rows are emailed by the send-notification Edge Function.
-- ---------------------------------------------------------------------------

create table public.notifications (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null,
  collab_id uuid references public.collabs (id) on delete cascade,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  emailed_at timestamptz,
  email_error text
);

create index notifications_user_id_idx on public.notifications (user_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Seed: draft content terms. Replace with lawyer-reviewed text before real users sign.
-- Defaults from the roadmap: broad perpetual license; creator may post with disclosure.
-- ---------------------------------------------------------------------------

insert into public.content_terms (version, title, body, creator_may_post, is_draft) values (
  1,
  'Tier 1 content terms (draft)',
  'In exchange for the food and drinks listed on this offer, the creator gives the restaurant '
  || 'a broad, perpetual, worldwide, royalty-free license to use, post, edit and share the '
  || 'delivered video on any of the restaurant''s own channels, including paid ads.' || chr(10) || chr(10)
  || 'The creator keeps ownership of the video and may also post it on their own channels. '
  || 'If they do, they must clearly disclose that the meal was gifted (for example #ad or '
  || '"gifted"), as US advertising rules (FTC) require.' || chr(10) || chr(10)
  || 'The restaurant will not alter the video in a way that misrepresents the creator.',
  true,
  true
);

-- ---------------------------------------------------------------------------
-- Helpers used by policies and functions
-- ---------------------------------------------------------------------------

create function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'admin'
  );
$$;

-- True when the caller is an approved account. Approved creators and restaurants can see
-- each other's profiles; anyone else sees only their own.
create function public.is_approved()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and approval_status = 'approved'
  );
$$;

create function public.is_approved_user(target uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles where id = target and approval_status = 'approved'
  );
$$;

-- Contact info is shared once the two have a collab that was accepted (PRD 6.4).
create function public.has_accepted_collab_with(other uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.collabs c
    where c.accepted_at is not null
      and (
        (c.restaurant_id = (select auth.uid()) and c.creator_id = other)
        or (c.creator_id = (select auth.uid()) and c.restaurant_id = other)
      )
  );
$$;

create function public.is_collab_party(target_collab uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.collabs c
    where c.id = target_collab
      and (select auth.uid()) in (c.restaurant_id, c.creator_id)
  );
$$;

create function public.notify(target uuid, notification_kind text, target_collab uuid default null)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.notifications (user_id, kind, collab_id)
  values (target, notification_kind, target_collab);
$$;

create function public.notify_admins(notification_kind text, target_collab uuid default null)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.notifications (user_id, kind, collab_id)
  select id, notification_kind, target_collab from public.profiles where role = 'admin';
$$;

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.contact_details enable row level security;
alter table public.creator_profiles enable row level security;
alter table public.creator_platforms enable row level security;
alter table public.portfolio_samples enable row level security;
alter table public.restaurant_profiles enable row level security;
alter table public.comp_menus enable row level security;
alter table public.comp_menu_items enable row level security;
alter table public.pairs enable row level security;
alter table public.content_terms enable row level security;
alter table public.collabs enable row level security;
alter table public.collab_terms_acceptances enable row level security;
alter table public.videos enable row level security;
alter table public.notifications enable row level security;

-- Accounts
create policy "Read own, approved, or any as admin" on public.profiles
  for select to authenticated
  using (
    id = (select auth.uid())
    or public.is_admin()
    or (approval_status = 'approved' and public.is_approved())
  );

-- Only display_name is writable (see grants); role and approval go through functions.
create policy "Update own profile" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

create policy "Read own or shared contact details" on public.contact_details
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or public.is_admin()
    or public.has_accepted_collab_with(user_id)
  );

create policy "Update own contact details" on public.contact_details
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- Creator and restaurant profiles: owner manages; approved accounts and admins read.
create policy "Read creator profiles" on public.creator_profiles
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or public.is_admin()
    or (public.is_approved() and public.is_approved_user(user_id))
  );

create policy "Manage own creator profile" on public.creator_profiles
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "Read creator platforms" on public.creator_platforms
  for select to authenticated
  using (
    creator_id = (select auth.uid())
    or public.is_admin()
    or (public.is_approved() and public.is_approved_user(creator_id))
  );

create policy "Manage own platforms" on public.creator_platforms
  for all to authenticated
  using (creator_id = (select auth.uid()))
  with check (creator_id = (select auth.uid()));

create policy "Read portfolio samples" on public.portfolio_samples
  for select to authenticated
  using (
    creator_id = (select auth.uid())
    or public.is_admin()
    or (public.is_approved() and public.is_approved_user(creator_id))
  );

create policy "Manage own samples" on public.portfolio_samples
  for all to authenticated
  using (creator_id = (select auth.uid()))
  with check (creator_id = (select auth.uid()));

create policy "Read restaurant profiles" on public.restaurant_profiles
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or public.is_admin()
    or (public.is_approved() and public.is_approved_user(user_id))
  );

create policy "Manage own restaurant profile" on public.restaurant_profiles
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- Comp menus are private to the restaurant. Creators see the copy on their offer.
create policy "Read own comp menus" on public.comp_menus
  for select to authenticated
  using (restaurant_id = (select auth.uid()) or public.is_admin());

create policy "Manage own comp menus" on public.comp_menus
  for all to authenticated
  using (restaurant_id = (select auth.uid()))
  with check (restaurant_id = (select auth.uid()));

create policy "Read own comp menu items" on public.comp_menu_items
  for select to authenticated
  using (
    public.is_admin()
    or exists (
      select 1 from public.comp_menus m
      where m.id = comp_menu_items.menu_id and m.restaurant_id = (select auth.uid())
    )
  );

create policy "Manage own comp menu items" on public.comp_menu_items
  for all to authenticated
  using (
    exists (
      select 1 from public.comp_menus m
      where m.id = comp_menu_items.menu_id and m.restaurant_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.comp_menus m
      where m.id = comp_menu_items.menu_id and m.restaurant_id = (select auth.uid())
    )
  );

-- Pairs, collabs and everything hanging off a collab: the two sides and admins.
create policy "Read own pairs" on public.pairs
  for select to authenticated
  using ((select auth.uid()) in (restaurant_id, creator_id) or public.is_admin());

create policy "Anyone signed in reads terms" on public.content_terms
  for select to authenticated
  using (true);

create policy "Read own collabs" on public.collabs
  for select to authenticated
  using ((select auth.uid()) in (restaurant_id, creator_id) or public.is_admin());

create policy "Read own collab acceptances" on public.collab_terms_acceptances
  for select to authenticated
  using (public.is_collab_party(collab_id) or public.is_admin());

create policy "Read own collab videos" on public.videos
  for select to authenticated
  using (public.is_collab_party(collab_id) or public.is_admin());

create policy "Read own notifications" on public.notifications
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy "Mark own notifications read" on public.notifications
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Grants. Revoke first so nothing depends on the project's default privileges.
-- ---------------------------------------------------------------------------

revoke all on
  public.profiles, public.contact_details, public.creator_profiles,
  public.creator_platforms, public.portfolio_samples, public.restaurant_profiles,
  public.comp_menus, public.comp_menu_items, public.pairs, public.content_terms,
  public.collabs, public.collab_terms_acceptances, public.videos, public.notifications
  from anon, authenticated;

grant select on
  public.profiles, public.contact_details, public.creator_profiles,
  public.creator_platforms, public.portfolio_samples, public.restaurant_profiles,
  public.comp_menus, public.comp_menu_items, public.pairs, public.content_terms,
  public.collabs, public.collab_terms_acceptances, public.videos, public.notifications
  to authenticated;

grant update (display_name) on public.profiles to authenticated;
grant update (phone) on public.contact_details to authenticated;
grant update (read_at) on public.notifications to authenticated;
grant insert, update, delete on
  public.creator_profiles, public.creator_platforms, public.portfolio_samples,
  public.restaurant_profiles, public.comp_menus, public.comp_menu_items
  to authenticated;

-- ---------------------------------------------------------------------------
-- Video storage (PRD 5.5, 6.4). Private bucket; files are reached via signed URLs.
-- Path layout: <collab id>/<random>.<ext>
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('collab-videos', 'collab-videos', false, 2147483648, array['video/*']);

create function public.can_upload_video(folder text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.collabs c
    where c.id::text = folder
      and c.creator_id = (select auth.uid())
      and c.status in ('visited', 'revision_requested')
  );
$$;

create function public.can_read_video(folder text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_admin() or exists (
    select 1 from public.collabs c
    where c.id::text = folder
      and (select auth.uid()) in (c.restaurant_id, c.creator_id)
  );
$$;

create policy "Creator uploads video for own collab" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'collab-videos'
    and public.can_upload_video((storage.foldername(name))[1])
  );

create policy "Collab parties read videos" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'collab-videos'
    and public.can_read_video((storage.foldername(name))[1])
  );

-- ---------------------------------------------------------------------------
-- Actions. Each checks the caller and the current state, then moves things forward.
-- ---------------------------------------------------------------------------

-- Onboarding: pick creator or restaurant, once.
create function public.choose_role(new_role public.user_role)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new_role not in ('creator', 'restaurant') then
    raise exception 'Choose creator or restaurant.';
  end if;
  update public.profiles set role = new_role
  where id = (select auth.uid()) and role is null;
  if not found then
    raise exception 'Your account type is already set.';
  end if;
end;
$$;

-- Onboarding: send a finished profile to the admin for approval.
create function public.submit_for_review()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me public.profiles;
  cp public.creator_profiles;
  rp public.restaurant_profiles;
begin
  select * into me from public.profiles where id = (select auth.uid());
  if me.approval_status not in ('draft', 'rejected') then
    raise exception 'This profile has already been submitted.';
  end if;

  if me.role = 'creator' then
    select * into cp from public.creator_profiles where user_id = me.id;
    if cp is null or cardinality(cp.cuisines) = 0 or coalesce(cp.city, '') = ''
       or coalesce(cp.availability, '') = '' then
      raise exception 'Add your cuisines, city and availability first.';
    end if;
    if not exists (select 1 from public.creator_platforms where creator_id = me.id) then
      raise exception 'Add at least one platform and handle.';
    end if;
    if (select count(*) from public.portfolio_samples where creator_id = me.id) < 3 then
      raise exception 'Add at least 3 samples of past work.';
    end if;
  elsif me.role = 'restaurant' then
    select * into rp from public.restaurant_profiles where user_id = me.id;
    if rp is null or cardinality(rp.cuisines) = 0 or coalesce(rp.address, '') = ''
       or coalesce(rp.city, '') = '' then
      raise exception 'Add your name, cuisine, address and city first.';
    end if;
  else
    raise exception 'Choose an account type first.';
  end if;

  update public.profiles
  set approval_status = 'pending', submitted_at = now(), review_note = null
  where id = me.id;
  perform public.notify_admins('account_submitted');
end;
$$;

-- Admin: approve or reject a pending account.
create function public.admin_review_account(target uuid, approve boolean, note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  update public.profiles
  set approval_status = case when approve then 'approved' else 'rejected' end::public.approval_status,
      review_note = note,
      reviewed_at = now()
  where id = target and approval_status = 'pending';
  if not found then raise exception 'That account is not waiting for review.'; end if;
  perform public.notify(target, case when approve then 'account_approved' else 'account_rejected' end);
end;
$$;

-- Admin: pair a restaurant with a creator (manual matching for Phase 1).
create function public.admin_create_pair(restaurant uuid, creator uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  pair_id uuid;
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  if not exists (select 1 from public.profiles where id = restaurant and role = 'restaurant' and approval_status = 'approved')
     or not exists (select 1 from public.profiles where id = creator and role = 'creator' and approval_status = 'approved') then
    raise exception 'Both accounts must be approved.';
  end if;

  insert into public.pairs (restaurant_id, creator_id, created_by)
  values (restaurant, creator, (select auth.uid()))
  on conflict (restaurant_id, creator_id) do nothing
  returning id into pair_id;

  if pair_id is null then raise exception 'They are already paired.'; end if;
  perform public.notify(restaurant, 'paired');
  perform public.notify(creator, 'paired');
  return pair_id;
end;
$$;

-- Restaurant: send a Tier 1 offer tied to one of its comp menus.
create function public.send_offer(
  pair uuid,
  menu uuid,
  window_start date,
  window_end date,
  deadline date,
  accepted_terms_version integer
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  p public.pairs;
  m public.comp_menus;
  budget integer;
  used integer;
  items jsonb;
  total integer;
  collab_id uuid;
begin
  select * into p from public.pairs where id = pair and restaurant_id = me;
  if p is null then raise exception 'Pair not found.'; end if;
  if not public.is_approved_user(me) or not public.is_approved_user(p.creator_id) then
    raise exception 'Both accounts must be approved.';
  end if;

  select * into m from public.comp_menus where id = menu and restaurant_id = me and archived_at is null;
  if m is null then raise exception 'Pick one of your comp menus.'; end if;

  select jsonb_agg(jsonb_build_object('name', i.name, 'retail_value_cents', i.retail_value_cents)
                   order by i.position, i.name),
         coalesce(sum(i.retail_value_cents), 0)
  into items, total
  from public.comp_menu_items i where i.menu_id = m.id;
  if items is null then raise exception 'That comp menu has no items.'; end if;

  if window_start < current_date then raise exception 'The visit window can''t start in the past.'; end if;
  if window_end < window_start then raise exception 'The visit window ends before it starts.'; end if;
  if deadline < window_end then raise exception 'The delivery deadline must be after the visit window.'; end if;

  if accepted_terms_version is distinct from (select max(version) from public.content_terms) then
    raise exception 'The content terms have changed. Review the latest version.';
  end if;

  if exists (
    select 1 from public.collabs
    where pair_id = p.id
      and status in ('offered', 'booked', 'visited', 'delivered', 'revision_requested')
  ) then
    raise exception 'You already have an open collab with this creator.';
  end if;

  -- Budget: collabs accepted this month plus offers still open (roadmap gap #7).
  select monthly_collab_budget into budget from public.restaurant_profiles where user_id = me;
  select count(*) into used from public.collabs
  where restaurant_id = me
    and (
      status = 'offered'
      or (accepted_at >= date_trunc('month', now()) and status <> 'cancelled')
    );
  if used >= budget then
    raise exception 'You''ve reached your monthly budget of % collabs.', budget;
  end if;

  insert into public.collabs (
    pair_id, restaurant_id, creator_id, tier, comp_menu_id, comp_menu_name, comp_notes, comp_items,
    comp_total_cents, visit_window_start, visit_window_end, delivery_deadline, terms_version
  ) values (
    p.id, me, p.creator_id, 1, m.id, m.name, m.notes, items,
    total, window_start, window_end, deadline, accepted_terms_version
  )
  returning id into collab_id;

  insert into public.collab_terms_acceptances (collab_id, user_id, terms_version)
  values (collab_id, me, accepted_terms_version);

  perform public.notify(p.creator_id, 'offer_received', collab_id);
  return collab_id;
end;
$$;

-- Creator: accept (agreeing to the terms and picking a date) or decline an offer.
create function public.respond_to_offer(
  collab uuid,
  accept boolean,
  chosen_visit_date date default null,
  accepted_terms_version integer default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.collabs;
begin
  select * into c from public.collabs
  where id = collab and creator_id = (select auth.uid()) for update;
  if c is null then raise exception 'Collab not found.'; end if;
  if c.status <> 'offered' then raise exception 'This offer is no longer open.'; end if;

  if not accept then
    update public.collabs set status = 'declined', ended_at = now() where id = c.id;
    perform public.notify(c.restaurant_id, 'offer_declined', c.id);
    return;
  end if;

  if current_date > c.visit_window_end then raise exception 'This offer has expired.'; end if;
  if accepted_terms_version is distinct from c.terms_version then
    raise exception 'You need to accept the content terms on this offer.';
  end if;
  if chosen_visit_date is null
     or chosen_visit_date < greatest(c.visit_window_start, current_date)
     or chosen_visit_date > c.visit_window_end then
    raise exception 'Pick a visit date inside the window.';
  end if;

  update public.collabs
  set status = 'booked', visit_date = chosen_visit_date, accepted_at = now()
  where id = c.id;
  insert into public.collab_terms_acceptances (collab_id, user_id, terms_version)
  values (c.id, c.creator_id, c.terms_version);
  perform public.notify(c.restaurant_id, 'offer_accepted', c.id);
end;
$$;

-- Restaurant withdraws an open offer, or either side cancels a booked visit.
create function public.cancel_collab(collab uuid, reason text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  c public.collabs;
begin
  select * into c from public.collabs
  where id = collab and me in (restaurant_id, creator_id) for update;
  if c is null then raise exception 'Collab not found.'; end if;
  if not (
    (c.status = 'offered' and me = c.restaurant_id)
    or c.status = 'booked'
  ) then
    raise exception 'This collab can''t be cancelled now.';
  end if;

  update public.collabs
  set status = 'cancelled', close_reason = reason, ended_at = now()
  where id = c.id;
  perform public.notify(
    case when me = c.restaurant_id then c.creator_id else c.restaurant_id end,
    'collab_cancelled', c.id
  );
end;
$$;

-- Restaurant: confirm the creator came (video now due), or report a no-show.
create function public.confirm_visit(collab uuid, showed_up boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.collabs;
begin
  select * into c from public.collabs
  where id = collab and restaurant_id = (select auth.uid()) for update;
  if c is null then raise exception 'Collab not found.'; end if;
  if c.status <> 'booked' then raise exception 'This collab isn''t waiting on a visit.'; end if;
  if current_date < c.visit_date then raise exception 'The visit date hasn''t arrived yet.'; end if;

  if showed_up then
    update public.collabs set status = 'visited', visited_at = now() where id = c.id;
    perform public.notify(c.creator_id, 'visit_confirmed', c.id);
  else
    update public.collabs set status = 'no_show', ended_at = now() where id = c.id;
    perform public.notify(c.creator_id, 'marked_no_show', c.id);
    perform public.notify_admins('marked_no_show', c.id);
  end if;
end;
$$;

-- Creator: record a finished upload. The file must already be in storage.
create function public.submit_video(
  collab uuid,
  path text,
  original_file_name text default null,
  file_size_bytes bigint default null,
  file_mime_type text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.collabs;
begin
  select * into c from public.collabs
  where id = collab and creator_id = (select auth.uid()) for update;
  if c is null then raise exception 'Collab not found.'; end if;
  if c.status not in ('visited', 'revision_requested') then
    raise exception 'This collab isn''t waiting on a video.';
  end if;
  if split_part(path, '/', 1) <> c.id::text
     or not exists (select 1 from storage.objects where bucket_id = 'collab-videos' and name = path) then
    raise exception 'Upload not found. Try uploading again.';
  end if;

  insert into public.videos (collab_id, version, storage_path, file_name, size_bytes, mime_type)
  values (
    c.id,
    (select coalesce(max(version), 0) + 1 from public.videos where collab_id = c.id),
    path, original_file_name, file_size_bytes, file_mime_type
  );
  update public.collabs set status = 'delivered', delivered_at = now() where id = c.id;
  perform public.notify(c.restaurant_id, 'video_delivered', c.id);
end;
$$;

-- Restaurant: approve, ask for the one revision, or (after the revision) decline and close.
create function public.review_video(collab uuid, decision text, note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.collabs;
begin
  select * into c from public.collabs
  where id = collab and restaurant_id = (select auth.uid()) for update;
  if c is null then raise exception 'Collab not found.'; end if;
  if c.status <> 'delivered' then raise exception 'There is no video waiting for review.'; end if;

  if decision = 'approve' then
    update public.collabs set status = 'approved', approved_at = now(), ended_at = now()
    where id = c.id;
    perform public.notify(c.creator_id, 'video_approved', c.id);
  elsif decision = 'revise' then
    if c.revision_count >= 1 then raise exception 'The one revision has already been used.'; end if;
    if coalesce(trim(note), '') = '' then raise exception 'Add a note saying what to change.'; end if;
    update public.collabs
    set status = 'revision_requested', revision_count = revision_count + 1, revision_note = note
    where id = c.id;
    perform public.notify(c.creator_id, 'revision_requested', c.id);
  elsif decision = 'close' then
    if c.revision_count < 1 then raise exception 'Request a revision before closing.'; end if;
    update public.collabs set status = 'closed', close_reason = note, ended_at = now()
    where id = c.id;
    perform public.notify(c.creator_id, 'collab_closed', c.id);
    perform public.notify_admins('collab_closed', c.id);
  else
    raise exception 'Unknown decision.';
  end if;
end;
$$;

-- Restaurant: push the delivery deadline back, once.
create function public.extend_deadline(collab uuid, new_deadline date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.collabs;
begin
  select * into c from public.collabs
  where id = collab and restaurant_id = (select auth.uid()) for update;
  if c is null then raise exception 'Collab not found.'; end if;
  if c.status not in ('visited', 'revision_requested') then
    raise exception 'This collab isn''t waiting on a video.';
  end if;
  if c.deadline_extended then raise exception 'The deadline has already been extended once.'; end if;
  if new_deadline <= c.delivery_deadline then raise exception 'Pick a later date.'; end if;

  update public.collabs set delivery_deadline = new_deadline, deadline_extended = true
  where id = c.id;
  perform public.notify(c.creator_id, 'deadline_extended', c.id);
end;
$$;

-- Restaurant: close a collab whose video is past due.
create function public.close_overdue(collab uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.collabs;
begin
  select * into c from public.collabs
  where id = collab and restaurant_id = (select auth.uid()) for update;
  if c is null then raise exception 'Collab not found.'; end if;
  if c.status not in ('visited', 'revision_requested') or current_date <= c.delivery_deadline then
    raise exception 'This collab isn''t overdue.';
  end if;

  update public.collabs set status = 'expired', close_reason = 'Video not delivered', ended_at = now()
  where id = c.id;
  perform public.notify(c.creator_id, 'collab_expired', c.id);
  perform public.notify_admins('collab_expired', c.id);
end;
$$;

-- Creator: optionally record where they posted it on their own channel.
create function public.set_creator_post_url(collab uuid, url text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.collabs set creator_post_url = nullif(trim(url), '')
  where id = collab and creator_id = (select auth.uid()) and status = 'approved';
  if not found then raise exception 'Collab not found.'; end if;
end;
$$;

-- Functions are callable only by signed-in users; each one checks the caller itself.
revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
-- Internal helpers: callable from policies and other functions, not from the app.
revoke execute on function public.notify(uuid, text, uuid), public.notify_admins(text, uuid),
  public.handle_new_user()
  from authenticated;
