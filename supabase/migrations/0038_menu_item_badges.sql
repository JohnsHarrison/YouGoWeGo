-- Dietary badges on dishes: GF (gluten free), GFO (gluten free option), V (vegetarian),
-- VO (vegetarian option) and VG (vegan). Unlike cost, use-by and on-camera (0035), badges
-- are public like allergens, so they're copied onto comp lists, offers and the Showcase.

alter table public.menu_items
  add column badges text[] not null default '{}'
    check (badges <@ array['GF', 'GFO', 'V', 'VO', 'VG']::text[]);

alter table public.comp_menu_items
  add column badges text[] not null default '{}'
    check (badges <@ array['GF', 'GFO', 'V', 'VO', 'VG']::text[]);

-- Editing a dish updates it on comp lists that aren't archived (0035), badges included.
create or replace function public.menu_items_sync_comp_items()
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

drop trigger menu_items_sync_comp_items on public.menu_items;
create trigger menu_items_sync_comp_items
  after update of name, price_cents, ingredients, allergens, allergy_notes, badges, photo_path
  on public.menu_items
  for each row execute function public.menu_items_sync_comp_items();

-- The creator's copy of an offer includes the badges.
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

-- The public Showcase's "In this video" panel shows the badges too. Same columns as 0030.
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
