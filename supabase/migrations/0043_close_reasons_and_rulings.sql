-- Closing a collab after the revised video, made fairer and clearer:
--
-- 1. The restaurant has to pick why it's closing (close_reason_code), plus an optional note
--    (required for "other"). The creator sees both.
-- 2. Once closed, the restaurant can no longer watch or download the videos: it declined
--    them. The creator and admins still can.
-- 3. Admins rule on each close. "Fair" takes 0.5 off the creator's trust score, "unfair"
--    takes 0.5 off the restaurant's. No ruling, no penalty. A ruling can be changed.
-- 4. A restaurant that closed 2 or more of its last 5 finished collabs (approved or closed)
--    loses 0.25 for each close past the first, and admins are told when that starts.
--
-- user_score keeps the 0.5-per-missed-deadline rule from 0009 and adds 3 and 4.

-- 1. Close reasons -------------------------------------------------------------

alter table public.collabs
  add column close_reason_code text check (close_reason_code in (
    'ignored_notes', 'food_not_shown_well', 'quality', 'missing_content', 'unusable_content',
    'other'
  ));

-- The restaurant's recent closes: how many of its last 5 finished collabs it closed.
create function public.recent_closes(restaurant uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*) filter (where status = 'closed')::integer
  from (
    select status from public.collabs
    where restaurant_id = restaurant and status in ('approved', 'closed')
    order by ended_at desc nulls last
    limit 5
  ) last_five;
$$;

revoke execute on function public.recent_closes(uuid) from public, anon, authenticated;

-- Replaces 0001's version: closing needs a reason, and admins hear about frequent closers.
drop function public.review_video(uuid, text, text);

create function public.review_video(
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
    if reason is null or reason not in (
      'ignored_notes', 'food_not_shown_well', 'quality', 'missing_content', 'unusable_content',
      'other'
    ) then
      raise exception 'Pick why you''re declining the video.';
    end if;
    if reason = 'other' and coalesce(trim(note), '') = '' then
      raise exception 'Add a note saying why you''re declining the video.';
    end if;
    update public.collabs
    set status = 'closed', close_reason_code = reason, close_reason = nullif(trim(note), ''),
        ended_at = now()
    where id = c.id;
    perform public.notify(c.creator_id, 'collab_closed', c.id);
    perform public.notify_admins('collab_closed', c.id);
    -- Exactly at the threshold, so admins are told once when the pattern starts.
    if public.recent_closes(c.restaurant_id) = 2 then
      perform public.notify_admins('restaurant_closes_often', c.id);
    end if;
  else
    raise exception 'Unknown decision.';
  end if;
end;
$$;

revoke execute on function public.review_video(uuid, text, text, text) from public, anon;
grant execute on function public.review_video(uuid, text, text, text) to authenticated;

-- 2. Declined videos stay with the creator -------------------------------------

create or replace function public.can_read_video(folder text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_admin() or exists (
    select 1 from public.collabs c
    where c.id::text = folder
      and (
        (select auth.uid()) = c.creator_id
        or ((select auth.uid()) = c.restaurant_id and c.status <> 'closed')
      )
  );
$$;

-- 3. Admin rulings -------------------------------------------------------------

create table public.close_rulings (
  collab_id uuid primary key references public.collabs (id) on delete cascade,
  -- true: the close was fair (counts against the creator); false: unfair (the restaurant).
  fair boolean not null,
  note text check (char_length(note) <= 1000),
  ruled_by uuid references public.profiles (id) on delete set null,
  ruled_at timestamptz not null default now()
);

alter table public.close_rulings enable row level security;

create policy "Collab parties read close rulings" on public.close_rulings
  for select to authenticated
  using (public.is_admin() or public.is_collab_party(collab_id));

grant select on public.close_rulings to authenticated;

create function public.admin_rule_close(collab uuid, fair boolean, note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.collabs;
begin
  if not public.is_admin() then raise exception 'Only admins can rule on a close.'; end if;
  if fair is null then raise exception 'Choose fair or unfair.'; end if;
  select * into c from public.collabs where id = collab;
  if c is null then raise exception 'Collab not found.'; end if;
  if c.status <> 'closed' then raise exception 'Only closed collabs get a ruling.'; end if;

  insert into public.close_rulings (collab_id, fair, note, ruled_by)
  values (c.id, fair, nullif(trim(note), ''), (select auth.uid()))
  on conflict (collab_id) do update
  set fair = excluded.fair, note = excluded.note, ruled_by = excluded.ruled_by, ruled_at = now();

  perform public.notify(c.creator_id, 'close_ruled', c.id);
  perform public.notify(c.restaurant_id, 'close_ruled', c.id);
end;
$$;

revoke execute on function public.admin_rule_close(uuid, boolean, text) from public, anon;
grant execute on function public.admin_rule_close(uuid, boolean, text) to authenticated;

-- 4. Trust score ---------------------------------------------------------------

-- Replaces 0009's version (its columns change):
--   score = average stars (5.0 if none) - 0.5 per missed deadline
--           - 0.5 per close ruled against them - 0.25 per extra recent close (restaurants)
--   never below 1.0; no score ("New") when there's nothing to go on.
drop function public.user_score(uuid);

create function public.user_score(target uuid)
returns table (
  average numeric,
  ratings integer,
  missed integer,
  close_penalties integer,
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
    select count(*)::integer as close_penalties
    from public.close_rulings cr
    join public.collabs c on c.id = cr.collab_id
    where (cr.fair and c.creator_id = target) or (not cr.fair and c.restaurant_id = target)
  ), x as (
    select greatest(0, public.recent_closes(target) - 1)::integer as extra_closes
  )
  select
    round(r.average, 1),
    r.ratings,
    m.missed,
    p.close_penalties,
    x.extra_closes,
    case
      when r.ratings = 0 and m.missed = 0 and p.close_penalties = 0 and x.extra_closes = 0
        then null
      else round(greatest(
        1.0,
        coalesce(r.average, 5.0) - 0.5 * m.missed - 0.5 * p.close_penalties
          - 0.25 * x.extra_closes
      ), 1)
    end
  from r, m, p, x;
$$;

revoke execute on function public.user_score(uuid) from public, anon;
grant execute on function public.user_score(uuid) to authenticated;
