-- Dish variants: a dish can come in versions (sizes, ounces, portions...), each with its own
-- menu price and cost to make. A dish with variants keeps its shared details (description,
-- allergens, badges, photo, tags, use-by, on-camera) on menu_items; the app stores the
-- lowest variant price in menu_items.price_cents (for sorting) and leaves its cost empty.
--
-- Comp list lines must name a variant when their dish has variants. Like costs (0035),
-- variants are private to the restaurant; only the chosen variant's label and price are
-- copied onto comp lists and offers, which creators can read. Its cost never is.

create table public.menu_item_variants (
  id uuid primary key default gen_random_uuid(),
  menu_item_id uuid not null
    constraint menu_item_variants_menu_item_id_fkey
    references public.menu_items (id) on delete cascade,
  label text not null check (char_length(btrim(label)) between 1 and 40),
  price_cents integer not null check (price_cents >= 0),
  cost_cents integer check (cost_cents >= 0),
  position integer not null default 0,
  created_at timestamptz not null default now()
);

create index menu_item_variants_menu_item_id_idx on public.menu_item_variants (menu_item_id);
create unique index menu_item_variants_label_idx
  on public.menu_item_variants (menu_item_id, lower(btrim(label)));

alter table public.menu_item_variants enable row level security;

create policy "Manage own dish variants" on public.menu_item_variants
  for all to authenticated
  using (exists (
    select 1 from public.menu_items d
    where d.id = menu_item_id and d.restaurant_id = (select auth.uid())
  ))
  with check (exists (
    select 1 from public.menu_items d
    where d.id = menu_item_id and d.restaurant_id = (select auth.uid())
  ));

grant select, insert, update, delete on public.menu_item_variants to authenticated;

-- ---------------------------------------------------------------------------
-- Comp list lines name a variant
-- ---------------------------------------------------------------------------

alter table public.comp_menu_items
  add column variant_id uuid
    constraint comp_menu_items_variant_id_fkey
    references public.menu_item_variants (id) on delete set null,
  -- Copied from the variant, like name and price, so creators can read it.
  add column variant_label text check (char_length(variant_label) <= 40);

create index comp_menu_items_variant_id_idx on public.comp_menu_items (variant_id);

-- Same as 0035, plus: the variant must belong to the line's dish, and a new line for a dish
-- that has variants must name one. (Only on insert: deleting a variant clears variant_id on
-- lines that used it, and those lines are caught when an offer is sent, below.)
create or replace function public.comp_menu_items_check_dish()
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
  if new.variant_id is not null and not exists (
    select 1 from public.menu_item_variants v
    where v.id = new.variant_id and v.menu_item_id = new.menu_item_id
  ) then
    raise exception 'That variant isn''t part of this dish.';
  end if;
  if tg_op = 'INSERT' and new.variant_id is null and new.menu_item_id is not null and exists (
    select 1 from public.menu_item_variants v where v.menu_item_id = new.menu_item_id
  ) then
    raise exception 'Pick a variant of "%".', new.name;
  end if;
  return new;
end;
$$;

drop trigger comp_menu_items_check_dish on public.comp_menu_items;
create trigger comp_menu_items_check_dish
  before insert or update of menu_item_id, menu_id, variant_id on public.comp_menu_items
  for each row execute function public.comp_menu_items_check_dish();

-- Editing a dish updates its lines on comp lists that aren't archived (0035, 0038). A line
-- with a variant keeps the variant's price.
create or replace function public.menu_items_sync_comp_items()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  update public.comp_menu_items i
  set name = new.name,
      retail_value_cents = case when i.variant_id is null then new.price_cents
                                else i.retail_value_cents end,
      ingredients = new.ingredients,
      allergens = new.allergens,
      allergy_notes = new.allergy_notes,
      badges = new.badges,
      photo_path = new.photo_path
  from public.comp_menus m
  where i.menu_item_id = new.id
    and m.id = i.menu_id
    and m.restaurant_id = new.restaurant_id
    and m.archived_at is null;
  return null;
end;
$$;

-- Editing a variant's label or price updates the lines that use it, the same way. Runs as
-- the restaurant, so its own access rules apply.
create function public.menu_item_variants_sync_comp_items()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  update public.comp_menu_items i
  set variant_label = new.label,
      retail_value_cents = new.price_cents
  from public.comp_menus m
  where i.variant_id = new.id
    and m.id = i.menu_id
    and m.archived_at is null;
  return null;
end;
$$;

