-- Offer Builder, phase 3: comp lists (the app's new name for comp menus) are built from the
-- restaurant's menu (0031), with a quantity per dish. Each offer's cost to make is recorded
-- when it's sent and counts against a monthly budget in dollars.
--
-- Privacy (decided with the restaurant side): menu prices may be public; costs, budgets,
-- use-by dates and on-camera tags never reach creators. So:
-- * Costs stay on menu_items. They're never copied onto comp_menu_items or collabs, which
--   creators can read (collabs.comp_items is their copy of an offer).
-- * The budget and each offer's cost live in their own tables that only the restaurant reads.
--   (restaurant_profiles is readable by creators, so the budget can't go there.)

-- ---------------------------------------------------------------------------
-- Monthly budget in dollars
-- ---------------------------------------------------------------------------

create table public.restaurant_budgets (
  restaurant_id uuid primary key references public.restaurant_profiles (user_id) on delete cascade,
  monthly_budget_cents integer not null check (monthly_budget_cents between 0 and 100000000),
  updated_at timestamptz not null default now()
);

alter table public.restaurant_budgets enable row level security;

create policy "Manage own budget" on public.restaurant_budgets
  for all to authenticated
  using (restaurant_id = (select auth.uid()))
  with check (restaurant_id = (select auth.uid()));

grant select, insert, update, delete on public.restaurant_budgets to authenticated;

-- restaurant_profiles.monthly_collab_budget (a count of collabs) is no longer used. It's left
-- in place so nothing reading old rows breaks.
comment on column public.restaurant_profiles.monthly_collab_budget is
  'Retired by 0035: the budget is now restaurant_budgets.monthly_budget_cents.';

-- ---------------------------------------------------------------------------
-- Comp list items point at menu dishes, with a quantity
-- ---------------------------------------------------------------------------

alter table public.comp_menu_items
  add column menu_item_id uuid references public.menu_items (id) on delete set null,
  add column quantity integer not null default 1 check (quantity between 1 and 50);

create index comp_menu_items_menu_item_id_idx on public.comp_menu_items (menu_item_id);

-- A comp list may only use its own restaurant's dishes (otherwise a restaurant could link
-- another's dish and read its cost through the budget tally).
create function public.comp_menu_items_check_dish()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.menu_item_id is not null and not exists (
    select 1
    from public.menu_items d
    join public.comp_menus m on m.restaurant_id = d.restaurant_id
    where d.id = new.menu_item_id and m.id = new.menu_id
  ) then
    raise exception 'That dish isn''t on your menu.';
  end if;
  return new;
end;
$$;

revoke execute on function public.comp_menu_items_check_dish() from public, anon, authenticated;

create trigger comp_menu_items_check_dish
  before insert or update of menu_item_id, menu_id on public.comp_menu_items
  for each row execute function public.comp_menu_items_check_dish();

-- Link existing comp list items to dishes: 0031 gave seeded dishes the item's item_key as id.
update public.comp_menu_items i
set menu_item_id = d.id
from public.comp_menus m, public.menu_items d
where m.id = i.menu_id and d.id = i.item_key and d.restaurant_id = m.restaurant_id;

-- Items added to comp menus after 0031 have no dish yet: add one per name, from the newest
-- menu that isn't archived (same rule as 0031).
insert into public.menu_items (
  restaurant_id, name, price_cents, ingredients, allergens, allergy_notes, photo_path
)
select distinct on (m.restaurant_id, lower(btrim(i.name)))
  m.restaurant_id, btrim(i.name), i.retail_value_cents, i.ingredients, i.allergens,
  i.allergy_notes, i.photo_path
from public.comp_menu_items i
join public.comp_menus m on m.id = i.menu_id
where i.menu_item_id is null
  and btrim(i.name) <> ''
  and not exists (
    select 1 from public.menu_items d
    where d.restaurant_id = m.restaurant_id and lower(btrim(d.name)) = lower(btrim(i.name))
  )
order by m.restaurant_id, lower(btrim(i.name)), (m.archived_at is null) desc, m.created_at desc;

-- Then link the rest by name.
update public.comp_menu_items i
set menu_item_id = d.id
from public.comp_menus m, public.menu_items d
where i.menu_item_id is null
  and m.id = i.menu_id
  and d.restaurant_id = m.restaurant_id
  and lower(btrim(d.name)) = lower(btrim(i.name));

-- Editing a dish updates it on the restaurant's comp lists that aren't archived. Offers
-- already sent keep their own copy (collabs.comp_items) and don't change. Runs as the
-- restaurant, so its own access rules apply.
create function public.menu_items_sync_comp_items()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  update public.comp_menu_items i
  set name = new.name,
      retail_value_cents = new.price_cents,
      ingredients = new.ingredients,
      allergens = new.allergens,
      allergy_notes = new.allergy_notes,
      photo_path = new.photo_path
  from public.comp_menus m
  where i.menu_item_id = new.id
    and m.id = i.menu_id
    and m.restaurant_id = new.restaurant_id
    and m.archived_at is null;
  return null;
end;
$$;

create trigger menu_items_sync_comp_items
  after update of name, price_cents, ingredients, allergens, allergy_notes, photo_path
  on public.menu_items
  for each row execute function public.menu_items_sync_comp_items();

-- The creator's copy of an offer now includes each item's quantity (still no cost).
create or replace function public.snapshot_comp_items()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  items jsonb;
begin
  if new.comp_menu_id is null then return new; end if;
  select jsonb_agg(
           jsonb_build_object(
             'name', i.name,
             'retail_value_cents', i.retail_value_cents,
             'quantity', i.quantity,
             'ingredients', i.ingredients,
             'allergens', to_jsonb(i.allergens),
             'allergy_notes', i.allergy_notes,
             'photo_path', i.photo_path
           )
           order by i.position, i.name
         )
  into items
  from public.comp_menu_items i
  where i.menu_id = new.comp_menu_id;
  if items is not null then new.comp_items := items; end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- What each offer costs, and the monthly tally
-- ---------------------------------------------------------------------------

-- Recorded when the offer is sent, so later dish edits don't change past months.
create table public.collab_costs (
  collab_id uuid primary key references public.collabs (id) on delete cascade,
  restaurant_id uuid not null references public.restaurant_profiles (user_id) on delete cascade,
  cost_cents integer not null check (cost_cents >= 0),
  -- Dishes with no cost entered count as $0; this says how many there were.
  items_missing_cost integer not null default 0,
  created_at timestamptz not null default now()
);

create index collab_costs_restaurant_id_idx on public.collab_costs (restaurant_id);

alter table public.collab_costs enable row level security;

create policy "Restaurant reads own collab costs" on public.collab_costs
  for select to authenticated
  using (restaurant_id = (select auth.uid()));

grant select on public.collab_costs to authenticated;

-- A comp list's cost to make: each dish's cost times its quantity. Dishes with no cost (or
-- no longer on the menu) count as $0 and are counted in `missing`.
create function public.comp_list_cost(menu uuid, owner uuid, out cost_cents integer, out missing integer)
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(d.cost_cents * i.quantity), 0)::integer,
         (count(*) filter (where d.cost_cents is null))::integer
  from public.comp_menu_items i
  left join public.menu_items d on d.id = i.menu_item_id and d.restaurant_id = owner
  where i.menu_id = menu;
$$;

revoke execute on function public.comp_list_cost(uuid, uuid) from public, anon, authenticated;

-- Spent this month: the cost of offers still open plus collabs accepted this month (not
-- cancelled). Same rule the collab-count budget used. "This month" is in US time (0013).
create function public.budget_used_cents(owner uuid)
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
      or (c.accepted_at >= date_trunc('month', now()) and c.status <> 'cancelled')
    );
