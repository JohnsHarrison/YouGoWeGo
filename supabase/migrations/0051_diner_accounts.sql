-- Diner accounts, stage 1. Needs 0050 (the 'diner' account type).
--
-- * Diners are approved as soon as they give a name: there's no admin review.
-- * Diners are private. Nobody but the diner and admins can read a diner's profile, and
--   diners can't read creators' or restaurants' private details: they see restaurants the
--   way guests do, through the public pages (browse_restaurants, public_restaurant,
--   public_showcase).
-- * "Approved" in the existing rules now means an approved creator, restaurant or admin, so
--   every check that lets approved accounts see each other, send offers and so on leaves
--   diners out.
--
-- Safe to run again: it only replaces functions and policies.

-- 1. Approved, for the existing rules, means a creator, restaurant or admin. --------------

create or replace function public.is_approved()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and approval_status = 'approved' and role <> 'diner'
  );
$$;

create or replace function public.is_approved_user(target uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = target and approval_status = 'approved' and role <> 'diner'
  );
$$;

-- Diner profiles stay private: approved creators and restaurants read each other's, never a
-- diner's.
drop policy if exists "Read own, approved, or any as admin" on public.profiles;
create policy "Read own, approved, or any as admin" on public.profiles
  for select to authenticated
  using (
    id = (select auth.uid())
    or public.is_admin()
    or (approval_status = 'approved' and role <> 'diner' and public.is_approved())
  );

-- Deleted diners are never shown either (deleted creators and restaurants still are, on
-- the other side's collab history).
drop policy if exists "Read deleted profiles" on public.profiles;
create policy "Read deleted profiles" on public.profiles
  for select to authenticated
  using (deleted_at is not null and role <> 'diner' and public.is_approved());

-- 2. Becoming a diner ------------------------------------------------------------------

-- Onboarding for a diner: the name they go by, then they're in. No review.
create or replace function public.become_diner(name text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  clean text := btrim(coalesce(name, ''));
begin
  if clean = '' then raise exception 'Enter your name.'; end if;
  if char_length(clean) > 60 then raise exception 'Keep your name under 60 characters.'; end if;
  update public.profiles
  set role = 'diner', display_name = clean, approval_status = 'approved',
      submitted_at = now(), reviewed_at = now()
  where id = (select auth.uid()) and role is null and deleted_at is null;
  if not found then
    raise exception 'Your account type is already set.';
  end if;
end;
$$;

revoke execute on function public.become_diner(text) from public, anon;
grant execute on function public.become_diner(text) to authenticated;
