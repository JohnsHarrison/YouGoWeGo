-- Self-repair: if a signed-in user has no profile row (for example the row was deleted in
-- the dashboard, which leaves the auth user behind), the app calls this to recreate the
-- caller's own profile and contact rows instead of locking them out. Only ever touches
-- the caller's own rows; a recreated profile starts over at onboarding (role null, draft).

create function public.ensure_my_profile()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
begin
  if me is null then raise exception 'Sign in first.'; end if;

  insert into public.profiles (id, display_name)
  select u.id, u.raw_user_meta_data ->> 'display_name' from auth.users u where u.id = me
  on conflict (id) do nothing;

  insert into public.contact_details (user_id, email)
  select u.id, u.email from auth.users u where u.id = me
  on conflict (user_id) do nothing;
end;
$$;

revoke execute on function public.ensure_my_profile() from public, anon;
grant execute on function public.ensure_my_profile() to authenticated;
