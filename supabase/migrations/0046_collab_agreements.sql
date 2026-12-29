-- How collabs end, stage 3 (docs/collab-endings.md, version 1.0):
--
-- 1. Cancel by agreement (case 13, and the options in cases 4, 5, 8 and 10): a 'cancel'
--    request. If the other side agrees, the collab ends grey with no penalty. If they say
--    no to "you asked me to cancel", admins are flagged.
-- 2. No-shows (case 7): the restaurant can give the creator another day instead of
--    reporting a no-show (once), and can add a note when it reports one. The creator can
--    dispute a no-show within 7 days; admins uphold it, or overturn it (the creator's 0.5
--    comes back and the restaurant loses 0.5).
-- 3. Waiting offers (cases 1 and 17): decline every waiting offer in one step.
--
-- Safe to run again: every step checks before it acts.

-- 1. Columns and lists --------------------------------------------------------------

alter table public.collabs
  -- The restaurant gave the creator another day after a missed visit (case 7): once only.
  add column if not exists another_day_given boolean not null default false,
  -- Waiting for the creator to pick that day.
  add column if not exists rebook_needed boolean not null default false;

alter table public.collab_requests drop constraint if exists collab_requests_kind_check;
alter table public.collab_requests add constraint collab_requests_kind_check
  check (kind in ('new_dates', 'propose_dates', 'more_time', 'film_again', 'swap_comp', 'cancel'));

alter table public.collab_reviews drop constraint if exists collab_reviews_kind_check;
alter table public.collab_reviews add constraint collab_reviews_kind_check
  check (kind in (
    'close', 'creator_withdrew', 'restaurant_cancelled', 'creator_withdrew_after_visit',
    'no_show_dispute'
  ));

alter table public.collab_reviews
  add column if not exists dispute_reason text check (char_length(dispute_reason) <= 40),
  add column if not exists dispute_note text check (char_length(dispute_note) <= 1000);

