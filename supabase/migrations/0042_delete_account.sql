-- Creators and restaurants can delete their own account (admins can't).
--
-- Deleting:
--  * cancels every collab still open (offered, booked, visited, delivered, revision
--    requested) and tells the other side,
--  * wipes what identifies the person: email, phone, name, photo, bio, city, handles,
--    samples, availability, the restaurant's address and menu,
--  * deletes the sign-in (auth.users), so the email can sign up again as a new account.
--
-- What the other side already has stays: finished collabs, ratings, delivered videos and
-- Showcase entries. The profile row is kept as a tombstone named "Deleted creator" or
-- "Deleted restaurant" so that history still has someone to point at. For that the link
-- from profiles to auth.users is dropped (it cascaded, which would delete everything).
--
-- A deleted profile has approval_status 'rejected' and deleted_at set, so every check that
-- needs an approved user (discovery, offers, browsing, the public Showcase, Showcase
-- credits) leaves it out. Its tombstone name stays readable to approved users.

alter table public.profiles add column deleted_at timestamptz;

do $$
declare
  fk text;
begin
  select conname into fk
  from pg_constraint
  where conrelid = 'public.profiles'::regclass
    and contype = 'f'
    and confrelid = 'auth.users'::regclass;
  if fk is not null then
    execute format('alter table public.profiles drop constraint %I', fk);
  end if;
end;
$$;

create policy "Read deleted profiles" on public.profiles
  for select to authenticated
  using (deleted_at is not null and public.is_approved());

create function public.delete_my_account()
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
    update public.collabs set status = 'cancelled', ended_at = now() where id = c.id;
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

revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