create trigger menu_item_variants_sync_comp_items
  after update of label, price_cents on public.menu_item_variants
  for each row execute function public.menu_item_variants_sync_comp_items();

-- ---------------------------------------------------------------------------
-- Costs, offers and the Showcase
-- ---------------------------------------------------------------------------

-- Same as 0035, except a line with a variant uses the variant's cost.
create or replace function public.comp_list_cost(
  menu uuid, owner uuid, out cost_cents integer, out missing integer
)
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(line.cost * i.quantity), 0)::integer,
         (count(*) filter (where line.cost is null))::integer
  from public.comp_menu_items i
  left join public.menu_items d on d.id = i.menu_item_id and d.restaurant_id = owner
  left join public.menu_item_variants v on v.id = i.variant_id and v.menu_item_id = d.id
  cross join lateral (
    select case when v.id is not null then v.cost_cents else d.cost_cents end as cost
  ) line
  where i.menu_id = menu;
$$;

-- An offer can't go out while a line's dish has variants and the line names none (a
-- variant added to the dish, or the chosen one deleted, after the list was saved).
create function public.collabs_check_variants()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  dish_name text;
begin
  if new.comp_menu_id is null then return new; end if;
  select i.name into dish_name
  from public.comp_menu_items i
  where i.menu_id = new.comp_menu_id
    and i.variant_id is null
    and i.menu_item_id is not null
    and exists (select 1 from public.menu_item_variants v where v.menu_item_id = i.menu_item_id)
  limit 1;
  if dish_name is not null then
    raise exception 'Pick a variant of "%" in this comp list before sending it.', dish_name;
  end if;
  return new;
end;
$$;

revoke execute on function public.collabs_check_variants() from public, anon, authenticated;

create trigger collabs_check_variants
  before insert on public.collabs
  for each row execute function public.collabs_check_variants();

-- The creator's copy of an offer names the variant (never its cost).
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
             'variant', i.variant_label,
             'retail_value_cents', i.retail_value_cents,
             'quantity', i.quantity,
             'ingredients', i.ingredients,
             'allergens', to_jsonb(i.allergens),
             'allergy_notes', i.allergy_notes,
             'badges', to_jsonb(i.badges),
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

-- The public Showcase's "In this video" panel names the variant too. Same columns as 0030.
create or replace function public.public_showcase(restaurant uuid)
returns table (
  collab_id uuid,
  storage_path text,
  comp_menu_name text,
  item_tags text[],
  custom_tags text[],
  comp_items jsonb,
  added_at timestamptz,
  creator_name text,
  creator_avatar_path text,
  creator_avatar_bg smallint,
  creator_avatar_fg smallint,
  creator_platforms jsonb
)
language sql
stable
security definer
set search_path = ''
as $$
  select s.collab_id, v.storage_path, c.comp_menu_name, s.item_tags, s.custom_tags,
         coalesce(
           (select jsonb_agg(jsonb_build_object(
                     'name', i->>'name',
                     'variant', i->>'variant',
                     'photo_path', i->>'photo_path',
                     'ingredients', i->>'ingredients',
                     'allergens', coalesce(i->'allergens', '[]'::jsonb),
                     'allergy_notes', i->>'allergy_notes',
                     'badges', coalesce(i->'badges', '[]'::jsonb)))
            from jsonb_array_elements(c.comp_items) i),
           '[]'::jsonb
         ),
         s.created_at,
         -- Credit only when the creator allows it (and is still approved).
         case when credit.ok then cp_profile.display_name end,
         case when credit.ok then cp_profile.avatar_path end,
         case when credit.ok then cp_profile.avatar_bg end,
         case when credit.ok then cp_profile.avatar_fg end,
         case when credit.ok then coalesce(
           (select jsonb_agg(jsonb_build_object('platform', pl.platform, 'handle', pl.handle)
                             order by pl.follower_count desc nulls last)
            from public.creator_platforms pl where pl.creator_id = c.creator_id),
           '[]'::jsonb) end
  from public.showcase_items s
  join public.videos v on v.id = s.video_id
  join public.collabs c on c.id = s.collab_id
  join public.profiles p on p.id = s.restaurant_id
  join public.profiles cp_profile on cp_profile.id = c.creator_id
  left join public.creator_profiles crp on crp.user_id = c.creator_id
  cross join lateral (
    select coalesce(crp.show_credit, false) and cp_profile.approval_status = 'approved' as ok
  ) credit
  where s.restaurant_id = restaurant
    and s.shown
    and v.deleted_at is null
    and p.approval_status = 'approved'
  order by s.created_at desc;
$$;
