-- The restaurant's menu: everything it sells, one row per dish (Offer Builder, phase 1).
--
-- Comp menus stay as they are for now (offers still use them). This is the restaurant-wide
-- list that offers will be built from later, and where private fields (cost to make,
-- use-by dates, on-camera tags) will go. It's private to the restaurant, like comp menus.
--
-- Photos use the same public `menu-photos` bucket and folder rules as comp menu items (0010).

create table public.menu_items (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurant_profiles (user_id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 200),
  price_cents integer not null check (price_cents >= 0),
  ingredients text check (char_length(ingredients) <= 1000),
  allergens text[] not null default '{}',
  allergy_notes text check (char_length(allergy_notes) <= 500),
  photo_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index menu_items_restaurant_id_idx on public.menu_items (restaurant_id);

alter table public.menu_items enable row level security;

create policy "Manage own menu items" on public.menu_items
  for all to authenticated
  using (restaurant_id = (select auth.uid()))
  with check (restaurant_id = (select auth.uid()));

grant select, insert, update, delete on public.menu_items to authenticated;

create function public.menu_items_touch()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger menu_items_touch
  before update on public.menu_items
  for each row execute function public.menu_items_touch();

-- Start each restaurant's menu from the items on its comp menus: one dish per name (case
-- and spacing ignored), taking the copy from the newest menu that isn't archived. The dish
-- keeps the comp item's item_key as its id, so the two can be linked later.
insert into public.menu_items (
  id, restaurant_id, name, price_cents, ingredients, allergens, allergy_notes, photo_path
)
select distinct on (m.restaurant_id, lower(btrim(i.name)))
  i.item_key, m.restaurant_id, btrim(i.name), i.retail_value_cents, i.ingredients,
  i.allergens, i.allergy_notes, i.photo_path
from public.comp_menu_items i
join public.comp_menus m on m.id = i.menu_id
where btrim(i.name) <> ''
order by m.restaurant_id, lower(btrim(i.name)), (m.archived_at is null) desc, m.created_at desc
on conflict (id) do nothing;
