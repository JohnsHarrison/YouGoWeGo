-- Record who approved or rejected each account, so the admin panel can show
-- "Approved by <admin> on <date>". One row per decision, so a reject-then-approve keeps
-- its history. Only admins can read it.

create table public.account_reviews (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  -- Null if the reviewing admin's account is later deleted.
  reviewer_id uuid references public.profiles (id) on delete set null,
  approved boolean not null,
  note text,
  created_at timestamptz not null default now()
);

create index account_reviews_user_id_idx on public.account_reviews (user_id, created_at desc);

alter table public.account_reviews enable row level security;

create policy "Admins read account reviews" on public.account_reviews
  for select to authenticated
  using (public.is_admin());

revoke all on public.account_reviews from anon, authenticated;
grant select on public.account_reviews to authenticated;

-- Same as 0001, plus the review log row.
create or replace function public.admin_review_account(target uuid, approve boolean, note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  update public.profiles
  set approval_status = case when approve then 'approved' else 'rejected' end::public.approval_status,
      review_note = note,
      reviewed_at = now()
  where id = target and approval_status = 'pending';
  if not found then raise exception 'That account is not waiting for review.'; end if;

  insert into public.account_reviews (user_id, reviewer_id, approved, note)
  values (target, (select auth.uid()), approve, note);

  perform public.notify(target, case when approve then 'account_approved' else 'account_rejected' end);
end;
$$;
