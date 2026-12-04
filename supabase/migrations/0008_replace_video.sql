-- The creator can swap the delivered video for a different file while the restaurant
-- hasn't reviewed it yet. The new file takes the place of the latest version (same
-- version number, fresh 30-day expiry), and the old file is deleted from storage.

-- Uploads are now also allowed while the collab is 'delivered' (the replacement file).
create or replace function public.can_upload_video(folder text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.collabs c
    where c.id::text = folder
      and c.creator_id = (select auth.uid())
      and c.status in ('visited', 'revision_requested', 'delivered')
  );
$$;

-- True for a file in the caller's own collab folder that no video row points at: a file
-- that was just replaced, or an upload that never got submitted. The delivered video
-- itself can never be deleted this way.
create function public.can_delete_unused_video(folder text, object_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.collabs c
    where c.id::text = folder
      and c.creator_id = (select auth.uid())
  ) and not exists (
    select 1 from public.videos v where v.storage_path = object_name
  );
$$;

create policy "Creator deletes unused video files" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'collab-videos'
    and public.can_delete_unused_video((storage.foldername(name))[1], name)
  );

-- Creator: replace the delivered video before the restaurant reviews it.
-- Returns the old file's path so the app can delete it.
create function public.replace_video(
  collab uuid,
  path text,
  original_file_name text default null,
  file_size_bytes bigint default null,
  file_mime_type text default null
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.collabs;
  latest public.videos;
begin
  select * into c from public.collabs
  where id = collab and creator_id = (select auth.uid()) for update;
  if c is null then raise exception 'Collab not found.'; end if;
  if c.status <> 'delivered' then
    raise exception 'The restaurant has already reviewed this video, so it can''t be replaced.';
  end if;
  if split_part(path, '/', 1) <> c.id::text
     or not exists (select 1 from storage.objects where bucket_id = 'collab-videos' and name = path) then
    raise exception 'Upload not found. Try uploading again.';
  end if;

  select * into latest from public.videos
  where collab_id = c.id order by version desc limit 1 for update;
  if latest is null then raise exception 'There is no video to replace.'; end if;

  update public.videos
  set storage_path = path,
      file_name = original_file_name,
      size_bytes = file_size_bytes,
      mime_type = file_mime_type,
      created_at = now(),
      expires_at = now() + interval '30 days',
      deleted_at = null
  where id = latest.id;

  update public.collabs set delivered_at = now() where id = c.id;
  perform public.notify(c.restaurant_id, 'video_delivered', c.id);
  return latest.storage_path;
end;
$$;

revoke execute on function public.replace_video(uuid, text, text, bigint, text) from public, anon;
grant execute on function public.replace_video(uuid, text, text, bigint, text) to authenticated;
revoke execute on function public.can_delete_unused_video(text, text) from public, anon;
grant execute on function public.can_delete_unused_video(text, text) to authenticated;
