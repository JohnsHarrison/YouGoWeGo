-- How collabs end, stage 2: suggested solutions (docs/collab-endings.md, version 1.0).
--
-- 1. collab_requests: one side asks the other for a change instead of ending the collab:
--    new visit dates (creator, case 4), proposed visit dates (restaurant, cases 5 and 6),
--    more time (creator, case 8), a second visit to film again (creator, case 8) and a comp
--    swap (restaurant, case 5 and 18; the creator reviews it, Part 4). One open request per
--    collab. If it's refused and the asker then ends the collab, admins decide the penalty.
-- 2. Offer replies (case 1): a declined offer can carry what the creator would rather have
--    (dishes, a bigger comp, other dates or other terms), and creators can read the menu
--    of a restaurant that sent them an offer, without any of its costs.
-- 3. Edit and resend (case 2): a new offer can replace an open one in one step.
-- 4. Give one more chance (case 11): a second, final revision.
-- 5. Deliver what I can (case 8): a video can carry a note from the creator.
-- 6. Allergy changes (case 18): editing a dish's ingredients or allergens updates open
--    offers and booked visits that include it, and tells the creator.
--
-- Safe to run again: every step checks before it acts.

-- 1. Columns ----------------------------------------------------------------------

alter table public.collabs
  add column if not exists decline_reply jsonb,
  add column if not exists second_visit_date date;

alter table public.videos
  add column if not exists creator_note text check (char_length(creator_note) <= 1000);

alter table public.collab_reviews
  add column if not exists after_refusal boolean not null default false;

-- "Withdraw: the comp changed" (Part 4) is a creator reason with no penalty.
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
    else array[]::text[]
  end);
$$;

-- 2. Comp snapshots ---------------------------------------------------------------

-- The creator's copy of a comp list, as on an offer. Now names the menu dish, so a booked
-- collab can be matched to the dish when the restaurant edits its menu (case 18).
create or replace function public.comp_list_snapshot(menu uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_agg(
           jsonb_build_object(
             'menu_item_id', i.menu_item_id,
             'name', i.name,
             'variant', i.variant_label,
             'retail_value_cents', i.retail_value_cents,
             'quantity', i.quantity,
             'ingredients', i.ingredients,
             'allergens', to_jsonb(i.allergens),
             'allergy_notes', i.allergy_notes,
             'badges', to_jsonb(i.badges),
             'photo_path', i.photo_path
           )
           order by i.position, i.name
         )
  from public.comp_menu_items i
  where i.menu_id = menu;
$$;

revoke execute on function public.comp_list_snapshot(uuid) from public, anon, authenticated;

create or replace function public.snapshot_comp_items()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  items jsonb;
begin
  if new.comp_menu_id is null then return new; end if;
  items := public.comp_list_snapshot(new.comp_menu_id);
  if items is not null then new.comp_items := items; end if;
  return new;
end;
$$;

-- 3. Requests ---------------------------------------------------------------------

create table if not exists public.collab_requests (
  id uuid primary key default gen_random_uuid(),
  collab_id uuid not null references public.collabs (id) on delete cascade,
  kind text not null
    check (kind in ('new_dates', 'propose_dates', 'more_time', 'film_again', 'swap_comp')),
  from_side text not null check (from_side in ('creator', 'restaurant')),
  status text not null default 'pending'
    check (status in ('pending', 'accepted', 'declined', 'withdrawn')),
  -- The ending reason that led to the request, if any.
  reason text check (char_length(reason) <= 40),
  note text check (char_length(note) <= 1000),
  -- new_dates: the creator's new visit day. film_again: the second visit day.
  proposed_date date,
  -- propose_dates: the days the restaurant can host instead.
  proposed_start date,
  proposed_end date,
  -- more_time: the new delivery deadline.
  proposed_deadline date,
  -- swap_comp: the replacement comp, as the creator would see it (no costs).
  comp_menu_id uuid references public.comp_menus (id) on delete set null,
  comp_menu_name text,
  comp_notes text,
  comp_items jsonb,
  comp_total_cents integer,
  created_at timestamptz not null default now(),
  answered_at timestamptz,
  -- The asker saw the refusal and chose to keep going.
  acknowledged_at timestamptz,
  check (proposed_end is null or proposed_end >= proposed_start)
);

create index if not exists collab_requests_collab_id_idx on public.collab_requests (collab_id);
create unique index if not exists collab_requests_one_pending_idx
  on public.collab_requests (collab_id) where status = 'pending';

alter table public.collab_requests enable row level security;

drop policy if exists "Collab parties read requests" on public.collab_requests;
create policy "Collab parties read requests" on public.collab_requests
  for select to authenticated
  using (public.is_admin() or public.is_collab_party(collab_id));

grant select on public.collab_requests to authenticated;

-- Ask the other side for a change. Returns the request's id.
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
    'change_requested', c.id
  );
  return request_id;
