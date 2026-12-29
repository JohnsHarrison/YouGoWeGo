-- How collabs end, stage 1 (docs/collab-endings.md, version 1.0):
--
-- 1. Every ending records who ended it (ended_by), the reason code (end_reason), the step
--    it stopped at (stopped_step: 0 Offer, 1 Visit, 2 Video, 3 Review) and whether it was
--    nobody's fault (no_fault: a grey bar instead of a red one). close_reason stays as the
--    optional note shown to both sides; close_reason_code (0043) folds into end_reason.
-- 2. Reasons are checked per kind of ending. "Other" and the two safety reasons need a
--    note. Safety notes go to safety_reports, which only admins can read.
-- 3. collab_reviews replaces close_rulings (0043): one admin review per collab for any
--    ending whose penalty an admin decides, plus automatic ones admins can still change.
--    The outcome is no penalty, or -0.5 to the creator or the restaurant.
-- 4. Auto-approved videos no longer cost the restaurant 0.5, and past ones are removed.
--
-- Safe to run again: the first attempt stopped partway (a typo), after the steps up to
-- admin_rule_review had already been applied, so every step checks before it acts.

-- 1. Ending details -------------------------------------------------------------

alter table public.collabs
  add column if not exists ended_by text
    check (ended_by in ('creator', 'restaurant', 'both', 'admin', 'system')),
  add column if not exists end_reason text check (char_length(end_reason) <= 40),
  add column if not exists stopped_step smallint check (stopped_step between 0 and 4),
  add column if not exists no_fault boolean not null default false;

do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'collabs' and column_name = 'close_reason_code'
  ) then
    execute 'update public.collabs set end_reason = close_reason_code
             where close_reason_code is not null and end_reason is null';
  end if;
end;
$$;
update public.collabs set ended_by = 'restaurant', stopped_step = 3
where status = 'closed' and ended_by is null;
update public.collabs set ended_by = 'creator', stopped_step = 0, no_fault = true
where status = 'declined' and ended_by is null;
update public.collabs
set stopped_step = case
      when visited_at is not null then 2
      when accepted_at is not null then 1
      else 0
    end,
    no_fault = accepted_at is null,
    ended_by = case when accepted_at is null then 'restaurant' end
where status = 'cancelled' and stopped_step is null;

alter table public.collabs drop column if exists close_reason_code;

-- Which reasons each kind of ending accepts (docs/collab-endings.md, Part 3).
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
      'restaurant_asked', 'safety_restaurant', 'other']
    when 'restaurant_before_visit' then array['closed_that_day', 'cant_serve_comp',
      'short_staffed', 'pausing_collabs', 'creator_asked', 'safety_creator', 'other']
    when 'creator_after_visit' then array['cant_meet_deadline', 'cant_make_changes',
      'footage_lost', 'changed_mind', 'emergency', 'safety_restaurant', 'other']
    when 'close' then array['ignored_notes', 'food_not_shown_well', 'quality',
      'missing_content', 'unusable_content', 'other']
    else array[]::text[]
  end);
$$;

-- 2. Safety reports ---------------------------------------------------------------

create table if not exists public.safety_reports (
  id bigint generated always as identity primary key,
  collab_id uuid not null references public.collabs (id) on delete cascade,
  reporter_id uuid references public.profiles (id) on delete set null,
  reason text not null,
  note text not null check (char_length(btrim(note)) between 1 and 4000),
  created_at timestamptz not null default now()
);

alter table public.safety_reports enable row level security;

drop policy if exists "Admins and reporters read safety reports" on public.safety_reports;
create policy "Admins and reporters read safety reports" on public.safety_reports
  for select to authenticated
  using (public.is_admin() or reporter_id = (select auth.uid()));

grant select on public.safety_reports to authenticated;

-- 3. Admin reviews ----------------------------------------------------------------

