-- Creators now pick their availability as days of the week (weekly_availability, 0011);
-- the old free-text `availability` became optional notes. Accept either when a creator
-- submits for review, and say exactly what's missing.

create or replace function public.submit_for_review()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me public.profiles;
  cp public.creator_profiles;
  rp public.restaurant_profiles;
  missing text[] := '{}';
begin
  select * into me from public.profiles where id = (select auth.uid());
  if me.approval_status not in ('draft', 'rejected') then
    raise exception 'This profile has already been submitted.';
  end if;

  if me.role = 'creator' then
    select * into cp from public.creator_profiles where user_id = me.id;
    if not found then
      raise exception 'Save your profile first.';
    end if;
    if cardinality(cp.cuisines) = 0 then missing := missing || 'the food you love'; end if;
    if coalesce(trim(cp.city), '') = '' then missing := missing || 'your city'; end if;
    if cp.weekly_availability = '{}'::jsonb and coalesce(trim(cp.availability), '') = '' then
      missing := missing || 'the days you''re free';
    end if;
    if cardinality(missing) > 0 then
      raise exception 'Add % first.', array_to_string(missing, ', ');
    end if;
    if not exists (select 1 from public.creator_platforms where creator_id = me.id) then
      raise exception 'Add at least one platform and handle.';
    end if;
    if (select count(*) from public.portfolio_samples where creator_id = me.id) < 3 then
      raise exception 'Add at least 3 samples of past work.';
    end if;
  elsif me.role = 'restaurant' then
    select * into rp from public.restaurant_profiles where user_id = me.id;
    if rp is null or cardinality(rp.cuisines) = 0 or coalesce(rp.address, '') = ''
       or coalesce(rp.city, '') = '' then
      raise exception 'Add your name, cuisine, address and city first.';
    end if;
  else
    raise exception 'Choose an account type first.';
  end if;

  update public.profiles
  set approval_status = 'pending', submitted_at = now(), review_note = null
  where id = me.id;
  perform public.notify_admins('account_submitted');
end;
$$;