end;
$$;

revoke execute on function public.request_change(uuid, text, text, text, date, date, date, date, uuid)
  from public, anon;
grant execute on function public.request_change(uuid, text, text, text, date, date, date, date, uuid)
  to authenticated;

-- The other side answers. chosen_date is the day the creator picks from proposed dates.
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
    return;
  end if;

  if r.kind = 'new_dates' then
    if c.status <> 'booked' then raise exception 'This request no longer applies.'; end if;
    if r.proposed_date < current_date then
      raise exception 'That day has passed. Say no, and they can ask for another.';
    end if;
    -- The window grows to the new day, and the deadline keeps the same gap after it.
    update public.collabs
    set visit_date = r.proposed_date,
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
    set visit_date = chosen_date,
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
  end if;

  update public.collab_requests set status = 'accepted', answered_at = now() where id = r.id;
  perform public.notify(asker, 'request_accepted', c.id);
end;
$$;

revoke execute on function public.answer_request(uuid, boolean, date) from public, anon;
grant execute on function public.answer_request(uuid, boolean, date) to authenticated;

-- The asker takes a request back before it's answered.
create or replace function public.withdraw_request(request uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  r public.collab_requests;
  c public.collabs;
  asker uuid;
begin
  select * into r from public.collab_requests where id = request for update;
  if r is null then raise exception 'Request not found.'; end if;
  select * into c from public.collabs where id = r.collab_id;
  -- (Worked out first: an IF condition ends at the first THEN, so it can't hold a CASE.)
  asker := case r.from_side when 'creator' then c.creator_id else c.restaurant_id end;
  if me is distinct from asker then
    raise exception 'Request not found.';
  end if;
  if r.status <> 'pending' then raise exception 'This request has already been answered.'; end if;
  update public.collab_requests set status = 'withdrawn', answered_at = now() where id = r.id;
end;
$$;

revoke execute on function public.withdraw_request(uuid) from public, anon;
grant execute on function public.withdraw_request(uuid) to authenticated;

-- The asker saw the refusal and keeps going on the original terms.
create or replace function public.acknowledge_request(request uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  r public.collab_requests;
  c public.collabs;
  asker uuid;
begin
  select * into r from public.collab_requests where id = request for update;
  if r is null then raise exception 'Request not found.'; end if;
  select * into c from public.collabs where id = r.collab_id;
  -- (Worked out first: an IF condition ends at the first THEN, so it can't hold a CASE.)
  asker := case r.from_side when 'creator' then c.creator_id else c.restaurant_id end;
  if me is distinct from asker then
    raise exception 'Request not found.';
  end if;
  update public.collab_requests set acknowledged_at = coalesce(acknowledged_at, now())
  where id = r.id;
end;
$$;

revoke execute on function public.acknowledge_request(uuid) from public, anon;
grant execute on function public.acknowledge_request(uuid) to authenticated;

-- A request stops applying once the collab moves on (e.g. the visit happened).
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
    );
  return null;
end;
$$;

revoke execute on function public.collabs_withdraw_stale_requests() from public, anon, authenticated;

drop trigger if exists collabs_withdraw_stale_requests on public.collabs;
create trigger collabs_withdraw_stale_requests
  after update of status on public.collabs
  for each row
  when (old.status is distinct from new.status)
  execute function public.collabs_withdraw_stale_requests();

-- 4. Endings after a refused request ------------------------------------------------

-- Same as 0044, plus:
--  * If the other side refused this person's request, admins decide the penalty (the
--    review is marked after_refusal), even where it's normally automatic (case 8).
--  * "The comp changed" (Part 4): the creator withdraws from a pending comp swap. Grey, no
--    penalty, no review.
create or replace function public.cancel_collab(collab uuid, reason text default null, note text default null)
returns void
language plpgsql
security definer
set search_path = ''
set timezone = 'Pacific/Honolulu'
as $$
declare
  me uuid := (select auth.uid());
  c public.collabs;
  kind text;
  safety boolean := coalesce(reason, '') like 'safety_%';
  step smallint;
  other uuid;
  my_side text;
  refused boolean;
  comp_changed boolean := reason = 'comp_changed';
  kind_of_note text := nullif(btrim(note), '');
begin
  select * into c from public.collabs
  where id = collab and me in (restaurant_id, creator_id) for update;
  if c is null then raise exception 'Collab not found.'; end if;

  if c.status = 'offered' and me = c.restaurant_id then
    kind := 'withdraw_offer'; step := 0;
  elsif c.status = 'booked' and me = c.creator_id then
    kind := 'creator_before_visit'; step := 1;
  elsif c.status = 'booked' and me = c.restaurant_id then
    kind := 'restaurant_before_visit'; step := 1;
  elsif c.status in ('visited', 'revision_requested') and me = c.creator_id then
    kind := 'creator_after_visit'; step := 2;
  else
    raise exception 'This collab can''t be ended this way now.';
  end if;

  perform public.check_end_reason(kind, reason, note, kind <> 'withdraw_offer');
  my_side := case when me = c.creator_id then 'creator' else 'restaurant' end;
  other := case when me = c.creator_id then c.restaurant_id else c.creator_id end;

  if comp_changed then
    if not exists (
      select 1 from public.collab_requests r
      where r.collab_id = c.id and r.kind = 'swap_comp' and r.status = 'pending'
    ) then
      raise exception 'The restaurant hasn''t asked to change the comp.';
    end if;
    update public.collab_requests r set status = 'declined', answered_at = now()
    where r.collab_id = c.id and r.kind = 'swap_comp' and r.status = 'pending';
  end if;

  refused := exists (
    select 1 from public.collab_requests r
    where r.collab_id = c.id and r.from_side = my_side and r.status = 'declined'
  );

  update public.collabs
  set status = 'cancelled', ended_at = now(),
      ended_by = my_side,
      end_reason = reason,
      -- A safety note is only for admins, so it isn't shown on the collab.
      close_reason = case when safety then null else kind_of_note end,
      stopped_step = step,
      no_fault = kind = 'withdraw_offer' or comp_changed
  where id = c.id;

  if safety then
    insert into public.safety_reports (collab_id, reporter_id, reason, note)
    values (c.id, me, reason, kind_of_note);
    perform public.notify_admins('safety_report', c.id);
  end if;

  if kind = 'withdraw_offer' then
    perform public.notify(other, 'offer_withdrawn', c.id);
  elsif comp_changed then
    perform public.notify(other, 'creator_withdrew', c.id);
  elsif kind = 'creator_before_visit' then
    perform public.open_collab_review(c.id, 'creator_withdrew', safety);
    perform public.notify(other, 'creator_withdrew', c.id);
    perform public.notify_admins('review_needed', c.id);
  elsif kind = 'restaurant_before_visit' then
    perform public.open_collab_review(
      c.id, 'restaurant_cancelled', safety or c.visit_date <= current_date
    );
    perform public.notify(other, 'restaurant_cancelled', c.id);
    perform public.notify_admins('review_needed', c.id);
  else
    -- After the visit the creator loses 0.5 automatically, unless it's a safety report or
    -- the restaurant refused the creator's request first.
    perform public.open_collab_review(
      c.id, 'creator_withdrew_after_visit', safety,
      case when safety or refused then null else 'creator' end
    );
    perform public.notify(other, 'creator_withdrew', c.id);
    if safety or refused then perform public.notify_admins('review_needed', c.id); end if;
  end if;

  if refused then
    update public.collab_reviews set after_refusal = true where collab_id = c.id;
  end if;
end;
$$;

revoke execute on function public.cancel_collab(uuid, text, text) from public, anon;
grant execute on function public.cancel_collab(uuid, text, text) to authenticated;

-- 5. Offer replies (case 1) ----------------------------------------------------------

-- What the creator would rather have, sent with the decline:
--   {"type": "dishes", "dishes": ["Miso ramen", ...]}  (reason wrong_food)
--   {"type": "bigger_comp"}                            (reason comp_too_small, note required)
--   {"type": "dates", "start": "2027-01-04", "end": "2027-01-10"} (reason dates_dont_work)
--   {"type": "terms"}                                  (reason terms, note required)
drop function if exists public.decline_offer(uuid, text, text);

create or replace function public.decline_offer(
  collab uuid,
  reason text default null,
  note text default null,
  reply jsonb default null
)
returns void
language plpgsql
security definer
set search_path = ''
set timezone = 'Pacific/Honolulu'
as $$
declare
  c public.collabs;
  reply_type text := reply->>'type';
  clean_reply jsonb;
  dishes jsonb;
  first_day date;
  last_day date;
begin
  select * into c from public.collabs
  where id = collab and creator_id = (select auth.uid()) for update;
  if c is null then raise exception 'Collab not found.'; end if;
  if c.status <> 'offered' then raise exception 'This offer is no longer open.'; end if;
  perform public.check_end_reason('decline_offer', reason, note, false);

  if reply is not null then
    if reply_type = 'dishes' and reason = 'wrong_food' then
      select jsonb_agg(left(btrim(d), 200)) into dishes
      from jsonb_array_elements_text(
        case when jsonb_typeof(reply->'dishes') = 'array' then reply->'dishes' else '[]' end
      ) d
      where btrim(d) <> '';
      if dishes is null then raise exception 'Pick at least one dish.'; end if;
      if jsonb_array_length(dishes) > 20 then raise exception 'Pick up to 20 dishes.'; end if;
      clean_reply := jsonb_build_object('type', 'dishes', 'dishes', dishes);
    elsif reply_type = 'dates' and reason = 'dates_dont_work' then
      begin
        first_day := (reply->>'start')::date;
        last_day := (reply->>'end')::date;
      exception when others then
        raise exception 'Pick the dates you''re free.';
      end;
      if first_day is null or last_day is null or first_day < current_date or last_day < first_day then
        raise exception 'Pick the dates you''re free, from today on.';
      end if;
      clean_reply := jsonb_build_object('type', 'dates', 'start', first_day, 'end', last_day);
    elsif (reply_type = 'bigger_comp' and reason = 'comp_too_small')
       or (reply_type = 'terms' and reason = 'terms') then
      if coalesce(btrim(note), '') = '' then
        raise exception 'Add a note saying what you''d need.';
      end if;
      clean_reply := jsonb_build_object('type', reply_type);
    else
      raise exception 'That reply doesn''t match the reason.';
    end if;
  end if;

  update public.collabs
  set status = 'declined', ended_at = now(), ended_by = 'creator', end_reason = reason,
      close_reason = nullif(btrim(note), ''), stopped_step = 0, no_fault = true,
      decline_reply = clean_reply
  where id = c.id;
  perform public.notify(c.restaurant_id, 'offer_declined', c.id);
end;
$$;

revoke execute on function public.decline_offer(uuid, text, text, jsonb) from public, anon;
grant execute on function public.decline_offer(uuid, text, text, jsonb) to authenticated;

-- The menu of a restaurant that sent this creator an offer, for picking other dishes.
-- Public details only: never cost, use-by or on-camera.
create or replace function public.collab_menu(collab uuid)
returns table (
  id uuid,
  name text,
  price_cents integer,
  ingredients text,
  allergens text[],
  allergy_notes text,
  badges text[],
  photo_path text,
  variants jsonb
)
language sql
stable
security definer
set search_path = ''
as $$
  select d.id, d.name, d.price_cents, d.ingredients, d.allergens, d.allergy_notes, d.badges,
         d.photo_path,
         coalesce(
           (select jsonb_agg(jsonb_build_object('label', v.label, 'price_cents', v.price_cents)
                             order by v.position)
            from public.menu_item_variants v where v.menu_item_id = d.id),
           '[]'::jsonb
         )
  from public.collabs c
  join public.menu_items d on d.restaurant_id = c.restaurant_id
  where c.id = collab and c.creator_id = (select auth.uid())
  order by d.name;
$$;

revoke execute on function public.collab_menu(uuid) from public, anon;
grant execute on function public.collab_menu(uuid) to authenticated;

-- 6. Edit and resend (case 2) --------------------------------------------------------

-- Same as 0036, plus `replaces`: an open offer to the same creator that this one replaces.
-- It's withdrawn ("I want to change the comp list or dates") in the same step.
drop function if exists public.send_offer_to_creator(uuid, uuid, date, date, date, integer, text, boolean);

create or replace function public.send_offer_to_creator(
  creator uuid,
  menu uuid,
  window_start date,
  window_end date,
  deadline date,
  accepted_terms_version integer,
  collab_terms text default null,
  over_budget_ok boolean default false,
  replaces uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
set timezone = 'Pacific/Honolulu'
as $$
declare
  me uuid := (select auth.uid());
  p public.pairs;
  m public.comp_menus;
  min_followers integer;
  followers bigint;
  budget integer;
  used integer;
  over_cents integer;
  offer_cost integer;
  missing integer;
  items jsonb;
  total integer;
  collab_id uuid;
  requirements text := nullif(btrim(send_offer_to_creator.collab_terms), '');
begin
  if not exists (select 1 from public.profiles where id = me and role = 'restaurant') then
    raise exception 'Only restaurants can send offers.';
  end if;
  if not public.is_approved_user(me) then raise exception 'Your account must be approved first.'; end if;
  if not exists (select 1 from public.profiles where id = creator and role = 'creator')
     or not public.is_approved_user(creator) then
    raise exception 'That creator isn''t available.';
  end if;
  if public.declined_work_again(me, creator) is not null then
    raise exception 'You can''t send an offer to this creator.';
  end if;
  if coalesce((select cp.weekly_availability from public.creator_profiles cp where cp.user_id = creator), '{}'::jsonb) = '{}'::jsonb then
    raise exception 'This creator hasn''t set their availability yet, so they can''t get offers.';
  end if;
  if not coalesce((select cp.accepting_offers from public.creator_profiles cp where cp.user_id = creator), true) then
    raise exception 'This creator isn''t accepting offers right now.';
  end if;

  select * into p from public.pairs where restaurant_id = me and creator_id = creator;

  -- Without an admin pairing, the creator has to meet the restaurant's minimum audience.
  if p is null then
    select min_audience into min_followers from public.restaurant_profiles where user_id = me;
    if coalesce(min_followers, 0) > 0 then
      select coalesce(sum(follower_count), 0) into followers
      from public.creator_platforms where creator_id = creator;
      if followers < min_followers then
        raise exception 'This creator has fewer followers than your minimum audience.';
      end if;
    end if;
  end if;

  select * into m from public.comp_menus where id = menu and restaurant_id = me and archived_at is null;
  if m is null then raise exception 'Pick one of your comp lists.'; end if;

  select jsonb_agg(jsonb_build_object('name', i.name, 'retail_value_cents', i.retail_value_cents,
                                      'quantity', i.quantity)
                   order by i.position, i.name),
         coalesce(sum(i.retail_value_cents * i.quantity), 0)
  into items, total
  from public.comp_menu_items i where i.menu_id = m.id;
  if items is null then raise exception 'That comp list has no items.'; end if;

  if window_start < current_date then raise exception 'The visit window can''t start in the past.'; end if;
  if window_end < window_start then raise exception 'The visit window ends before it starts.'; end if;
  if deadline < window_end then raise exception 'The delivery deadline must be after the visit window.'; end if;

  if length(requirements) > 2000 then
    raise exception 'Keep your collab terms under 2,000 characters.';
  end if;

  if accepted_terms_version is distinct from (select max(version) from public.content_terms) then
    raise exception 'The content terms have changed. Review the latest version.';
  end if;

  -- Edit and resend: the old offer is withdrawn first, so it doesn't block this one or
  -- count toward the budget.
  if replaces is not null then
    update public.collabs
    set status = 'cancelled', ended_at = now(), ended_by = 'restaurant',
        end_reason = 'change_offer', stopped_step = 0, no_fault = true
    where id = replaces and restaurant_id = me and creator_id = creator and status = 'offered';
    if not found then
      raise exception 'The offer you''re replacing is no longer open.';
    end if;
  end if;

  if exists (
    select 1 from public.collabs
    where restaurant_id = me and creator_id = creator
      and status in ('offered', 'booked', 'visited', 'delivered', 'revision_requested')
  ) then
    raise exception 'You already have an open collab with this creator.';
  end if;

  -- Budget: this offer's cost plus what's used this month, against the monthly budget.
  select c.cost_cents, c.missing into offer_cost, missing from public.comp_list_cost(m.id, me) c;
  select b.monthly_budget_cents into budget from public.restaurant_budgets b where b.restaurant_id = me;
  if budget is not null then
    used := public.budget_used_cents(me);
    over_cents := used + offer_cost - budget;
    if over_cents > 0 and not over_budget_ok then
      raise exception 'This offer costs % to make, which puts you % over your monthly budget of %.',
        '$' || to_char(offer_cost / 100.0, 'FM999,999,990.00'),
        '$' || to_char(over_cents / 100.0, 'FM999,999,990.00'),
        '$' || to_char(budget / 100.0, 'FM999,999,990.00')
        using hint = 'over_budget';
    end if;
  end if;

  -- comp_items is rebuilt with full item details by the snapshot trigger (0010, 0035).
  insert into public.collabs (
    pair_id, restaurant_id, creator_id, tier, comp_menu_id, comp_menu_name, comp_notes, comp_items,
    comp_total_cents, visit_window_start, visit_window_end, delivery_deadline, terms_version,
    collab_terms
  ) values (
    p.id, me, creator, coalesce(p.tier, 1), m.id, m.name, m.notes, items,
    total, window_start, window_end, deadline, accepted_terms_version,
    requirements
  )
  returning id into collab_id;

  insert into public.collab_costs (
    collab_id, restaurant_id, cost_cents, items_missing_cost, over_budget_cents, budget_cents
  ) values (
    collab_id, me, offer_cost, missing,
    case when over_cents > 0 then over_cents end,
    case when over_cents > 0 then budget end
  );

  insert into public.collab_terms_acceptances (collab_id, user_id, terms_version)
  values (collab_id, me, accepted_terms_version);

  perform public.notify(creator, 'offer_received', collab_id);
  return collab_id;
end;
$$;

revoke execute on function public.send_offer_to_creator(uuid, uuid, date, date, date, integer, text, boolean, uuid)
  from public, anon;
grant execute on function public.send_offer_to_creator(uuid, uuid, date, date, date, integer, text, boolean, uuid)
  to authenticated;

-- 7. Give one more chance (case 11) --------------------------------------------------

-- Same as 0044, plus 'extra_revision': after declining the revised video, the restaurant
-- can ask for one final version (with a reason and a note) instead of closing.
create or replace function public.review_video(
  collab uuid,
  decision text,
  note text default null,
  reason text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.collabs;
begin
  select * into c from public.collabs
  where id = collab and restaurant_id = (select auth.uid()) for update;
  if c is null then raise exception 'Collab not found.'; end if;
  if c.status <> 'delivered' then raise exception 'There is no video waiting for review.'; end if;

  if decision = 'approve' then
    update public.collabs set status = 'approved', approved_at = now(), ended_at = now()
    where id = c.id;
    perform public.notify(c.creator_id, 'video_approved', c.id);
  elsif decision = 'revise' then
    if c.revision_count >= 1 then raise exception 'The one revision has already been used.'; end if;
    if coalesce(trim(note), '') = '' then raise exception 'Add a note saying what to change.'; end if;
    update public.collabs
    set status = 'revision_requested', revision_count = revision_count + 1, revision_note = note
    where id = c.id;
    perform public.notify(c.creator_id, 'revision_requested', c.id);
  elsif decision = 'extra_revision' then
    if c.revision_count <> 1 then
      raise exception 'One more chance is only for the revised video.';
    end if;
    if reason is null then raise exception 'Pick why you''re declining the video.'; end if;
    perform public.check_end_reason('close', reason, note, true);
    if coalesce(trim(note), '') = '' then
      raise exception 'Add a note saying what to change in the final version.';
    end if;
    update public.collabs
    set status = 'revision_requested', revision_count = 2, revision_note = note
    where id = c.id;
    perform public.notify(c.creator_id, 'revision_requested', c.id);
  elsif decision = 'close' then
    if c.revision_count < 1 then raise exception 'Request a revision before closing.'; end if;
    if reason is null then raise exception 'Pick why you''re declining the video.'; end if;
    perform public.check_end_reason('close', reason, note, true);
    update public.collabs
    set status = 'closed', end_reason = reason, close_reason = nullif(trim(note), ''),
        ended_at = now(), ended_by = 'restaurant', stopped_step = 3, no_fault = false
    where id = c.id;
    perform public.open_collab_review(c.id, 'close');
    perform public.notify(c.creator_id, 'collab_closed', c.id);
    perform public.notify_admins('collab_closed', c.id);
    if public.recent_closes(c.restaurant_id) = 2 then
      perform public.notify_admins('restaurant_closes_often', c.id);
    end if;
  else
    raise exception 'Unknown decision.';
  end if;
end;
$$;

-- 8. Deliver what I can (case 8) ----------------------------------------------------

-- Same as 0001, plus an optional note from the creator, e.g. what they couldn't change.
drop function if exists public.submit_video(uuid, text, text, bigint, text);

create or replace function public.submit_video(
  collab uuid,
  path text,
  original_file_name text default null,
  file_size_bytes bigint default null,
  file_mime_type text default null,
  note text default null
)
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
  if c.status not in ('visited', 'revision_requested') then
    raise exception 'This collab isn''t waiting on a video.';
  end if;
  if char_length(clean_note) > 1000 then
    raise exception 'Keep the note under 1,000 characters.';
  end if;
  if split_part(path, '/', 1) <> c.id::text
     or not exists (select 1 from storage.objects where bucket_id = 'collab-videos' and name = path) then
    raise exception 'Upload not found. Try uploading again.';
  end if;

  insert into public.videos (collab_id, version, storage_path, file_name, size_bytes, mime_type,
                             creator_note)
  values (
    c.id,
    (select coalesce(max(version), 0) + 1 from public.videos where collab_id = c.id),
    path, original_file_name, file_size_bytes, file_mime_type, clean_note
  );
  update public.collabs set status = 'delivered', delivered_at = now() where id = c.id;
  perform public.notify(c.restaurant_id, 'video_delivered', c.id);
end;
$$;

revoke execute on function public.submit_video(uuid, text, text, bigint, text, text) from public, anon;
grant execute on function public.submit_video(uuid, text, text, bigint, text, text) to authenticated;

-- 9. Allergy changes (case 18) -------------------------------------------------------

-- Editing a dish's ingredients or allergens updates the copy on open offers and booked
-- visits that include it, for the creator's safety, and tells the creator. Older offers
-- don't name the dish, so they're matched by its name.
create or replace function public.menu_items_update_open_collabs()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  target record;
begin
  if new.ingredients is not distinct from old.ingredients
     and new.allergens is not distinct from old.allergens
     and new.allergy_notes is not distinct from old.allergy_notes then
    return null;
  end if;

  for target in
    update public.collabs c
    set comp_items = (
      select jsonb_agg(
               case
                 when (t.i->>'menu_item_id') = new.id::text
                   or (t.i->>'menu_item_id' is null
                       and lower(btrim(t.i->>'name')) = lower(btrim(old.name)))
                 then t.i || jsonb_build_object(
                   'ingredients', new.ingredients,
                   'allergens', to_jsonb(new.allergens),
                   'allergy_notes', new.allergy_notes
                 )
                 else t.i
               end
               order by t.ord
             )
      from jsonb_array_elements(c.comp_items) with ordinality as t(i, ord)
    )
    where c.restaurant_id = new.restaurant_id
      and c.status in ('offered', 'booked')
      and jsonb_typeof(c.comp_items) = 'array'
      and exists (
        select 1 from jsonb_array_elements(c.comp_items) as x(i)
        where (x.i->>'menu_item_id') = new.id::text
           or (x.i->>'menu_item_id' is null
               and lower(btrim(x.i->>'name')) = lower(btrim(old.name)))
      )
    returning c.id, c.creator_id
  loop
    perform public.notify(target.creator_id, 'allergy_updated', target.id);
  end loop;
  return null;
end;
$$;

revoke execute on function public.menu_items_update_open_collabs() from public, anon, authenticated;

drop trigger if exists menu_items_update_open_collabs on public.menu_items;
create trigger menu_items_update_open_collabs
  after update of ingredients, allergens, allergy_notes on public.menu_items
  for each row execute function public.menu_items_update_open_collabs();
