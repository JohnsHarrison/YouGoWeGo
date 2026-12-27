-- Budget rules chosen for the monthly budget (0035), case by case:
--  1. An open offer counts every month until it's answered.            (unchanged)
--  2. An offer accepted in a later month counts in the month accepted. (unchanged)
--  3. Declined or withdrawn offers stop counting.                      (unchanged)
--  4. A no-show stops counting: no food was served.                    (changed here)
--  5. A collab that expired or closed after the visit keeps counting.  (unchanged)
--  6. The budget is re-checked at send time; the app asks again.       (unchanged)
--  7. Two sends at the same moment may both go through.                (unchanged, accepted)
--  8. The month starts in Hawaii time, like the app's other dates.     (unchanged)
--  9. No budget set: no warnings (the app nudges to set one).          (app only)
-- 10. Soft limit: the restaurant can send anyway, and admins see it.   (changed here)

-- Case 4: leave no-shows out, like cancelled collabs.
create or replace function public.budget_used_cents(owner uuid)
returns integer
language sql
stable
security definer
set search_path = ''
set timezone = 'Pacific/Honolulu'
as $$
  select coalesce(sum(cc.cost_cents), 0)::integer
  from public.collab_costs cc
  join public.collabs c on c.id = cc.collab_id
  where c.restaurant_id = owner
    and (
      c.status = 'offered'
      or (
        c.accepted_at >= date_trunc('month', now())
        and c.status not in ('cancelled', 'no_show')
      )
    );
$$;

-- Case 10: record how far over budget an offer was when the restaurant sent it anyway, and
-- the budget at the time, so admins can follow up. Null when it wasn't over (or no budget).
alter table public.collab_costs
  add column over_budget_cents integer check (over_budget_cents > 0),
  add column budget_cents integer check (budget_cents >= 0);

create index collab_costs_over_budget_idx on public.collab_costs (created_at)
  where over_budget_cents is not null;

-- Admins can read collab costs (the restaurant's own policy from 0035 stays). Creators still
-- can't.
create policy "Admins read collab costs" on public.collab_costs
  for select to authenticated
  using (public.is_admin());

-- Same as 0035, except it records the over-budget amount when the restaurant confirms.
create or replace function public.send_offer_to_creator(
  creator uuid,
  menu uuid,
  window_start date,
  window_end date,
  deadline date,
  accepted_terms_version integer,
  collab_terms text default null,
  over_budget_ok boolean default false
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
  over_cents integer;
  offer_cost integer;
  missing integer;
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
  if not coalesce((select cp.accepting_offers from public.creator_profiles cp where cp.user_id = creator), true) then
    raise exception 'This creator isn''t accepting offers right now.';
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
  if m is null then raise exception 'Pick one of your comp lists.'; end if;

  select jsonb_agg(jsonb_build_object('name', i.name, 'retail_value_cents', i.retail_value_cents,
                                      'quantity', i.quantity)
                   order by i.position, i.name),
         coalesce(sum(i.retail_value_cents * i.quantity), 0)
  into items, total
  from public.comp_menu_items i where i.menu_id = m.id;
  if items is null then raise exception 'That comp list has no items.'; end if;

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

  -- Budget: this offer's cost plus what's used this month, against the monthly budget.
  select c.cost_cents, c.missing into offer_cost, missing from public.comp_list_cost(m.id, me) c;
  select b.monthly_budget_cents into budget from public.restaurant_budgets b where b.restaurant_id = me;
  if budget is not null then
    used := public.budget_used_cents(me);
    over_cents := used + offer_cost - budget;
    if over_cents > 0 and not over_budget_ok then
      raise exception 'This offer costs % to make, which puts you % over your monthly budget of %.',
        '$' || to_char(offer_cost / 100.0, 'FM999,999,990.00'),
        '$' || to_char(over_cents / 100.0, 'FM999,999,990.00'),
        '$' || to_char(budget / 100.0, 'FM999,999,990.00')
        using hint = 'over_budget';
    end if;
  end if;

  -- comp_items is rebuilt with full item details by the snapshot trigger (0010, 0035).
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

  insert into public.collab_costs (
    collab_id, restaurant_id, cost_cents, items_missing_cost, over_budget_cents, budget_cents
  ) values (
    collab_id, me, offer_cost, missing,
    case when over_cents > 0 then over_cents end,
    case when over_cents > 0 then budget end
  );

  insert into public.collab_terms_acceptances (collab_id, user_id, terms_version)
  values (collab_id, me, accepted_terms_version);

  perform public.notify(creator, 'offer_received', collab_id);
  return collab_id;
end;
$$;
