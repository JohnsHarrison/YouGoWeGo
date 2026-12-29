-- How collabs end, stage 4 (docs/collab-endings.md, version 1.0):
--
-- 1. Reminders, sent once each by an hourly job: an offer expiring in 2 days (case 3), the
--    video due tomorrow and overdue (case 9), and the restaurant's review due in 2 days and
--    in 1 day (case 12). The same job expires offers nobody answered (case 3): grey, no
--    penalty, and they stop counting toward the budget.
-- 2. Admin account tools (case 15): warn, suspend (open collabs end red, "cancelled by
--    MeGoWeGo"), unsuspend, and turn off a creator's Accepting offers. Suspended accounts
--    see a suspended screen; their name stays readable to people they've worked with.
-- 3. Admin collab tools (case 16): cancel one collab and pick the penalty, suggest a cancel
--    by agreement, or fix its dates.
--
-- Needs 0047 (the 'suspended' status). Safe to run again: every step checks before it acts.

-- 1. Reasons --------------------------------------------------------------------------

-- Same as 0046, plus the admins' reasons for suspending an account or cancelling a collab.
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
    when 'agreed_cancel' then array['scheduling', 'closure', 'personal_emergency',
      'comp_unavailable', 'emergency', 'restaurant_asked', 'creator_asked', 'other']
    when 'no_show_dispute' then array['came_served', 'turned_away', 'date_changed', 'other']
    when 'admin_cancel' then array['dispute', 'safety', 'platform_error', 'other']
    when 'account' then array['policy_violation', 'safety', 'fraud', 'user_request', 'other']
    else array[]::text[]
  end);
$$;

alter table public.collab_reviews drop constraint if exists collab_reviews_kind_check;
alter table public.collab_reviews add constraint collab_reviews_kind_check
  check (kind in (
    'close', 'creator_withdrew', 'restaurant_cancelled', 'creator_withdrew_after_visit',
    'no_show_dispute', 'admin_cancel'
  ));

-- 2. Reminders and expiring offers ---------------------------------------------------

create table if not exists public.reminders_sent (
  collab_id uuid not null references public.collabs (id) on delete cascade,
  kind text not null,
  -- The date it's about (a deadline or delivery day), so a moved deadline gets a new one.
  for_date date not null,
  sent_at timestamptz not null default now(),
  primary key (collab_id, kind, for_date)
);

alter table public.reminders_sent enable row level security;
-- No policies: only the job reads and writes it.

-- An offer nobody answered isn't a missed video deadline (0009 counted every 'expired').
create or replace function public.record_creator_missed_deadlines()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'no_show' then
    insert into public.missed_deadlines (collab_id, user_id, kind)
    values (new.id, new.creator_id, 'no_show') on conflict do nothing;
  elsif new.status = 'expired' and old.status <> 'offered' then
    insert into public.missed_deadlines (collab_id, user_id, kind)
    values (new.id, new.creator_id, 'late_video') on conflict do nothing;
  -- Only the first delivery is held to the deadline; a requested revision isn't.
  elsif new.status = 'delivered' and old.status = 'visited'
        and current_date > new.delivery_deadline then
    insert into public.missed_deadlines (collab_id, user_id, kind)
    values (new.id, new.creator_id, 'late_video') on conflict do nothing;
  end if;
  return new;
end;
$$;

-- Sends each reminder once, and expires unanswered offers. Runs every hour.
create or replace function public.send_collab_reminders()
returns void
language plpgsql
security definer
set search_path = ''
set timezone = 'Pacific/Honolulu'
as $$
declare
  target record;
