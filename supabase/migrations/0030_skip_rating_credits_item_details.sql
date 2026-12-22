-- Three Showcase / collab follow-ups:
--
-- 1. Skipping a rating. Ratings already stay hidden until both sides rate or 14 days after
--    the collab ends (0009). Now either side can choose "Skip"; that's recorded so they
--    aren't asked again, and the reveal rule is unchanged: if either side skips, any
--    rating given is revealed when the 14 days are up. Rating after skipping still works
--    while the window is open.
-- 2. Creator credit. Showcased videos show "Made with <creator>" and their social handles,
--    unless the creator turns that off (creator_profiles.show_credit).
-- 3. "In this video". The public showcase also returns each featured item's description
--    and allergy details (never prices), for the panel under each video.

-- 1. Skipped ratings ----------------------------------------------------------

create table public.rating_skips (
  collab_id uuid not null references public.collabs (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (collab_id, user_id)
);

alter table public.rating_skips enable row level security;

create policy "Read own rating skips" on public.rating_skips
  for select to authenticated
  using (user_id = (select auth.uid()) or public.is_admin());

grant select on public.rating_skips to authenticated;

create function public.skip_rating(collab uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.collabs;
  me uuid := (select auth.uid());
begin
  select * into c from public.collabs where id = collab;
  if c is null or me not in (c.restaurant_id, c.creator_id) then
    raise exception 'Collab not found.';
  end if;
  if exists (select 1 from public.collab_ratings where collab_id = c.id and rater_id = me) then
    raise exception 'You already rated this collab.';
  end if;
  insert into public.rating_skips (collab_id, user_id) values (c.id, me)
  on conflict do nothing;
end;
$$;

revoke execute on function public.skip_rating(uuid) from public, anon;
grant execute on function public.skip_rating(uuid) to authenticated;

-- Rating after skipping clears the skip.
create function public.clear_rating_skip()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.rating_skips where collab_id = new.collab_id and user_id = new.rater_id;
  return new;
end;
$$;

revoke execute on function public.clear_rating_skip() from public, anon, authenticated;

create trigger collab_ratings_clear_skip
  after insert on public.collab_ratings
  for each row execute function public.clear_rating_skip();

-- 2. Creator credit -----------------------------------------------------------

alter table public.creator_profiles
  add column show_credit boolean not null default true;

-- 3. Public showcase with item details and credits ----------------------------

-- Replaces 0029's version (its columns change).
drop function public.public_showcase(uuid);

create function public.public_showcase(restaurant uuid)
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
                     'allergy_notes', i->>'allergy_notes'))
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

grant execute on function public.public_showcase(uuid) to anon, authenticated;
