-- The public home page: people who aren't signed in can browse restaurants by name, city,
-- food and vibe. Restaurant profiles are otherwise only readable by approved accounts, so
-- this function shares just the public-facing details, and only of approved restaurants.

create function public.browse_restaurants()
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
  where p.role = 'restaurant' and p.approval_status = 'approved'
  order by rp.name;
$$;

grant execute on function public.browse_restaurants() to anon, authenticated;