create table if not exists public.collab_reviews (
  collab_id uuid primary key references public.collabs (id) on delete cascade,
  kind text not null check (kind in (
    'close', 'creator_withdrew', 'restaurant_cancelled', 'creator_withdrew_after_visit'
  )),
  -- Safety reports and day-of cancellations go to the top of the admins' list.
  urgent boolean not null default false,
  status text not null default 'open' check (status in ('open', 'ruled')),
  -- null: no penalty.
  penalty_to text check (penalty_to in ('creator', 'restaurant')),
  -- Applied by the app (e.g. withdrawing after the visit); admins can still change it.
  automatic boolean not null default false,
  note text check (char_length(note) <= 1000),
  ruled_by uuid references public.profiles (id) on delete set null,
  ruled_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists collab_reviews_open_idx on public.collab_reviews (urgent desc, created_at)
  where status = 'open';

alter table public.collab_reviews enable row level security;

drop policy if exists "Collab parties read reviews" on public.collab_reviews;
create policy "Collab parties read reviews" on public.collab_reviews
  for select to authenticated
  using (public.is_admin() or public.is_collab_party(collab_id));

grant select on public.collab_reviews to authenticated;

-- Earlier close rulings (0043), and closes still waiting for one.
do $$
begin
  if to_regclass('public.close_rulings') is not null then
    execute $q$
      insert into public.collab_reviews
        (collab_id, kind, status, penalty_to, note, ruled_by, ruled_at, created_at)
      select r.collab_id, 'close', 'ruled',
             case when r.fair then 'creator' else 'restaurant' end,
             r.note, r.ruled_by, r.ruled_at, r.ruled_at
      from public.close_rulings r
      on conflict (collab_id) do nothing
    $q$;
  end if;
end;
$$;

insert into public.collab_reviews (collab_id, kind, created_at)
select c.id, 'close', coalesce(c.ended_at, now())
from public.collabs c
where c.status = 'closed'
  and not exists (select 1 from public.collab_reviews r where r.collab_id = c.id);

drop function if exists public.admin_rule_close(uuid, boolean, text);
drop table if exists public.close_rulings;

-- Opens (or replaces) the review for an ending.
create or replace function public.open_collab_review(
  target uuid,
  review_kind text,
  is_urgent boolean default false,
  auto_penalty text default null
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.collab_reviews (collab_id, kind, urgent, status, penalty_to, automatic, ruled_at)
  values (
    target, review_kind, is_urgent,
    case when auto_penalty is null then 'open' else 'ruled' end,
    auto_penalty, auto_penalty is not null,
    case when auto_penalty is null then null else now() end
  )
  on conflict (collab_id) do update
  set kind = excluded.kind, urgent = excluded.urgent, status = excluded.status,
      penalty_to = excluded.penalty_to, automatic = excluded.automatic,
      ruled_at = excluded.ruled_at, ruled_by = null, note = null;
$$;

revoke execute on function public.open_collab_review(uuid, text, boolean, text)
  from public, anon, authenticated;

-- Admin decision on a review: 'none', 'creator' or 'restaurant' (who loses 0.5).
create or replace function public.admin_rule_review(collab uuid, penalty text, note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.collabs;
begin
  if not public.is_admin() then raise exception 'Only admins can decide a review.'; end if;
  if penalty is null or penalty not in ('none', 'creator', 'restaurant') then
    raise exception 'Choose no penalty, the creator or the restaurant.';
  end if;
  select * into c from public.collabs where id = collab;
  if c is null then raise exception 'Collab not found.'; end if;
  if not exists (select 1 from public.collab_reviews where collab_id = c.id) then
    raise exception 'This collab has nothing to review.';
  end if;

  update public.collab_reviews
  set status = 'ruled', penalty_to = nullif(penalty, 'none'), automatic = false,
      note = nullif(btrim(admin_rule_review.note), ''),
      ruled_by = (select auth.uid()), ruled_at = now()
  where collab_id = c.id;

  perform public.notify(c.creator_id, 'review_ruled', c.id);
  perform public.notify(c.restaurant_id, 'review_ruled', c.id);
end;
$$;

revoke execute on function public.admin_rule_review(uuid, text, text) from public, anon;
grant execute on function public.admin_rule_review(uuid, text, text) to authenticated;

-- Reason and note checks shared by every ending.
create or replace function public.check_end_reason(
  kind text,
  reason text,
  note text,
  required boolean
)
returns void
language plpgsql
set search_path = ''
as $$
begin
  if reason is null then
    if required then raise exception 'Pick a reason.'; end if;
    return;
  end if;
  if not public.end_reason_ok(kind, reason) then raise exception 'Pick a reason from the list.'; end if;
  if reason like 'safety_%' and coalesce(btrim(note), '') = '' then
    raise exception 'Tell us what happened. Only MeGoWeGo admins see it.';
  end if;
  if reason = 'other' and coalesce(btrim(note), '') = '' then
    raise exception 'Add a note explaining why.';
  end if;
end;
$$;

revoke execute on function public.check_end_reason(text, text, text, boolean)
  from public, anon, authenticated;

-- Case 1: the creator declines an offer. The reason is optional.
create or replace function public.decline_offer(collab uuid, reason text default null, note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.collabs;
begin
  select * into c from public.collabs
  where id = collab and creator_id = (select auth.uid()) for update;
  if c is null then raise exception 'Collab not found.'; end if;
  if c.status <> 'offered' then raise exception 'This offer is no longer open.'; end if;
  perform public.check_end_reason('decline_offer', reason, note, false);

  update public.collabs
  set status = 'declined', ended_at = now(), ended_by = 'creator', end_reason = reason,
      close_reason = nullif(btrim(note), ''), stopped_step = 0, no_fault = true
  where id = c.id;
  perform public.notify(c.restaurant_id, 'offer_declined', c.id);
end;
$$;

revoke execute on function public.decline_offer(uuid, text, text) from public, anon;
grant execute on function public.decline_offer(uuid, text, text) to authenticated;

-- Cases 2, 4, 5 and 8: withdrawing an offer, or either side ending a booked collab, or
-- the creator ending one whose video is due. Replaces 0001's version.
drop function if exists public.cancel_collab(uuid, text);

create or replace function public.cancel_collab(collab uuid, reason text default null, note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  c public.collabs;
  kind text;
  safety boolean := coalesce(reason, '') like 'safety_%';
  step smallint;
  other uuid;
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
  other := case when me = c.creator_id then c.restaurant_id else c.creator_id end;

  update public.collabs
  set status = 'cancelled', ended_at = now(),
      ended_by = case when me = c.creator_id then 'creator' else 'restaurant' end,
      end_reason = reason,
      -- A safety note is only for admins, so it isn't shown on the collab.
      close_reason = case when safety then null else kind_of_note end,
      stopped_step = step,
      no_fault = kind = 'withdraw_offer'
  where id = c.id;

  if safety then
    insert into public.safety_reports (collab_id, reporter_id, reason, note)
    values (c.id, me, reason, kind_of_note);
    perform public.notify_admins('safety_report', c.id);
  end if;

  if kind = 'withdraw_offer' then
    perform public.notify(other, 'offer_withdrawn', c.id);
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
    -- After the visit the creator loses 0.5 automatically, unless it's a safety report.
    perform public.open_collab_review(
      c.id, 'creator_withdrew_after_visit', safety,
      case when safety then null else 'creator' end
    );
    perform public.notify(other, 'creator_withdrew', c.id);
    if safety then perform public.notify_admins('review_needed', c.id); end if;
  end if;
end;
$$;

revoke execute on function public.cancel_collab(uuid, text, text) from public, anon;
grant execute on function public.cancel_collab(uuid, text, text) to authenticated;

-- Case 11: same as 0043, recording the ending in the new columns and opening a review.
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

-- Trust score: same as 0043, counting every review decided against them.
drop function if exists public.user_score(uuid);

create function public.user_score(target uuid)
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

revoke execute on function public.user_score(uuid) from public, anon;
grant execute on function public.user_score(uuid) to authenticated;

-- 4. Auto-approval is no longer a missed deadline ------------------------------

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
    where status = 'booked' and visit_date < current_date - 3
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

delete from public.missed_deadlines where kind = 'late_video_review';

-- Case 14: same as 0042, recording why its open collabs ended (grey, nobody's fault).
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me public.profiles;
  c public.collabs;
begin
  select * into me from public.profiles where id = (select auth.uid()) for update;
  if me is null then raise exception 'Account not found.'; end if;
  if me.role = 'admin' then raise exception 'Admin accounts can''t be deleted here.'; end if;
  if me.deleted_at is not null then raise exception 'This account was already deleted.'; end if;

  -- 1. Cancel what's still open, and tell the other side.
  for c in
    select * from public.collabs
    where me.id in (restaurant_id, creator_id)
      and status in ('offered', 'booked', 'visited', 'delivered', 'revision_requested')
    for update
  loop
    update public.collabs
    set status = 'cancelled', ended_at = now(), ended_by = 'system',
        end_reason = 'account_deleted', no_fault = true,
        stopped_step = case c.status
          when 'offered' then 0 when 'booked' then 1 when 'delivered' then 3 else 2
        end
    where id = c.id;
    perform public.notify(
      case when c.creator_id = me.id then c.restaurant_id else c.creator_id end,
      'collab_cancelled',
      c.id
    );
  end loop;

  -- 2. Wipe what identifies them.
  delete from public.contact_details where user_id = me.id;
  delete from public.notifications where user_id = me.id;

  if me.role = 'creator' then
    delete from public.creator_platforms where creator_id = me.id;
    delete from public.portfolio_samples where creator_id = me.id;
    update public.creator_profiles
    set cuisines = '{}', cuisine_notes = null, city = null, availability = null, bio = null,
        weekly_availability = '{}'::jsonb, accepting_offers = false, updated_at = now()
    where user_id = me.id;
    -- No credit on Showcase videos anymore.
    update public.showcase_items s
    set credit_creator = false, updated_at = now()
    from public.collabs cc
    where cc.id = s.collab_id and cc.creator_id = me.id;
  elsif me.role = 'restaurant' then
    -- Collabs keep a snapshot of their comp items, so the menu itself can go.
    delete from public.comp_menus where restaurant_id = me.id;
    delete from public.menu_items where restaurant_id = me.id;
    update public.showcase_items set shown = false, updated_at = now()
    where restaurant_id = me.id;
    update public.restaurant_profiles
    set name = 'Deleted restaurant', specialties = null, address = null, city = null,
        vibe_tags = '{}', vibe_notes = null, seeking_platforms = '{}', seeking_style = null,
        min_audience = null, hours = '{}'::jsonb, updated_at = now()
    where user_id = me.id;
  end if;

  update public.profiles
  set display_name = case me.role
        when 'creator' then 'Deleted creator'
        when 'restaurant' then 'Deleted restaurant'
        else 'Deleted user'
      end,
      avatar_path = null,
      review_note = null,
      approval_status = 'rejected',
      deleted_at = now()
  where id = me.id;

  -- 3. The sign-in itself (sessions and identities go with it).
  delete from auth.users where id = me.id;
end;
$$;
