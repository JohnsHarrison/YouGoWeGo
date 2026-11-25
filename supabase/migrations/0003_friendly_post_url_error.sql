-- Creator post link: explain a bad link in plain words instead of surfacing the raw
-- check-constraint error from 0002 (collabs_creator_post_url_is_web).

create or replace function public.set_creator_post_url(collab uuid, url text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  link text := nullif(trim(url), '');
begin
  if link is not null and link !~* '^https?://' then
    raise exception 'Use a full link starting with https://';
  end if;
  update public.collabs set creator_post_url = link
  where id = collab and creator_id = (select auth.uid()) and status = 'approved';
  if not found then raise exception 'Collab not found.'; end if;
end;
$$;
