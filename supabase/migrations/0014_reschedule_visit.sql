-- Creator moves a booked visit to another day inside the offer's visit window.
-- "Today" is read in Hawaii time, like send_offer and respond_to_offer (see 0013).
create or replace function public.reschedule_visit(collab uuid, new_visit_date date)
returns void
language plpgsql
security definer
set search_path = ''
set timezone = 'Pacific/Honolulu'
as $$
declare
  c public.collabs;
begin
  select * into c from public.collabs
  where id = collab and creator_id = (select auth.uid()) for update;
  if c is null then raise exception 'Collab not found.'; end if;
  if c.status <> 'booked' then raise exception 'Only a booked visit can be rescheduled.'; end if;
  if current_date > c.visit_window_end then
    raise exception 'The visit window has ended, so the visit can''t be moved.';
  end if;
  if new_visit_date is null
     or new_visit_date < greatest(c.visit_window_start, current_date)
     or new_visit_date > c.visit_window_end then
    raise exception 'Pick a visit date inside the window.';
  end if;
  if new_visit_date = c.visit_date then
    raise exception 'That''s already your visit day.';
  end if;

  update public.collabs set visit_date = new_visit_date where id = c.id;
  perform public.notify(c.restaurant_id, 'visit_rescheduled', c.id);
end;
$$;

revoke execute on function public.reschedule_visit(uuid, date) from public, anon;
grant execute on function public.reschedule_visit(uuid, date) to authenticated;