begin
  -- Case 3: the offer runs out in 2 days.
  for target in
    insert into public.reminders_sent (collab_id, kind, for_date)
    select c.id, 'offer_expiring', c.visit_window_end
    from public.collabs c
    where c.status = 'offered' and c.visit_window_end = current_date + 2
    on conflict do nothing
    returning collab_id
  loop
    perform public.notify(
      (select creator_id from public.collabs where id = target.collab_id),
      'offer_expiring', target.collab_id
    );
  end loop;

  -- Case 3: the visit window passed without an answer. Closed for good, nobody's fault.
  for target in
    update public.collabs
    set status = 'expired', ended_at = now(), ended_by = 'system',
        end_reason = 'offer_expired', stopped_step = 0, no_fault = true
    where status = 'offered' and visit_window_end < current_date
    returning id, creator_id, restaurant_id
  loop
    perform public.notify(target.creator_id, 'offer_expired', target.id);
    perform public.notify(target.restaurant_id, 'offer_expired', target.id);
  end loop;

  -- Case 9: the video is due tomorrow.
  for target in
    insert into public.reminders_sent (collab_id, kind, for_date)
    select c.id, 'video_due_tomorrow', c.delivery_deadline
    from public.collabs c
    where c.status in ('visited', 'revision_requested')
      and c.delivery_deadline = current_date + 1
    on conflict do nothing
    returning collab_id
  loop
    perform public.notify(
      (select creator_id from public.collabs where id = target.collab_id),
      'video_due_tomorrow', target.collab_id
    );
  end loop;

  -- Case 9: the video is overdue.
  for target in
    insert into public.reminders_sent (collab_id, kind, for_date)
    select c.id, 'video_overdue', c.delivery_deadline
    from public.collabs c
    where c.status in ('visited', 'revision_requested')
      and c.delivery_deadline < current_date
    on conflict do nothing
    returning collab_id
  loop
    perform public.notify(
      (select creator_id from public.collabs where id = target.collab_id),
      'video_overdue', target.collab_id
    );
  end loop;

  -- Case 12: the restaurant's 7 days to review end in 2 days, then in 1 day.
  for target in
    insert into public.reminders_sent (collab_id, kind, for_date)
    select c.id,
           case when (c.delivered_at::date + 7) = current_date + 2
                then 'review_due_2_days' else 'review_due_1_day' end,
           c.delivered_at::date
    from public.collabs c
    where c.status = 'delivered'
      and (c.delivered_at::date + 7) in (current_date + 1, current_date + 2)
    on conflict do nothing
    returning collab_id, kind
  loop
    perform public.notify(
      (select restaurant_id from public.collabs where id = target.collab_id),
      target.kind, target.collab_id
    );
  end loop;
end;
$$;

revoke execute on function public.send_collab_reminders() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from cron.job where jobname = 'collab-reminders') then
    perform cron.unschedule('collab-reminders');
  end if;
end;
$$;

select cron.schedule(
  'collab-reminders',
  '30 * * * *',
  $$ select public.send_collab_reminders(); $$
);

-- 3. Account actions (case 15) ---------------------------------------------------------

create table if not exists public.account_actions (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  action text not null check (action in ('warn', 'suspend', 'unsuspend', 'pause_offers')),
  reason text check (char_length(reason) <= 40),
  -- Shown to the user.
  message text check (char_length(message) <= 2000),
  admin_id uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  -- The user dismissed a warning.
  acknowledged_at timestamptz
);

create index if not exists account_actions_user_idx on public.account_actions (user_id, created_at);

alter table public.account_actions enable row level security;

drop policy if exists "Admins and the user read account actions" on public.account_actions;
create policy "Admins and the user read account actions" on public.account_actions
  for select to authenticated
  using (public.is_admin() or user_id = (select auth.uid()));

grant select on public.account_actions to authenticated;

-- Whether the signed-in user has any collab with this person.
create or replace function public.has_collab_with(target uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.collabs c
    where (c.creator_id = target and c.restaurant_id = (select auth.uid()))
       or (c.restaurant_id = target and c.creator_id = (select auth.uid()))
  );
$$;

revoke execute on function public.has_collab_with(uuid) from public, anon;
grant execute on function public.has_collab_with(uuid) to authenticated;

-- A suspended account's name stays readable on collabs with it.
drop policy if exists "Read suspended collab partners" on public.profiles;
create policy "Read suspended collab partners" on public.profiles
  for select to authenticated
  using (approval_status = 'suspended' and public.has_collab_with(id));

-- Shared checks for the account tools.
create or replace function public.admin_target(target uuid)
returns public.profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.profiles;
begin
  if not public.is_admin() then raise exception 'Only admins can do this.'; end if;
  select * into p from public.profiles where id = target for update;
  if p is null or p.deleted_at is not null then raise exception 'Account not found.'; end if;
  if p.role = 'admin' then raise exception 'Admin accounts can''t be changed here.'; end if;
  return p;
end;
$$;

revoke execute on function public.admin_target(uuid) from public, anon, authenticated;