-- Same as 0045, plus the reasons for cancelling by agreement and for disputing a no-show.
create or replace function public.end_reason_ok(kind text, reason text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select reason = any (case kind
    when 'decline_offer' then array['wrong_food', 'comp_too_small', 'dates_dont_work', 'terms',
      'too_far', 'not_taking_collabs', 'other']
    when 'withdraw_offer' then array['sent_by_mistake', 'change_offer', 'plans_changed',
      'other_creator', 'other']
    when 'creator_before_visit' then array['schedule_changed', 'changed_mind', 'emergency',
      'restaurant_asked', 'safety_restaurant', 'comp_changed', 'other']
    when 'restaurant_before_visit' then array['closed_that_day', 'cant_serve_comp',
      'short_staffed', 'pausing_collabs', 'creator_asked', 'safety_creator', 'other']
    when 'creator_after_visit' then array['cant_meet_deadline', 'cant_make_changes',
      'footage_lost', 'changed_mind', 'emergency', 'safety_restaurant', 'other']
    when 'close' then array['ignored_notes', 'food_not_shown_well', 'quality',
      'missing_content', 'unusable_content', 'other']
    -- Case 13's own reasons, and the ending reasons that lead to it.
    when 'agreed_cancel' then array['scheduling', 'closure', 'personal_emergency',
      'comp_unavailable', 'emergency', 'restaurant_asked', 'creator_asked', 'other']
    when 'no_show_dispute' then array['came_served', 'turned_away', 'date_changed', 'other']
    else array[]::text[]
  end);
$$;

-- 2. Cancel by agreement --------------------------------------------------------------

-- Same as 0045, plus 'cancel'.
create or replace function public.request_change(
  collab uuid,
  request_kind text,
  reason text default null,
  note text default null,
  proposed_date date default null,
  proposed_start date default null,
  proposed_end date default null,
  proposed_deadline date default null,
  menu uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
set timezone = 'Pacific/Honolulu'
as $$
declare
  me uuid := (select auth.uid());
  c public.collabs;
  side text;
  m public.comp_menus;
  items jsonb;
  total integer;
  dish_name text;
  request_id uuid;
  clean_note text := nullif(btrim(request_change.note), '');
  visit_day date := request_change.proposed_date;
  first_day date := request_change.proposed_start;
  last_day date := request_change.proposed_end;
  due date := request_change.proposed_deadline;
begin
  select * into c from public.collabs
  where id = request_change.collab and me in (restaurant_id, creator_id) for update;
  if c is null then raise exception 'Collab not found.'; end if;
  side := case when me = c.creator_id then 'creator' else 'restaurant' end;
  if char_length(clean_note) > 1000 then
    raise exception 'Keep the note under 1,000 characters.';
  end if;
  if exists (
    select 1 from public.collab_requests r where r.collab_id = c.id and r.status = 'pending'
  ) then
    raise exception 'There''s already a request waiting for an answer on this collab.';
  end if;

  if request_kind = 'new_dates' then
    if side <> 'creator' or c.status <> 'booked' then
      raise exception 'You can''t ask for new dates now.';
    end if;
    if visit_day is null or visit_day < current_date then raise exception 'Pick a day from today on.'; end if;
    if visit_day between greatest(c.visit_window_start, current_date) and c.visit_window_end then
      raise exception 'That day is inside the visit window: move your visit instead.';
    end if;
    if not public.restaurant_open_on(c.restaurant_id, visit_day) then
      raise exception 'The restaurant is closed that day. Pick another day.';
    end if;
  elsif request_kind = 'propose_dates' then
    if side <> 'restaurant' or c.status <> 'booked' then
      raise exception 'You can''t propose new dates now.';
    end if;
    if first_day is null or last_day is null or first_day < current_date or last_day < first_day then
      raise exception 'Pick the first and last day you can host them, from today on.';
    end if;
  elsif request_kind = 'more_time' then
    if side <> 'creator' or c.status not in ('visited', 'revision_requested') then
      raise exception 'You can''t ask for more time now.';
    end if;
    if c.deadline_extended then
      raise exception 'The deadline has already been extended once.';
    end if;
    if due is null or due <= c.delivery_deadline or due < current_date then
      raise exception 'Pick a date after the current deadline.';
    end if;
  elsif request_kind = 'film_again' then
    if side <> 'creator' or c.status not in ('visited', 'revision_requested') then
      raise exception 'You can''t ask to film again now.';
    end if;
    if c.second_visit_date is not null then
      raise exception 'You''ve already had a second visit for this collab.';
    end if;
    if visit_day is null or visit_day < current_date then raise exception 'Pick a day from today on.'; end if;
    if not public.restaurant_open_on(c.restaurant_id, visit_day) then
      raise exception 'The restaurant is closed that day. Pick another day.';
    end if;
  elsif request_kind = 'swap_comp' then
    if side <> 'restaurant' or c.status <> 'booked' then
      raise exception 'The comp can only be changed before the visit.';
    end if;
    select * into m from public.comp_menus
    where id = request_change.menu and restaurant_id = me and archived_at is null;
    if m is null then raise exception 'Pick one of your comp lists.'; end if;
    if m.id = c.comp_menu_id then raise exception 'Pick a different comp list.'; end if;
    select i.name into dish_name
    from public.comp_menu_items i
    where i.menu_id = m.id
      and i.variant_id is null
      and i.menu_item_id is not null
      and exists (select 1 from public.menu_item_variants v where v.menu_item_id = i.menu_item_id)
    limit 1;
    if dish_name is not null then
      raise exception 'Pick a variant of "%" in this comp list first.', dish_name;
    end if;
    items := public.comp_list_snapshot(m.id);
    if items is null then raise exception 'That comp list has no items.'; end if;
    select coalesce(sum(i.retail_value_cents * i.quantity), 0) into total
    from public.comp_menu_items i where i.menu_id = m.id;
  elsif request_kind = 'cancel' then
    if c.status not in ('booked', 'visited', 'revision_requested') then
      raise exception 'This collab can''t be cancelled by agreement now.';
    end if;
    perform public.check_end_reason('agreed_cancel', request_change.reason, clean_note, true);
  else
    raise exception 'Unknown request.';
  end if;

  insert into public.collab_requests (
    collab_id, kind, from_side, reason, note, proposed_date, proposed_start, proposed_end,
    proposed_deadline, comp_menu_id, comp_menu_name, comp_notes, comp_items, comp_total_cents
  ) values (
    c.id, request_kind, side, request_change.reason, clean_note,
    case when request_kind in ('new_dates', 'film_again') then visit_day end,
    case when request_kind = 'propose_dates' then first_day end,
    case when request_kind = 'propose_dates' then last_day end,
    case when request_kind = 'more_time' then due end,
    m.id, m.name, m.notes, items, total
  )
  returning id into request_id;

  perform public.notify(
    case side when 'creator' then c.restaurant_id else c.creator_id end,
    case when request_kind = 'cancel' then 'cancel_requested' else 'change_requested' end,
    c.id
  );
  return request_id;
end;
$$;

revoke execute on function public.request_change(uuid, text, text, text, date, date, date, date, uuid)
  from public, anon;
grant execute on function public.request_change(uuid, text, text, text, date, date, date, date, uuid)
  to authenticated;

-- Same as 0045, plus 'cancel'. Saying no to "you asked me to cancel" flags admins. Moving
-- the visit also clears a pending rebook (case 7).
create or replace function public.answer_request(
  request uuid,
  accept boolean,
  chosen_date date default null
)
returns void
language plpgsql
security definer
set search_path = ''
set timezone = 'Pacific/Honolulu'
as $$
declare
  me uuid := (select auth.uid());
  r public.collab_requests;
  c public.collabs;
  side text;
  asker uuid;
begin
  select * into r from public.collab_requests where id = request for update;
  if r is null then raise exception 'Request not found.'; end if;
  select * into c from public.collabs
  where id = r.collab_id and me in (restaurant_id, creator_id) for update;
  if c is null then raise exception 'Request not found.'; end if;
  side := case when me = c.creator_id then 'creator' else 'restaurant' end;
  if r.status <> 'pending' then raise exception 'This request has already been answered.'; end if;
  if side = r.from_side then raise exception 'The other side answers this request.'; end if;
  asker := case r.from_side when 'creator' then c.creator_id else c.restaurant_id end;

  if not accept then
    update public.collab_requests set status = 'declined', answered_at = now() where id = r.id;
    perform public.notify(asker, 'request_declined', c.id);
    -- "You asked me to cancel" and the other side says they didn't: admins look into it.
    if r.kind = 'cancel' and r.reason in ('restaurant_asked', 'creator_asked') then
      perform public.notify_admins('cancel_disputed', c.id);
    end if;
    return;
  end if;

  if r.kind = 'new_dates' then
    if c.status <> 'booked' then raise exception 'This request no longer applies.'; end if;
    if r.proposed_date < current_date then
      raise exception 'That day has passed. Say no, and they can ask for another.';
    end if;
    -- The window grows to the new day, and the deadline keeps the same gap after it.
    update public.collabs
    set visit_date = r.proposed_date, rebook_needed = false,
        visit_window_start = least(visit_window_start, r.proposed_date),
        visit_window_end = greatest(visit_window_end, r.proposed_date),
        delivery_deadline = greatest(
          delivery_deadline,
          greatest(visit_window_end, r.proposed_date) + (delivery_deadline - visit_window_end)
        )
    where id = c.id;
  elsif r.kind = 'propose_dates' then
    if c.status <> 'booked' then raise exception 'This request no longer applies.'; end if;
    if chosen_date is null
       or chosen_date < greatest(r.proposed_start, current_date)
       or chosen_date > r.proposed_end then
      raise exception 'Pick a day from the dates they offered.';
    end if;
    if not public.restaurant_open_on(c.restaurant_id, chosen_date) then
      raise exception 'The restaurant is closed that day. Pick another day.';
    end if;
    update public.collabs
    set visit_date = chosen_date, rebook_needed = false,
        visit_window_start = least(visit_window_start, r.proposed_start),
        visit_window_end = greatest(visit_window_end, r.proposed_end),
        delivery_deadline = greatest(
          delivery_deadline,
          greatest(visit_window_end, r.proposed_end) + (delivery_deadline - visit_window_end)
        )
    where id = c.id;
  elsif r.kind = 'more_time' then
    if c.status not in ('visited', 'revision_requested') then
      raise exception 'This request no longer applies.';
    end if;
    if c.deadline_extended then raise exception 'The deadline has already been extended once.'; end if;
    update public.collabs
    set delivery_deadline = greatest(delivery_deadline, r.proposed_deadline), deadline_extended = true
    where id = c.id;
  elsif r.kind = 'film_again' then
    if c.status not in ('visited', 'revision_requested') then
      raise exception 'This request no longer applies.';
    end if;
    -- The deadline moves with the second visit, keeping the same gap after it.
    update public.collabs
    set second_visit_date = r.proposed_date,
        delivery_deadline = greatest(
          delivery_deadline,
          r.proposed_date + (delivery_deadline - coalesce(visit_date, visit_window_end))
        )
    where id = c.id;
  elsif r.kind = 'swap_comp' then
    if c.status <> 'booked' then raise exception 'This request no longer applies.'; end if;
    update public.collabs
    set comp_menu_id = r.comp_menu_id, comp_menu_name = r.comp_menu_name,
        comp_notes = r.comp_notes, comp_items = r.comp_items,
        comp_total_cents = r.comp_total_cents
    where id = c.id;
    if r.comp_menu_id is not null then
      update public.collab_costs cc
      set cost_cents = l.cost_cents, items_missing_cost = l.missing
      from public.comp_list_cost(r.comp_menu_id, c.restaurant_id) l
      where cc.collab_id = c.id;
    end if;
  elsif r.kind = 'cancel' then
    if c.status not in ('booked', 'visited', 'revision_requested') then
      raise exception 'This request no longer applies.';
    end if;
    -- Answered first: ending the collab withdraws any request still pending.
    update public.collab_requests set status = 'accepted', answered_at = now() where id = r.id;
    update public.collabs
    set status = 'cancelled', ended_at = now(), ended_by = 'both', end_reason = r.reason,
        close_reason = r.note, stopped_step = case when c.status = 'booked' then 1 else 2 end,
        no_fault = true, rebook_needed = false
    where id = c.id;
  end if;

  update public.collab_requests set status = 'accepted', answered_at = now() where id = r.id;
  perform public.notify(asker, 'request_accepted', c.id);
end;
$$;

revoke execute on function public.answer_request(uuid, boolean, date) from public, anon;
grant execute on function public.answer_request(uuid, boolean, date) to authenticated;

-- Same as 0045, plus 'cancel' requests, which apply until the video is delivered.
create or replace function public.collabs_withdraw_stale_requests()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.collab_requests r
  set status = 'withdrawn', answered_at = now()
  where r.collab_id = new.id
    and r.status = 'pending'
    and (
      (r.kind in ('new_dates', 'propose_dates', 'swap_comp') and new.status <> 'booked')
      or (r.kind in ('more_time', 'film_again')
          and new.status not in ('visited', 'revision_requested'))
      or (r.kind = 'cancel' and new.status not in ('booked', 'visited', 'revision_requested'))
    );
  return null;
end;
$$;

-- 3. No-shows ---------------------------------------------------------------------------

-- Same as 0001, plus an optional note on a no-show, the ending details (0044), and the
-- rebook step: while the creator is picking another day, there's no visit to confirm yet,
-- unless the window ran out without them picking one.
drop function if exists public.confirm_visit(uuid, boolean);

create or replace function public.confirm_visit(
  collab uuid,
  showed_up boolean,
  note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
set timezone = 'Pacific/Honolulu'
as $$
declare
  c public.collabs;
  clean_note text := nullif(btrim(note), '');
begin
  select * into c from public.collabs
  where id = collab and restaurant_id = (select auth.uid()) for update;
  if c is null then raise exception 'Collab not found.'; end if;
  if c.status <> 'booked' then raise exception 'This collab isn''t waiting on a visit.'; end if;
  if c.rebook_needed and current_date <= c.visit_window_end then
    raise exception 'The creator is still picking another day.';
  end if;
  if not c.rebook_needed and current_date < c.visit_date then
    raise exception 'The visit date hasn''t arrived yet.';
  end if;
  if char_length(clean_note) > 1000 then
    raise exception 'Keep the note under 1,000 characters.';
  end if;

  if showed_up then
    update public.collabs set status = 'visited', visited_at = now(), rebook_needed = false
    where id = c.id;
    perform public.notify(c.creator_id, 'visit_confirmed', c.id);
  else
    update public.collabs
    set status = 'no_show', ended_at = now(), ended_by = 'restaurant', end_reason = 'no_show',
        close_reason = clean_note, stopped_step = 1, no_fault = false, rebook_needed = false
    where id = c.id;
    perform public.notify(c.creator_id, 'marked_no_show', c.id);
    perform public.notify_admins('marked_no_show', c.id);
  end if;
end;
$$;

revoke execute on function public.confirm_visit(uuid, boolean, text) from public, anon;
grant execute on function public.confirm_visit(uuid, boolean, text) to authenticated;

-- Case 7: the creator missed the visit; the restaurant gives them another day, once. The
-- creator picks it (reschedule_visit). last_day extends the window if it has run out.
create or replace function public.give_another_day(collab uuid, last_day date default null)
returns void
language plpgsql
security definer
set search_path = ''
set timezone = 'Pacific/Honolulu'
as $$
declare
  c public.collabs;
  window_end date;
begin
  select * into c from public.collabs
  where id = collab and restaurant_id = (select auth.uid()) for update;
  if c is null then raise exception 'Collab not found.'; end if;
  if c.status <> 'booked' or c.rebook_needed or current_date < c.visit_date then
    raise exception 'This collab isn''t waiting on a missed visit.';
  end if;
  if c.another_day_given then
    raise exception 'You''ve already given them another day once.';
  end if;
  window_end := greatest(c.visit_window_end, coalesce(last_day, c.visit_window_end));
  if window_end < current_date then
    raise exception 'Pick the last day they can come in, from today on.';
  end if;

  update public.collabs
  set another_day_given = true, rebook_needed = true,
      visit_window_end = window_end,
      delivery_deadline = greatest(
        delivery_deadline, window_end + (delivery_deadline - visit_window_end)
      )
  where id = c.id;
  perform public.notify(c.creator_id, 'visit_missed', c.id);
end;
$$;

revoke execute on function public.give_another_day(uuid, date) from public, anon;
grant execute on function public.give_another_day(uuid, date) to authenticated;

-- Same as 0022, plus picking the new day after a missed visit clears the rebook.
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
  if not public.restaurant_open_on(c.restaurant_id, new_visit_date) then
    raise exception 'The restaurant is closed that day. Pick another day.';
  end if;
  if new_visit_date = c.visit_date and not c.rebook_needed then
    raise exception 'That''s already your visit day.';
  end if;

  update public.collabs set visit_date = new_visit_date, rebook_needed = false where id = c.id;
  perform public.notify(c.restaurant_id, 'visit_rescheduled', c.id);
end;
$$;

-- Same as 0044, except a visit waiting to be rebooked has nothing for the restaurant to
-- confirm yet.
create or replace function public.enforce_restaurant_deadlines()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.collabs;
begin
  -- Visit not confirmed within 3 days after the visit date. The collab stays open so
  -- they can still confirm; the miss is recorded once.
  for c in
    select * from public.collabs
    where status = 'booked' and visit_date < current_date - 3 and not rebook_needed
      and not exists (
        select 1 from public.missed_deadlines m
        where m.collab_id = collabs.id and m.kind = 'late_visit_confirm'
      )
  loop
    insert into public.missed_deadlines (collab_id, user_id, kind)
    values (c.id, c.restaurant_id, 'late_visit_confirm') on conflict do nothing;
    perform public.notify(c.restaurant_id, 'visit_confirm_missed', c.id);
  end loop;

  -- Video not reviewed within 7 days: approve it so the creator isn't left waiting.
  -- That's a success, so it costs nobody anything.
  for c in
    select * from public.collabs
    where status = 'delivered' and delivered_at < now() - interval '7 days'
    for update skip locked
  loop
    update public.collabs set status = 'approved', approved_at = now(), ended_at = now()
    where id = c.id;
    perform public.notify(c.creator_id, 'video_approved', c.id);
    perform public.notify(c.restaurant_id, 'video_auto_approved', c.id);
  end loop;
end;
$$;

-- The creator disputes a no-show, within 7 days. It goes to admins.
create or replace function public.dispute_no_show(collab uuid, reason text, note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.collabs;
  clean_note text := nullif(btrim(note), '');
begin
  select * into c from public.collabs
  where id = collab and creator_id = (select auth.uid()) for update;
  if c is null then raise exception 'Collab not found.'; end if;
  if c.status <> 'no_show' then raise exception 'This collab isn''t marked as a no-show.'; end if;
  if coalesce(c.ended_at, now()) < now() - interval '7 days' then
    raise exception 'No-shows can be disputed for 7 days.';
  end if;
  if exists (select 1 from public.collab_reviews r where r.collab_id = c.id) then
    raise exception 'You''ve already disputed this no-show.';
  end if;
  perform public.check_end_reason('no_show_dispute', reason, note, true);
  if char_length(clean_note) > 1000 then
    raise exception 'Keep the note under 1,000 characters.';
  end if;

  insert into public.collab_reviews (collab_id, kind, dispute_reason, dispute_note)
  values (c.id, 'no_show_dispute', reason, clean_note);
  perform public.notify(c.restaurant_id, 'no_show_disputed', c.id);
  perform public.notify_admins('review_needed', c.id);
end;
$$;

revoke execute on function public.dispute_no_show(uuid, text, text) from public, anon;
grant execute on function public.dispute_no_show(uuid, text, text) to authenticated;

-- Same as 0044, plus no-show disputes: 'creator' upholds the no-show (its 0.5 stays as the
-- missed deadline it already is), 'restaurant' overturns it (the creator's no-show is
-- removed and the restaurant loses 0.5), 'none' overturns it without a penalty.
create or replace function public.admin_rule_review(collab uuid, penalty text, note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.collabs;
  review public.collab_reviews;
begin
  if not public.is_admin() then raise exception 'Only admins can decide a review.'; end if;
  if penalty is null or penalty not in ('none', 'creator', 'restaurant') then
    raise exception 'Choose no penalty, the creator or the restaurant.';
  end if;
  select * into c from public.collabs where id = collab;
  if c is null then raise exception 'Collab not found.'; end if;
  select * into review from public.collab_reviews where collab_id = c.id;
  if review is null then raise exception 'This collab has nothing to review.'; end if;

  update public.collab_reviews
  set status = 'ruled', penalty_to = nullif(penalty, 'none'), automatic = false,
      note = nullif(btrim(admin_rule_review.note), ''),
      ruled_by = (select auth.uid()), ruled_at = now()
  where collab_id = c.id;

  if review.kind = 'no_show_dispute' then
    if penalty = 'creator' then
      insert into public.missed_deadlines (collab_id, user_id, kind)
      values (c.id, c.creator_id, 'no_show') on conflict do nothing;
    else
      delete from public.missed_deadlines
      where collab_id = c.id and missed_deadlines.kind = 'no_show';
    end if;
  end if;

  perform public.notify(c.creator_id, 'review_ruled', c.id);
  perform public.notify(c.restaurant_id, 'review_ruled', c.id);
end;
$$;

-- Same as 0044, except an upheld no-show dispute doesn't count twice: the no-show is
-- already a missed deadline.
create or replace function public.user_score(target uuid)
returns table (
  average numeric,
  ratings integer,
  missed integer,
  review_penalties integer,
  extra_closes integer,
  score numeric
)
language sql
stable
security definer
set search_path = ''
as $$
  with r as (
    select avg(stars)::numeric as average, count(*)::integer as ratings
    from public.collab_ratings
    where ratee_id = target and public.ratings_revealed(collab_id)
  ), m as (
    select count(*)::integer as missed from public.missed_deadlines where user_id = target
  ), p as (
    select count(*)::integer as review_penalties
    from public.collab_reviews cr
    join public.collabs c on c.id = cr.collab_id
    where cr.status = 'ruled'
      and not (cr.kind = 'no_show_dispute' and cr.penalty_to = 'creator')
      and ((cr.penalty_to = 'creator' and c.creator_id = target)
        or (cr.penalty_to = 'restaurant' and c.restaurant_id = target))
  ), x as (
    select greatest(0, public.recent_closes(target) - 1)::integer as extra_closes
  )
  select
    round(r.average, 1),
    r.ratings,
    m.missed,
    p.review_penalties,
    x.extra_closes,
    case
      when r.ratings = 0 and m.missed = 0 and p.review_penalties = 0 and x.extra_closes = 0
        then null
      else round(greatest(
        1.0,
        coalesce(r.average, 5.0) - 0.5 * m.missed - 0.5 * p.review_penalties
          - 0.25 * x.extra_closes
      ), 1)
    end
  from r, m, p, x;
$$;

-- 4. Waiting offers ---------------------------------------------------------------------

-- Cases 1 and 17: the creator declines every offer still waiting, with one reason.
-- Returns how many were declined.
create or replace function public.decline_waiting_offers(reason text default 'not_taking_collabs')
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  target record;
  declined integer := 0;
begin
  perform public.check_end_reason('decline_offer', reason, null, true);
  for target in
    update public.collabs
    set status = 'declined', ended_at = now(), ended_by = 'creator',
        end_reason = decline_waiting_offers.reason, stopped_step = 0, no_fault = true
    where creator_id = me and status = 'offered'
    returning id, restaurant_id
  loop
    perform public.notify(target.restaurant_id, 'offer_declined', target.id);
    declined := declined + 1;
  end loop;
  return declined;
end;
$$;

revoke execute on function public.decline_waiting_offers(text) from public, anon;
grant execute on function public.decline_waiting_offers(text) to authenticated;
