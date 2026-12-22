-- Restaurants' hours of operation, picked like creators' weekly availability (0011):
-- {"<0-6, Sunday first>": {"all_day": true} | {"start": "HH:MM", "end": "HH:MM"}}.
-- Days that aren't listed are closed. Required before a restaurant can submit for review.
--
-- Creators can't pick a closed day for their visit (accepting an offer or rescheduling).
-- Restaurants that haven't set hours yet don't block any day.

alter table public.restaurant_profiles
  add column hours jsonb not null default '{}'::jsonb
    check (jsonb_typeof(hours) = 'object');

-- True if the restaurant is open on that date's day of the week (or hasn't set hours).
create function public.restaurant_open_on(restaurant uuid, day date)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select rp.hours = '{}'::jsonb or rp.hours ? extract(dow from day)::int::text
     from public.restaurant_profiles rp where rp.user_id = restaurant),
    true
  );
$$;

revoke execute on function public.restaurant_open_on(uuid, date) from public, anon;
grant execute on function public.restaurant_open_on(uuid, date) to authenticated;

-- Same as 0012, plus: restaurants need their hours.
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
    if cp.weekly_availability = '{}'::jsonb and coalesce(trim(cp.availability), '') = '' then
      missing := missing || 'the days you''re free';
    end if;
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

-- Same as 0017, plus: the visit day must be one the restaurant is open.
create or replace function public.respond_to_offer(
  collab uuid,
  accept boolean,
  chosen_visit_date date default null,
  accepted_terms_version integer default null
)
returns void
language plpgsql
security definer
set search_path = ''
set timezone = 'Pacific/Honolulu'
as $$
declare
  c public.collabs;
  new_pair uuid;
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
  if not public.restaurant_open_on(c.restaurant_id, chosen_visit_date) then
    raise exception 'The restaurant is closed that day. Pick another day.';
  end if;

  new_pair := c.pair_id;
  if new_pair is null then
    insert into public.pairs (restaurant_id, creator_id)
    values (c.restaurant_id, c.creator_id)
    on conflict (restaurant_id, creator_id) do nothing
    returning id into new_pair;
    if new_pair is null then
      select id into new_pair from public.pairs
      where restaurant_id = c.restaurant_id and creator_id = c.creator_id;
    end if;
  end if;

  update public.collabs
  set status = 'booked', visit_date = chosen_visit_date, accepted_at = now(), pair_id = new_pair
  where id = c.id;
  insert into public.collab_terms_acceptances (collab_id, user_id, terms_version)
  values (c.id, c.creator_id, c.terms_version);
  perform public.notify(c.restaurant_id, 'offer_accepted', c.id);
end;
$$;

-- Same as 0014, plus: the new day must be one the restaurant is open.
create or replace function public.reschedule_visit(collab uuid, new_visit_date date)
returns void
language plpgsql
security definer
set search_path = ''
set timezone = 'Pacific/Honolulu'
as $$
declare
  c public.collabs;
begin
  select * into c from public.collabs
  where id = collab and creator_id = (select auth.uid()) for update;
  if c is null then raise exception 'Collab not found.'; end if;
  if c.status <> 'booked' then raise exception 'Only a booked visit can be rescheduled.'; end if;
  if current_date > c.visit_window_end then
    raise exception 'The visit window has ended, so the visit can''t be moved.';
  end if;
  if new_visit_date is null
     or new_visit_date < greatest(c.visit_window_start, current_date)
     or new_visit_date > c.visit_window_end then
    raise exception 'Pick a visit date inside the window.';
  end if;
  if not public.restaurant_open_on(c.restaurant_id, new_visit_date) then
    raise exception 'The restaurant is closed that day. Pick another day.';
  end if;
  if new_visit_date = c.visit_date then
    raise exception 'That''s already your visit day.';
  end if;

  update public.collabs set visit_date = new_visit_date where id = c.id;
  perform public.notify(c.restaurant_id, 'visit_rescheduled', c.id);
end;
$$;