-- Warn instead of suspending: the user sees the message on their home screen.
create or replace function public.admin_warn_user(target uuid, reason text, message text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.profiles := public.admin_target(target);
begin
  perform public.check_end_reason('account', reason, message, true);
  if coalesce(btrim(message), '') = '' then
    raise exception 'Write the warning the user will see.';
  end if;
  insert into public.account_actions (user_id, action, reason, message, admin_id)
  values (p.id, 'warn', reason, btrim(message), (select auth.uid()));
  perform public.notify(p.id, 'account_warned');
end;
$$;

revoke execute on function public.admin_warn_user(uuid, text, text) from public, anon;
grant execute on function public.admin_warn_user(uuid, text, text) to authenticated;

-- Suspend: hidden everywhere, can't act, and every open collab ends red as "cancelled by
-- MeGoWeGo". The other side isn't told why, and their trust score isn't affected.
create or replace function public.admin_suspend_user(target uuid, reason text, message text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.profiles := public.admin_target(target);
  c public.collabs;
begin
  perform public.check_end_reason('account', reason, message, true);
  if p.approval_status = 'suspended' then raise exception 'This account is already suspended.'; end if;

  for c in
    select * from public.collabs
    where p.id in (restaurant_id, creator_id)
      and status in ('offered', 'booked', 'visited', 'delivered', 'revision_requested')
    for update
  loop
    update public.collabs
    set status = 'cancelled', ended_at = now(), ended_by = 'admin',
        end_reason = 'account_suspended', no_fault = false,
        stopped_step = case c.status
          when 'offered' then 0 when 'booked' then 1 when 'delivered' then 3 else 2
        end
    where id = c.id;
    perform public.notify(
      case when c.creator_id = p.id then c.restaurant_id else c.creator_id end,
      'collab_cancelled_by_admin', c.id
    );
  end loop;

  update public.profiles set approval_status = 'suspended' where id = p.id;
  insert into public.account_actions (user_id, action, reason, message, admin_id)
  values (p.id, 'suspend', reason, nullif(btrim(message), ''), (select auth.uid()));
  perform public.notify(p.id, 'account_suspended');
end;
$$;

revoke execute on function public.admin_suspend_user(uuid, text, text) from public, anon;
grant execute on function public.admin_suspend_user(uuid, text, text) to authenticated;

create or replace function public.admin_unsuspend_user(target uuid, message text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.profiles := public.admin_target(target);
begin
  if p.approval_status <> 'suspended' then raise exception 'This account isn''t suspended.'; end if;
  update public.profiles set approval_status = 'approved' where id = p.id;
  insert into public.account_actions (user_id, action, message, admin_id)
  values (p.id, 'unsuspend', nullif(btrim(message), ''), (select auth.uid()));
  perform public.notify(p.id, 'account_unsuspended');
end;
$$;

revoke execute on function public.admin_unsuspend_user(uuid, text) from public, anon;
grant execute on function public.admin_unsuspend_user(uuid, text) to authenticated;

-- Case 15 reason 4 for a creator: stop new offers instead of suspending.
create or replace function public.admin_pause_offers(target uuid, message text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.profiles := public.admin_target(target);
begin
  if p.role <> 'creator' then raise exception 'Only creators have Accepting offers.'; end if;
  update public.creator_profiles set accepting_offers = false where user_id = p.id;
  insert into public.account_actions (user_id, action, reason, message, admin_id)
  values (p.id, 'pause_offers', 'user_request', nullif(btrim(message), ''), (select auth.uid()));
  perform public.notify(p.id, 'offers_paused_by_admin');
end;
$$;

revoke execute on function public.admin_pause_offers(uuid, text) from public, anon;
grant execute on function public.admin_pause_offers(uuid, text) to authenticated;

-- The user dismisses a warning.
create or replace function public.acknowledge_account_action(action_id bigint)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.account_actions set acknowledged_at = coalesce(acknowledged_at, now())
  where id = action_id and user_id = (select auth.uid());
$$;

revoke execute on function public.acknowledge_account_action(bigint) from public, anon;
grant execute on function public.acknowledge_account_action(bigint) to authenticated;

-- 4. Collab tools (case 16) -------------------------------------------------------------

-- Cancel one collab: it ends red as "cancelled by MeGoWeGo", and the admin's penalty
-- ('none', 'creator' or 'restaurant') is recorded as a decided review. The note is for
-- the review; the reason isn't shown to either side.
create or replace function public.admin_cancel_collab(
  collab uuid,
  reason text,
  note text default null,
  penalty text default 'none'
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.collabs;
begin
  if not public.is_admin() then raise exception 'Only admins can do this.'; end if;
  if penalty is null or penalty not in ('none', 'creator', 'restaurant') then
    raise exception 'Choose no penalty, the creator or the restaurant.';
  end if;
  select * into c from public.collabs where id = collab for update;
  if c is null then raise exception 'Collab not found.'; end if;
  if c.status not in ('offered', 'booked', 'visited', 'delivered', 'revision_requested') then
    raise exception 'This collab has already ended.';
  end if;
  perform public.check_end_reason('admin_cancel', reason, note, true);

  update public.collabs
  set status = 'cancelled', ended_at = now(), ended_by = 'admin', end_reason = reason,
      no_fault = false,
      stopped_step = case c.status
        when 'offered' then 0 when 'booked' then 1 when 'delivered' then 3 else 2
      end
  where id = c.id;

  insert into public.collab_reviews (collab_id, kind, status, penalty_to, note, ruled_by, ruled_at)
  values (
    c.id, 'admin_cancel', 'ruled', nullif(penalty, 'none'),
    nullif(btrim(admin_cancel_collab.note), ''), (select auth.uid()), now()
  )
  on conflict (collab_id) do update
  set kind = excluded.kind, status = excluded.status, penalty_to = excluded.penalty_to,
      note = excluded.note, ruled_by = excluded.ruled_by, ruled_at = excluded.ruled_at,
      automatic = false;

  perform public.notify(c.creator_id, 'collab_cancelled_by_admin', c.id);
  perform public.notify(c.restaurant_id, 'collab_cancelled_by_admin', c.id);
end;
$$;

revoke execute on function public.admin_cancel_collab(uuid, text, text, text) from public, anon;
grant execute on function public.admin_cancel_collab(uuid, text, text, text) to authenticated;

-- Case 16 reason 1: suggest both sides cancel by agreement (case 13) instead.
create or replace function public.admin_suggest_agreement(collab uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.collabs;
begin
  if not public.is_admin() then raise exception 'Only admins can do this.'; end if;
  select * into c from public.collabs where id = collab;
  if c is null then raise exception 'Collab not found.'; end if;
  if c.status not in ('booked', 'visited', 'revision_requested') then
    raise exception 'Cancelling by agreement is only possible while a visit is booked or a video is due.';
  end if;
  perform public.notify(c.creator_id, 'admin_suggests_agreement', c.id);
  perform public.notify(c.restaurant_id, 'admin_suggests_agreement', c.id);
end;
$$;

revoke execute on function public.admin_suggest_agreement(uuid) from public, anon;
grant execute on function public.admin_suggest_agreement(uuid) to authenticated;

-- Case 16 reason 3: fix a collab's dates after a platform error. Null keeps a date.
create or replace function public.admin_fix_dates(
  collab uuid,
  window_start date default null,
  window_end date default null,
  visit_day date default null,
  deadline date default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.collabs;
  new_start date;
  new_end date;
  new_visit date;
  new_deadline date;
begin
  if not public.is_admin() then raise exception 'Only admins can do this.'; end if;
  select * into c from public.collabs where id = collab for update;
  if c is null then raise exception 'Collab not found.'; end if;
  if c.status not in ('offered', 'booked', 'visited', 'delivered', 'revision_requested') then
    raise exception 'This collab has already ended.';
  end if;
  new_start := coalesce(window_start, c.visit_window_start);
  new_end := coalesce(window_end, c.visit_window_end);
  new_visit := coalesce(visit_day, c.visit_date);
  new_deadline := coalesce(deadline, c.delivery_deadline);
  if new_end < new_start then raise exception 'The visit window ends before it starts.'; end if;
  if new_deadline < new_end then raise exception 'The video must be due after the visit window.'; end if;
  if new_visit is not null and c.status = 'booked' and new_visit not between new_start and new_end then
    raise exception 'The visit day must be inside the visit window.';
  end if;

  update public.collabs
  set visit_window_start = new_start, visit_window_end = new_end, visit_date = new_visit,
      delivery_deadline = new_deadline
  where id = c.id;
  perform public.notify(c.creator_id, 'collab_dates_fixed', c.id);
  perform public.notify(c.restaurant_id, 'collab_dates_fixed', c.id);
end;
$$;

revoke execute on function public.admin_fix_dates(uuid, date, date, date, date) from public, anon;
grant execute on function public.admin_fix_dates(uuid, date, date, date, date) to authenticated;
