-- Restaurants can send offers to any approved creator, not only ones an admin paired them
-- with. The restaurant and creator become a pair when the creator accepts. Admins can
-- still pair them by hand (admin_create_pair).
--
-- * collabs.pair_id is empty until the offer is accepted (or set from the start if an
--   admin already paired them).
-- * send_offer_to_creator takes the creator instead of a pair. Unpaired creators must meet
--   the restaurant's minimum audience (total followers), as on the restaurant's list.
-- * respond_to_offer creates the pair on acceptance.

alter table public.collabs alter column pair_id drop not null;

create function public.send_offer_to_creator(
  creator uuid,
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
begin
  if not exists (select 1 from public.profiles where id = me and role = 'restaurant') then
    raise exception 'Only restaurants can send offers.';
  end if;
  if not public.is_approved_user(me) then raise exception 'Your account must be approved first.'; end if;
  if not exists (select 1 from public.profiles where id = creator and role = 'creator')
     or not public.is_approved_user(creator) then
    raise exception 'That creator isn''t available.';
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
    comp_total_cents, visit_window_start, visit_window_end, delivery_deadline, terms_version
  ) values (
    p.id, me, creator, coalesce(p.tier, 1), m.id, m.name, m.notes, items,
    total, window_start, window_end, deadline, accepted_terms_version
  )
  returning id into collab_id;

  insert into public.collab_terms_acceptances (collab_id, user_id, terms_version)
  values (collab_id, me, accepted_terms_version);

  perform public.notify(creator, 'offer_received', collab_id);
  return collab_id;
end;
$$;

revoke execute on function public.send_offer_to_creator(uuid, uuid, date, date, date, integer)
  from public, anon;
grant execute on function public.send_offer_to_creator(uuid, uuid, date, date, date, integer)
  to authenticated;

-- Same as before (0001, with 0013's time zone), plus: accepting pairs the two if they
-- weren't already.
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
