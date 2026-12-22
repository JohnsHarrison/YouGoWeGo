-- Guests (not signed in) can open a restaurant from the public home page and watch its
-- Showcase (0025). Content terms v2 (0026) tells creators showcased videos may be visible
-- to people who aren't signed in.
--
-- Only approved restaurants, only videos currently in their showcase, and only what the
-- page needs: no creator details, no comp prices.

-- One approved restaurant's public details (same fields as browse_restaurants, 0028).
create function public.public_restaurant(restaurant uuid)
returns table (
  user_id uuid,
  name text,
  city text,
  cuisines text[],
  vibe_tags text[],
  avatar_path text,
  avatar_bg smallint,
  avatar_fg smallint
)
language sql
stable
security definer
set search_path = ''
as $$
  select rp.user_id, rp.name, rp.city, rp.cuisines, rp.vibe_tags,
         p.avatar_path, p.avatar_bg, p.avatar_fg
  from public.restaurant_profiles rp
  join public.profiles p on p.id = rp.user_id
  where rp.user_id = restaurant and p.role = 'restaurant' and p.approval_status = 'approved';
$$;

grant execute on function public.public_restaurant(uuid) to anon, authenticated;

-- That restaurant's showcased videos, newest first. comp_items carries just item names and
-- photos, for the tag bubbles.
create function public.public_showcase(restaurant uuid)
returns table (
  collab_id uuid,
  storage_path text,
  comp_menu_name text,
  item_tags text[],
  custom_tags text[],
  comp_items jsonb,
  added_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select s.collab_id, v.storage_path, c.comp_menu_name, s.item_tags, s.custom_tags,
         coalesce(
           (select jsonb_agg(jsonb_build_object('name', i->>'name', 'photo_path', i->>'photo_path'))
            from jsonb_array_elements(c.comp_items) i),
           '[]'::jsonb
         ),
         s.created_at
  from public.showcase_items s
  join public.videos v on v.id = s.video_id
  join public.collabs c on c.id = s.collab_id
  join public.profiles p on p.id = s.restaurant_id
  where s.restaurant_id = restaurant
    and s.shown
    and v.deleted_at is null
    and p.approval_status = 'approved'
  order by s.created_at desc;
$$;

grant execute on function public.public_showcase(uuid) to anon, authenticated;

-- True for a video file that's in an approved restaurant's showcase right now.
create function public.is_showcased_video(object_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.showcase_items s
    join public.videos v on v.id = s.video_id
    join public.profiles p on p.id = s.restaurant_id
    where v.storage_path = object_name
      and s.shown
      and v.deleted_at is null
      and p.approval_status = 'approved'
  );
$$;

grant execute on function public.is_showcased_video(text) to anon, authenticated;

-- Lets anyone get a (short-lived, signed) link to a showcased video, and only those.
create policy "Anyone can watch showcased videos" on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'collab-videos' and public.is_showcased_video(name));