$$;

revoke execute on function public.budget_used_cents(uuid) from public, anon, authenticated;

-- For the app: the signed-in restaurant's budget (null if not set) and what it has used.
create function public.my_budget()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'budget_cents',
    (select b.monthly_budget_cents from public.restaurant_budgets b
     where b.restaurant_id = (select auth.uid())),
    'used_cents', public.budget_used_cents((select auth.uid()))
  )
  where exists (
    select 1 from public.profiles where id = (select auth.uid()) and role = 'restaurant'
  );
$$;

revoke execute on function public.my_budget() from public, anon;
grant execute on function public.my_budget() to authenticated;

-- Offers recorded before this have no cost (their dishes had no costs then): $0.
insert into public.collab_costs (collab_id, restaurant_id, cost_cents, items_missing_cost)
select c.id, c.restaurant_id, 0, jsonb_array_length(c.comp_items)
from public.collabs c
on conflict (collab_id) do nothing;

-- ---------------------------------------------------------------------------
-- Sending an offer
-- ---------------------------------------------------------------------------

-- The original send_offer (0001) isn't used by the app and would skip the budget.
drop function if exists public.send_offer(uuid, uuid, date, date, date, integer);

-- Replaced with a version that takes over_budget_ok, so drop the old signature first (an
-- overload with a default would make calls ambiguous).
drop function public.send_offer_to_creator(uuid, uuid, date, date, date, integer, text);

-- Same as 0024, except the budget: the collab count is replaced by dollars. Going over the
-- monthly budget is allowed once the restaurant confirms (over_budget_ok); without that it
-- fails with hint 'over_budget' so the app can ask. Quantities count toward the retail total.
create function public.send_offer_to_creator(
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
  if budget is not null and not over_budget_ok then
    used := public.budget_used_cents(me);
    if used + offer_cost > budget then
      raise exception 'This offer costs % to make, which puts you % over your monthly budget of %.',
        '$' || to_char(offer_cost / 100.0, 'FM999,999,990.00'),
        '$' || to_char((used + offer_cost - budget) / 100.0, 'FM999,999,990.00'),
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

  insert into public.collab_costs (collab_id, restaurant_id, cost_cents, items_missing_cost)
  values (collab_id, me, offer_cost, missing);

  insert into public.collab_terms_acceptances (collab_id, user_id, terms_version)
  values (collab_id, me, accepted_terms_version);

  perform public.notify(creator, 'offer_received', collab_id);
  return collab_id;
end;
$$;

revoke execute on function public.send_offer_to_creator(uuid, uuid, date, date, date, integer, text, boolean)
  from public, anon;
grant execute on function public.send_offer_to_creator(uuid, uuid, date, date, date, integer, text, boolean)
  to authenticated;
