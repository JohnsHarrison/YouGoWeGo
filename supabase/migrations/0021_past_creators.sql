-- "Past creators": creators a restaurant said it would work with again (0020) are listed
-- apart from the suggestions. The restaurant can take someone off that list (say their
-- style changed), which puts them back among the suggestions. Answering yes again after a
-- later collab lists them again.

alter table public.work_again add column removed_from_list_at timestamptz;

-- Takes `other` off the caller's list. Their answers stay; only the listing changes.
create function public.remove_past_partner(other uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.work_again
  set removed_from_list_at = now()
  where user_id = (select auth.uid()) and other_id = other and removed_from_list_at is null;
end;
$$;

revoke execute on function public.remove_past_partner(uuid) from public, anon;
grant execute on function public.remove_past_partner(uuid) to authenticated;

-- Same as 0020, plus: answering again (yes or no) clears an earlier removal for that collab.
create or replace function public.set_work_again(collab uuid, answer boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  c public.collabs;
begin
  select * into c from public.collabs where id = collab;
  if c is null or me not in (c.restaurant_id, c.creator_id) then
    raise exception 'Collab not found.';
  end if;
  if c.status not in ('declined', 'cancelled', 'no_show', 'approved', 'closed', 'expired') then
    raise exception 'You can answer once the collab is finished.';
  end if;
  if answer is null then raise exception 'Choose yes or no.'; end if;

  insert into public.work_again (collab_id, user_id, other_id, again)
  values (
    c.id, me,
    case when me = c.restaurant_id then c.creator_id else c.restaurant_id end,
    answer
  )
  on conflict (collab_id, user_id)
  do update set again = excluded.again, answered_at = now(), removed_from_list_at = null;
end;
$$;
