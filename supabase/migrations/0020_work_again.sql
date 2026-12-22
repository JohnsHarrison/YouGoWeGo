-- "Would you work with them again?" After a collab ends for any reason, each side can
-- answer about the other. A "no" puts the two on each other's ignored list:
--
-- * they aren't suggested to each other (my_ignored_users, used by the restaurant's
--   "Creators for you" list),
-- * the restaurant can't send that creator offers, and
-- * admins can't pair them by hand; the error's hint carries the collab that caused it.
--
-- Answers can be changed. If someone has answered after more than one collab with the same
-- person, their latest answer counts.

create table public.work_again (
  collab_id uuid not null references public.collabs (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  other_id uuid not null references public.profiles (id) on delete cascade,
  again boolean not null,
  answered_at timestamptz not null default now(),
  primary key (collab_id, user_id)
);

create index work_again_user_other_idx on public.work_again (user_id, other_id);
create index work_again_other_user_idx on public.work_again (other_id, user_id);

alter table public.work_again enable row level security;

-- People see only their own answers; admins see all. Written through set_work_again.
create policy "Read own work-again answers" on public.work_again
  for select to authenticated
  using (user_id = (select auth.uid()) or public.is_admin());

grant select on public.work_again to authenticated;

-- The collab behind a "no" between a and b (either direction), or null if neither side's
-- latest answer about the other is "no".
create function public.declined_work_again(a uuid, b uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select latest.collab_id
  from (
    select distinct on (w.user_id) w.user_id, w.collab_id, w.again
    from public.work_again w
    where (w.user_id = a and w.other_id = b) or (w.user_id = b and w.other_id = a)
    order by w.user_id, w.answered_at desc
  ) latest
  where not latest.again
  limit 1;
$$;

revoke execute on function public.declined_work_again(uuid, uuid) from public, anon, authenticated;

create function public.set_work_again(collab uuid, answer boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  c public.collabs;
begin
  select * into c from public.collabs where id = collab;
  if c is null or me not in (c.restaurant_id, c.creator_id) then
    raise exception 'Collab not found.';
  end if;
  if c.status not in ('declined', 'cancelled', 'no_show', 'approved', 'closed', 'expired') then
    raise exception 'You can answer once the collab is finished.';
  end if;
  if answer is null then raise exception 'Choose yes or no.'; end if;

  insert into public.work_again (collab_id, user_id, other_id, again)
  values (
    c.id, me,
    case when me = c.restaurant_id then c.creator_id else c.restaurant_id end,
    answer
  )
  on conflict (collab_id, user_id)
  do update set again = excluded.again, answered_at = now();
end;
$$;

revoke execute on function public.set_work_again(uuid, boolean) from public, anon;
grant execute on function public.set_work_again(uuid, boolean) to authenticated;

-- Everyone the caller won't be suggested with: they said no, or the other person did.
create function public.my_ignored_users()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select o.other
  from (
    select w.other_id as other from public.work_again w where w.user_id = (select auth.uid())
    union
    select w.user_id from public.work_again w where w.other_id = (select auth.uid())
  ) o
  where public.declined_work_again((select auth.uid()), o.other) is not null;
$$;

revoke execute on function public.my_ignored_users() from public, anon;
grant execute on function public.my_ignored_users() to authenticated;

-- Same as 0001, plus: refuse to pair two people when either doesn't want to work with the
-- other. The hint is the collab where that was said, so the admin can open it.
create or replace function public.admin_create_pair(restaurant uuid, creator uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  pair_id uuid;
  blocked_by uuid;
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  if not exists (select 1 from public.profiles where id = restaurant and role = 'restaurant' and approval_status = 'approved')
     or not exists (select 1 from public.profiles where id = creator and role = 'creator' and approval_status = 'approved') then
    raise exception 'Both accounts must be approved.';
  end if;

  blocked_by := public.declined_work_again(restaurant, creator);
  if blocked_by is not null then
    raise exception 'One of these users does not wish to work with the other.'
      using hint = blocked_by::text;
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

-- Same as 0019, plus: no offers to a creator either side said no to.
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
