-- Comp cost calculator: what a collab really costs the restaurant.
--
-- * Each comp menu item gets the restaurant's cost to make it. comp_menu_items is only
--   readable by its restaurant, and the copy sent to the creator (collabs.comp_items, see
--   0010) leaves the cost out.
-- * restaurant_cost_settings holds the restaurant's own numbers: staff time per visit, the
--   tax it pays on comped food, and what it counts 1,000 followers as being worth. It's a
--   separate table because restaurant_profiles is readable by creators.
-- * collab_costs records each collab's real cost when the offer is sent, so the monthly
--   total doesn't change when a menu is edited later. Only the restaurant can read it.

alter table public.comp_menu_items
  add column cost_cents integer check (cost_cents >= 0);

create table public.restaurant_cost_settings (
  restaurant_id uuid primary key references public.restaurant_profiles (user_id) on delete cascade,
  staff_cost_cents integer not null default 0 check (staff_cost_cents >= 0),
  comp_tax_percent numeric(5, 2) not null default 0 check (comp_tax_percent between 0 and 100),
  -- A rough guide many brands use for a sponsored post: about $10 per 1,000 followers.
  value_per_1k_followers_cents integer not null default 1000
    check (value_per_1k_followers_cents >= 0),
  updated_at timestamptz not null default now()
);

alter table public.restaurant_cost_settings enable row level security;

create policy "Manage own cost settings" on public.restaurant_cost_settings
  for all to authenticated
  using (restaurant_id = (select auth.uid()))
  with check (restaurant_id = (select auth.uid()));

grant select, insert, update on public.restaurant_cost_settings to authenticated;

create table public.collab_costs (
  collab_id uuid primary key references public.collabs (id) on delete cascade,
  restaurant_id uuid not null references public.restaurant_profiles (user_id) on delete cascade,
  retail_cents integer not null,
  food_cost_cents integer not null,
  -- Items with no cost entered (menus saved before costs existed) count as 0 food cost.
  items_missing_cost integer not null default 0,
  tax_cents integer not null,
  staff_cost_cents integer not null,
  total_cents integer generated always as (food_cost_cents + tax_cents + staff_cost_cents) stored
);

create index collab_costs_restaurant_id_idx on public.collab_costs (restaurant_id);

alter table public.collab_costs enable row level security;

create policy "Restaurant reads own collab costs" on public.collab_costs
  for select to authenticated
  using (restaurant_id = (select auth.uid()));

grant select on public.collab_costs to authenticated;

-- Works out a collab's real cost from its menu and the restaurant's settings.
create function public.record_collab_cost(target uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.collabs;
  s public.restaurant_cost_settings;
  retail integer;
  food integer;
  missing integer;
begin
  select * into c from public.collabs where id = target;
  if c is null then return; end if;
  select * into s from public.restaurant_cost_settings where restaurant_id = c.restaurant_id;

  select coalesce(sum(i.retail_value_cents), 0),
         coalesce(sum(i.cost_cents), 0),
         count(*) filter (where i.cost_cents is null)
  into retail, food, missing
  from public.comp_menu_items i
  where i.menu_id = c.comp_menu_id;

  insert into public.collab_costs (
    collab_id, restaurant_id, retail_cents, food_cost_cents, items_missing_cost,
    tax_cents, staff_cost_cents
  ) values (
    c.id, c.restaurant_id, retail, food, missing,
    round(food * coalesce(s.comp_tax_percent, 0) / 100),
    coalesce(s.staff_cost_cents, 0)
  )
  on conflict (collab_id) do nothing;
end;
$$;

revoke execute on function public.record_collab_cost(uuid) from public, anon, authenticated;

create function public.collabs_record_cost()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.record_collab_cost(new.id);
  return null;
end;
$$;

revoke execute on function public.collabs_record_cost() from public, anon, authenticated;

create trigger collabs_record_cost
  after insert on public.collabs
  for each row execute function public.collabs_record_cost();

-- Collabs sent before this: use their menu as it is now (no costs yet, so food cost 0).
select public.record_collab_cost(id) from public.collabs;
