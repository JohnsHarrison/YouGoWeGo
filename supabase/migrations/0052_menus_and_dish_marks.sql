-- Diner accounts, stage 2: public menus, "Loved it" and "Tried it", and the food log.
--
-- * Each restaurant page gets a public Menu: every dish with Show on menu turned on (the
--   default), with its name, photo, price, description, allergy details and dietary
--   badges. Cost, margin, markup, use-by, the "films well" note and the restaurant's own
--   labels stay restaurant-only.
-- * Diners mark dishes as tried or loved. Loving a dish marks it tried too. Marks are
--   private: the public only sees how many diners loved a dish, and only from 3 loves up.
-- * A diner's food log keeps the dish and restaurant names, so a dish the restaurant later
--   deletes stays in the log (shown as no longer on the menu) but stops counting anywhere.
-- * Only approved diners count: suspended or deleted diners' loves don't show.
-- * Accounts younger than a week can make at most 50 marks a day.
--
-- Safe to run again: every step checks before it acts.

-- 1. Show on menu ----------------------------------------------------------------------

alter table public.menu_items
  add column if not exists show_on_menu boolean not null default true;

-- 2. Marks -----------------------------------------------------------------------------

create table if not exists public.dish_marks (
  id bigint generated always as identity primary key,
  diner_id uuid not null references public.profiles (id) on delete cascade,
  -- Null once the restaurant deletes the dish; the names below keep the log readable.
  menu_item_id uuid references public.menu_items (id) on delete set null,
  restaurant_id uuid references public.profiles (id) on delete set null,
  dish_name text not null,
  restaurant_name text,
  tried_at timestamptz not null default now(),
  -- Null unless the diner loved it.
  loved_at timestamptz
);

create unique index if not exists dish_marks_diner_dish_idx
  on public.dish_marks (diner_id, menu_item_id);
create index if not exists dish_marks_menu_item_idx
  on public.dish_marks (menu_item_id) where loved_at is not null;

alter table public.dish_marks enable row level security;

-- Diners read their own; admins read everyone's (to spot fake loves). Changes go through
-- the functions below.
drop policy if exists "Diners and admins read marks" on public.dish_marks;
create policy "Diners and admins read marks" on public.dish_marks
  for select to authenticated
  using (diner_id = (select auth.uid()) or public.is_admin());

grant select on public.dish_marks to authenticated;

-- A deleted diner's marks go with them (their profile row is kept, so the cascade above
-- doesn't fire).
create or replace function public.profiles_drop_deleted_marks()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.dish_marks where diner_id = new.id;
  return new;
end;
$$;

revoke execute on function public.profiles_drop_deleted_marks() from public, anon, authenticated;

drop trigger if exists profiles_drop_deleted_marks on public.profiles;
create trigger profiles_drop_deleted_marks
  after update of deleted_at on public.profiles
  for each row
  when (old.deleted_at is null and new.deleted_at is not null)
  execute function public.profiles_drop_deleted_marks();

-- 3. Counting --------------------------------------------------------------------------

