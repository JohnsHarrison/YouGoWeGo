-- Profile photos for creators and restaurants.
--
-- * avatar_path: the photo in the public `avatars` bucket, under <user id>/...
-- * Without a photo the app draws a generic picture (a person for creators, a restaurant
--   building for restaurants). Its circle and icon colors are picked at random once per
--   user, so each person keeps the same colors: avatar_bg and avatar_fg index into
--   palettes in the app (lib/avatar.ts). Every pairing of the two is readable.

alter table public.profiles
  add column avatar_path text,
  add column avatar_bg smallint not null default floor(random() * 10)::smallint
    check (avatar_bg between 0 and 9),
  add column avatar_fg smallint not null default floor(random() * 6)::smallint
    check (avatar_fg between 0 and 5);

-- The default runs once per row, so existing users already got their own random colors.

-- People can set or clear their own photo; the colors stay as assigned.
grant update (avatar_path) on public.profiles to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 5242880, array['image/*'])
on conflict (id) do nothing;

create policy "Users upload own avatar" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "Users update own avatar" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "Users delete own avatar" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
