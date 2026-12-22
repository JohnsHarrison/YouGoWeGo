-- Creators can submit their profile without picking the days they're free. Until they do,
-- they can't get offers: restaurants don't see them as suggestions, and sending them an
-- offer is refused. The app warns the creator about this.

-- Same as 0022, minus the creator availability requirement.
create or replace function public.submit_for_review()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me public.profiles;
  cp public.creator_profiles;
  rp public.restaurant_profiles;
  missing text[] := '{}';
begin
  select * into me from public.profiles where id = (select auth.uid());
  if me.approval_status not in ('draft', 'rejected') then
    raise exception 'This profile has already been submitted.';
  end if;

  if me.role = 'creator' then
    select * into cp from public.creator_profiles where user_id = me.id;
    if not found then
      raise exception 'Save your profile first.';
    end if;
    if cardinality(cp.cuisines) = 0 then missing := missing || 'the food you love'; end if;
    if coalesce(trim(cp.city), '') = '' then missing := missing || 'your city'; end if;
    if cardinality(missing) > 0 then
      raise exception 'Add % first.', array_to_string(missing, ', ');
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
    if rp.hours = '{}'::jsonb then
      raise exception 'Add your hours of operation first.';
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

-- Same as 0020, plus: no offers to creators who haven't set their availability.
create or replace function public.send_offer_to_creator(
  creator uuid,
  menu uuid,
  window_start date,
  window_end date,
  deadline date,
  accepted_terms_version integer,
  collab_terms text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
-- "Today" in the latest US time zone (see 0013).
set timezone = 'Pacific/Honolulu'
as $$
declare
  me uuid := (select auth.uid());
  p public.pairs;
  m public.comp_menus;
  min_followers integer;
  followers bigint;
  budget integer;
  used integer;
  items jsonb;
  total integer;
  collab_id uuid;
  requirements text := nullif(btrim(send_offer_to_creator.collab_terms), '');
begin
  if not exists (select 1 from public.profiles where id = me and role = 'restaurant') then
    raise exception 'Only restaurants can send offers.';
  end if;
  if not public.is_approved_user(me) then raise exception 'Your account must be approved first.'; end if;
  if not exists (select 1 from public.profiles where id = creator and role = 'creator')
     or not public.is_approved_user(creator) then
    raise exception 'That creator isn''t available.';
  end if;
  if public.declined_work_again(me, creator) is not null then
    raise exception 'You can''t send an offer to this creator.';
  end if;
  if coalesce((select cp.weekly_availability from public.creator_profiles cp where cp.user_id = creator), '{}'::jsonb) = '{}'::jsonb then
    raise exception 'This creator hasn''t set their availability yet, so they can''t get offers.';
  end if;

  select * into p from public.pairs where restaurant_id = me and creator_id = creator;

  -- Without an admin pairing, the creator has to meet the restaurant's minimum audience.
  if p is null then
    select min_audience into min_followers from public.restaurant_profiles where user_id = me;
    if coalesce(min_followers, 0) > 0 then
      select coalesce(sum(follower_count), 0) into followers
      from public.creator_platforms where creator_id = creator;
      if followers < min_followers then
        raise exception 'This creator has fewer followers than your minimum audience.';
      end if;
    end if;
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

  if length(requirements) > 2000 then
    raise exception 'Keep your collab terms under 2,000 characters.';
  end if;

  if accepted_terms_version is distinct from (select max(version) from public.content_terms) then
    raise exception 'The content terms have changed. Review the latest version.';
  end if;

  if exists (
    select 1 from public.collabs
    where restaurant_id = me and creator_id = creator
      and status in ('offered', 'booked', 'visited', 'delivered', 'revision_requested')
  ) then
    raise exception 'You already have an open collab with this creator.';
  end if;

  -- Budget: collabs accepted this month plus offers still open.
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

  -- comp_items is rebuilt with full item details by the snapshot trigger (0010).
  insert into public.collabs (
    pair_id, restaurant_id, creator_id, tier, comp_menu_id, comp_menu_name, comp_notes, comp_items,
    comp_total_cents, visit_window_start, visit_window_end, delivery_deadline, terms_version,
    collab_terms
  ) values (
    p.id, me, creator, coalesce(p.tier, 1), m.id, m.name, m.notes, items,
    total, window_start, window_end, deadline, accepted_terms_version,
    requirements
  )
  returning id into collab_id;

  insert into public.collab_terms_acceptances (collab_id, user_id, terms_version)
  values (collab_id, me, accepted_terms_version);

  perform public.notify(creator, 'offer_received', collab_id);
  return collab_id;
end;
$$;