-- Loves that count: from approved diners who haven't deleted their account.
create or replace function public.dish_love_count(dish uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer
  from public.dish_marks m
  join public.profiles p on p.id = m.diner_id
  where m.menu_item_id = dish
    and m.loved_at is not null
    and p.role = 'diner' and p.approval_status = 'approved' and p.deleted_at is null;
$$;

revoke execute on function public.dish_love_count(uuid) from public, anon, authenticated;

-- 4. The public menu -------------------------------------------------------------------

-- One approved restaurant's menu, for guests and diners. loves is null under 3.
create or replace function public.public_menu(restaurant uuid)
returns table (
  id uuid,
  name text,
  price_cents integer,
  ingredients text,
  allergens text[],
  allergy_notes text,
  badges text[],
  photo_path text,
  variants jsonb,
  loves integer
)
language sql
stable
security definer
set search_path = ''
as $$
  select d.id, d.name, d.price_cents, d.ingredients, d.allergens, d.allergy_notes, d.badges,
         d.photo_path,
         coalesce(
           (select jsonb_agg(jsonb_build_object('label', v.label, 'price_cents', v.price_cents)
                             order by v.position, v.label)
            from public.menu_item_variants v where v.menu_item_id = d.id),
           '[]'::jsonb
         ),
         case when c.n >= 3 then c.n end
  from public.menu_items d
  join public.profiles p on p.id = d.restaurant_id
  cross join lateral (select public.dish_love_count(d.id) as n) c
  where d.restaurant_id = restaurant
    and d.show_on_menu
    and p.role = 'restaurant' and p.approval_status = 'approved' and p.deleted_at is null
  order by d.name;
$$;

grant execute on function public.public_menu(uuid) to anon, authenticated;

-- The restaurant's own dishes with their real love counts (it sees counts under 3 too).
create or replace function public.my_dish_loves()
returns table (menu_item_id uuid, loves integer)
language sql
stable
security definer
set search_path = ''
as $$
  select d.id, public.dish_love_count(d.id)
  from public.menu_items d
  where d.restaurant_id = (select auth.uid());
$$;

revoke execute on function public.my_dish_loves() from public, anon;
grant execute on function public.my_dish_loves() to authenticated;

-- 5. Marking ---------------------------------------------------------------------------

-- Mark a dish tried, or loved (which marks it tried too). Marking again changes nothing.
create or replace function public.mark_dish(dish uuid, love boolean default false)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me public.profiles;
  d public.menu_items;
  place text;
  recent integer;
begin
  select * into me from public.profiles where id = (select auth.uid());
  if me is null or me.role <> 'diner' or me.approval_status <> 'approved' or me.deleted_at is not null then
    raise exception 'Only diners can mark dishes.';
  end if;

  select * into d from public.menu_items where id = dish;
  if d is null or not d.show_on_menu then raise exception 'This dish isn''t on the menu.'; end if;
  select rp.name into place
  from public.restaurant_profiles rp
  join public.profiles p on p.id = rp.user_id
  where rp.user_id = d.restaurant_id
    and p.role = 'restaurant' and p.approval_status = 'approved' and p.deleted_at is null;
  if not found then raise exception 'This restaurant isn''t available.'; end if;

  -- New accounts: at most 50 marks a day, so a burst of fake accounts can't move counts.
  if me.created_at > now() - interval '7 days' then
    select count(*) into recent
    from public.dish_marks m
    where m.diner_id = me.id
      and (m.tried_at > now() - interval '1 day' or m.loved_at > now() - interval '1 day');
    if recent >= 50 then
      raise exception 'You''ve marked a lot of dishes today. Try again tomorrow.';
    end if;
  end if;

  insert into public.dish_marks (diner_id, menu_item_id, restaurant_id, dish_name, restaurant_name, loved_at)
  values (me.id, d.id, d.restaurant_id, d.name, place, case when love then now() end)
  on conflict (diner_id, menu_item_id) do update
  set loved_at = case when love then coalesce(public.dish_marks.loved_at, now())
                      else public.dish_marks.loved_at end,
      dish_name = excluded.dish_name,
      restaurant_name = excluded.restaurant_name;
end;
$$;

revoke execute on function public.mark_dish(uuid, boolean) from public, anon;
grant execute on function public.mark_dish(uuid, boolean) to authenticated;

-- Take back a love ('love', the dish stays tried) or the whole mark ('tried').
create or replace function public.unmark_dish(dish uuid, what text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if what = 'love' then
    update public.dish_marks set loved_at = null
    where diner_id = (select auth.uid()) and menu_item_id = dish;
  elsif what = 'tried' then
    delete from public.dish_marks
    where diner_id = (select auth.uid()) and menu_item_id = dish;
  else
    raise exception 'Unknown mark.';
  end if;
end;
$$;

revoke execute on function public.unmark_dish(uuid, text) from public, anon;
grant execute on function public.unmark_dish(uuid, text) to authenticated;

-- A diner removes a log entry whose dish was deleted (it has no dish id any more).
create or replace function public.remove_log_entry(entry bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.dish_marks where id = entry and diner_id = (select auth.uid());
end;
$$;

revoke execute on function public.remove_log_entry(bigint) from public, anon;
grant execute on function public.remove_log_entry(bigint) to authenticated;

-- 6. The food log ----------------------------------------------------------------------

-- The signed-in diner's marks, newest first, with live names and photos where the dish
-- is still on the menu.
create or replace function public.my_food_log()
returns table (
  id bigint,
  menu_item_id uuid,
  restaurant_id uuid,
  dish_name text,
  restaurant_name text,
  photo_path text,
  badges text[],
  tried_at timestamptz,
  loved_at timestamptz,
  available boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select m.id, m.menu_item_id, m.restaurant_id,
         coalesce(d.name, m.dish_name),
         coalesce(case when live.ok then rp.name end, m.restaurant_name),
         d.photo_path, d.badges, m.tried_at, m.loved_at,
         coalesce(d.show_on_menu and live.ok, false)
  from public.dish_marks m
  left join public.menu_items d on d.id = m.menu_item_id
  left join public.restaurant_profiles rp on rp.user_id = m.restaurant_id
  left join public.profiles p on p.id = m.restaurant_id
  cross join lateral (
    select coalesce(p.role = 'restaurant' and p.approval_status = 'approved' and p.deleted_at is null, false) as ok
  ) live
  where m.diner_id = (select auth.uid())
  order by greatest(m.tried_at, coalesce(m.loved_at, m.tried_at)) desc;
$$;

revoke execute on function public.my_food_log() from public, anon;
grant execute on function public.my_food_log() to authenticated;

-- 7. Admins ----------------------------------------------------------------------------

-- Remove a diner's marks that look fake: one entry, or all of them.
create or replace function public.admin_remove_marks(diner uuid, entry bigint default null)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  removed integer;
begin
  if not public.is_admin() then raise exception 'Only admins can do this.'; end if;
  delete from public.dish_marks
  where diner_id = diner and (entry is null or id = entry);
  get diagnostics removed = row_count;
  return removed;
end;
$$;

revoke execute on function public.admin_remove_marks(uuid, bigint) from public, anon;
grant execute on function public.admin_remove_marks(uuid, bigint) to authenticated;
