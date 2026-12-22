-- Showcase: approved collab videos a restaurant chooses to feature, with tags.
--
-- * After a collab is approved, the restaurant is asked whether to add it. Its answer is
--   kept either way (shown = false for "not now" or removed), so it isn't asked again.
-- * item_tags come from the collab's comp items; custom_tags are the restaurant's own
--   ("Popular", "Meal under $20", ...).
-- * Showcased videos are kept: their expiry is set to 'infinity', so the nightly cleanup
--   (0004) skips them. Taking one off the showcase gives it 30 more days.
-- * For now only the restaurant and admins can read it; showing it to guests comes later.

create table public.showcase_items (
  collab_id uuid primary key references public.collabs (id) on delete cascade,
  restaurant_id uuid not null references public.restaurant_profiles (user_id) on delete cascade,
  video_id uuid references public.videos (id) on delete set null,
  shown boolean not null,
  item_tags text[] not null default '{}',
  custom_tags text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (cardinality(item_tags) + cardinality(custom_tags) <= 30)
);

create index showcase_items_restaurant_idx on public.showcase_items (restaurant_id) where shown;

alter table public.showcase_items enable row level security;

create policy "Restaurant reads own showcase" on public.showcase_items
  for select to authenticated
  using (restaurant_id = (select auth.uid()) or public.is_admin());

grant select on public.showcase_items to authenticated;

-- Trimmed, non-empty, at most 40 characters each, no repeats (ignoring case).
create function public.clean_tags(tags text[])
returns text[]
language sql
immutable
set search_path = ''
as $$
  select coalesce(array_agg(t order by first_seen), '{}')
  from (
    select min(btrim(raw)) as t, min(ord) as first_seen
    from unnest(coalesce(tags, '{}')) with ordinality as u(raw, ord)
    where btrim(raw) <> ''
    group by lower(btrim(raw))
  ) cleaned
  where length(t) <= 40;
$$;

-- Add a collab to the showcase (show = true, with tags) or answer "not now" / remove it.
create function public.set_showcase(
  collab uuid,
  show boolean,
  item_tags text[] default '{}',
  custom_tags text[] default '{}'
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  c public.collabs;
  v public.videos;
  old public.showcase_items;
  items text[] := public.clean_tags(set_showcase.item_tags);
  custom text[] := public.clean_tags(set_showcase.custom_tags);
begin
  select * into c from public.collabs where id = collab and restaurant_id = me;
  if c is null then raise exception 'Collab not found.'; end if;
  if c.status <> 'approved' then
    raise exception 'Only approved collabs can go in your showcase.';
  end if;
  if cardinality(items) + cardinality(custom) > 30 then
    raise exception 'Use 30 tags or fewer.';
  end if;

  select * into old from public.showcase_items where collab_id = c.id;

  if show then
    select * into v from public.videos
    where collab_id = c.id and deleted_at is null
    order by version desc limit 1;
    if v is null then
      raise exception 'This collab''s video is no longer available. Videos are deleted 30 days after delivery unless they''re in your showcase.';
    end if;
    -- Keep it for as long as it's showcased.
    update public.videos set expires_at = 'infinity' where id = v.id;
  elsif old.shown and old.video_id is not null then
    update public.videos
    set expires_at = now() + interval '30 days'
    where id = old.video_id and expires_at = 'infinity';
  end if;

  insert into public.showcase_items (collab_id, restaurant_id, video_id, shown, item_tags, custom_tags)
  values (
    c.id, me, case when show then v.id else old.video_id end, show,
    case when show then items else coalesce(old.item_tags, '{}') end,
    case when show then custom else coalesce(old.custom_tags, '{}') end
  )
  on conflict (collab_id) do update
  set video_id = excluded.video_id,
      shown = excluded.shown,
      item_tags = excluded.item_tags,
      custom_tags = excluded.custom_tags,
      updated_at = now();
end;
$$;

revoke execute on function public.set_showcase(uuid, boolean, text[], text[]) from public, anon;
grant execute on function public.set_showcase(uuid, boolean, text[], text[]) to authenticated;
