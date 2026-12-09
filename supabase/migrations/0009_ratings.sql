-- Ratings and reliability.
--
-- At the end of a collab, the creator and the restaurant can rate each other 1-5 stars
-- with an optional comment. A rating stays hidden until both sides have rated, or until
-- 14 days after the collab ended (when the rating window closes), so nobody can rate in
-- retaliation.
--
-- Missed deadlines are recorded in missed_deadlines, once per collab and kind:
--   creator     no_show            restaurant reported they didn't come in
--   creator     late_video         first video delivered after the deadline, or never delivered
--   restaurant  late_visit_confirm visit not confirmed within 3 days after the visit date
--   restaurant  late_video_review  video not reviewed within 7 days; it's then auto-approved
--
-- Score = average of revealed stars (5.0 if none yet) minus 0.5 per missed deadline,
-- never below 1.0. Someone with no ratings and no missed deadlines has no score ("New").

create table public.collab_ratings (
  collab_id uuid not null references public.collabs (id) on delete cascade,
  rater_id uuid not null references public.profiles (id) on delete cascade,
  ratee_id uuid not null references public.profiles (id) on delete cascade,
  stars smallint not null check (stars between 1 and 5),
  comment text check (char_length(comment) <= 1000),
  created_at timestamptz not null default now(),
  primary key (collab_id, rater_id)
);
create index collab_ratings_ratee_idx on public.collab_ratings (ratee_id);

create table public.missed_deadlines (
  id bigint generated always as identity primary key,
  collab_id uuid not null references public.collabs (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (
    kind in ('no_show', 'late_video', 'late_visit_confirm', 'late_video_review')
  ),
  created_at timestamptz not null default now(),
  unique (collab_id, kind)
);
create index missed_deadlines_user_idx on public.missed_deadlines (user_id);

alter table public.collab_ratings enable row level security;
alter table public.missed_deadlines enable row level security;

-- A collab's ratings are revealed once both sides rated, or 14 days after it ended.
create function public.ratings_revealed(target_collab uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    (select count(*) from public.collab_ratings r where r.collab_id = target_collab) >= 2
    or exists (
      select 1 from public.collabs c
      where c.id = target_collab and c.ended_at < now() - interval '14 days'
    );
$$;

-- You always see ratings you gave; you see ratings about you once revealed.
create policy "Read own and revealed ratings" on public.collab_ratings
  for select to authenticated
  using (
    public.is_admin()
    or rater_id = (select auth.uid())
    or (ratee_id = (select auth.uid()) and public.ratings_revealed(collab_id))
  );

-- Both sides of a collab can see what was missed on it.
create policy "Collab parties read missed deadlines" on public.missed_deadlines
  for select to authenticated
  using (public.is_admin() or public.is_collab_party(collab_id));

grant select on public.collab_ratings, public.missed_deadlines to authenticated;
grant all on public.collab_ratings, public.missed_deadlines to service_role;

-- ---------------------------------------------------------------------------
-- Rating
-- ---------------------------------------------------------------------------

create function public.rate_collab(collab uuid, rating smallint, note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.collabs;
  me uuid := (select auth.uid());
begin
  select * into c from public.collabs where id = collab;
  if c is null or me not in (c.restaurant_id, c.creator_id) then
    raise exception 'Collab not found.';
  end if;
  if c.status not in ('approved', 'closed', 'expired', 'no_show') or c.ended_at is null then
    raise exception 'You can rate once the collab is finished.';
  end if;
  if c.ended_at < now() - interval '14 days' then
    raise exception 'Ratings close 14 days after a collab ends.';
  end if;
  if rating not between 1 and 5 then raise exception 'Pick 1 to 5 stars.'; end if;
  if exists (select 1 from public.collab_ratings where collab_id = c.id and rater_id = me) then
    raise exception 'You already rated this collab.';
  end if;

  insert into public.collab_ratings (collab_id, rater_id, ratee_id, stars, comment)
  values (
    c.id, me,
    case when me = c.creator_id then c.restaurant_id else c.creator_id end,
    rating, nullif(trim(note), '')
  );
end;
$$;

-- The public score for a creator or restaurant. Only revealed ratings count.
create function public.user_score(target uuid)
returns table (average numeric, ratings integer, missed integer, score numeric)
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
  )
  select
    round(r.average, 1),
    r.ratings,
    m.missed,
    case
      when r.ratings = 0 and m.missed = 0 then null
      else round(greatest(1.0, coalesce(r.average, 5.0) - 0.5 * m.missed), 1)
    end
  from r, m;
$$;

-- ---------------------------------------------------------------------------
-- Creator deadlines: recorded as the collab changes status.
-- ---------------------------------------------------------------------------

create function public.record_creator_missed_deadlines()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'no_show' then
    insert into public.missed_deadlines (collab_id, user_id, kind)
    values (new.id, new.creator_id, 'no_show') on conflict do nothing;
  elsif new.status = 'expired' then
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

create trigger collabs_record_creator_missed_deadlines
  after update of status on public.collabs
  for each row when (old.status is distinct from new.status)
  execute function public.record_creator_missed_deadlines();

-- ---------------------------------------------------------------------------
-- Restaurant deadlines: checked every hour by pg_cron.
-- ---------------------------------------------------------------------------

create function public.enforce_restaurant_deadlines()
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
  for c in
    select * from public.collabs
    where status = 'delivered' and delivered_at < now() - interval '7 days'
    for update skip locked
  loop
    update public.collabs set status = 'approved', approved_at = now(), ended_at = now()
    where id = c.id;
    insert into public.missed_deadlines (collab_id, user_id, kind)
    values (c.id, c.restaurant_id, 'late_video_review') on conflict do nothing;
    perform public.notify(c.creator_id, 'video_approved', c.id);
    perform public.notify(c.restaurant_id, 'video_auto_approved', c.id);
  end loop;
end;
$$;

select cron.schedule(
  'enforce-restaurant-deadlines',
  '15 * * * *',
  $$ select public.enforce_restaurant_deadlines(); $$
);

-- Clients only call rate_collab and user_score directly.
revoke execute on function
  public.ratings_revealed(uuid),
  public.rate_collab(uuid, smallint, text),
  public.user_score(uuid),
  public.record_creator_missed_deadlines(),
  public.enforce_restaurant_deadlines()
from public, anon;
grant execute on function
  public.ratings_revealed(uuid),
  public.rate_collab(uuid, smallint, text),
  public.user_score(uuid)
to authenticated;
