-- Creator credit is chosen per Showcase video instead of one profile-wide switch.
--
-- When a restaurant adds a collab's video to its Showcase, the creator is notified and
-- sees it on their home screen, where they choose whether guests see "Made with <them>"
-- and their handles. They can change that at any time. Until they choose, no credit is
-- shown.
--
-- Videos already in a Showcase keep what the old switch said (creator_profiles.show_credit,
-- 0030), and that column is then dropped.

alter table public.showcase_items
  add column credit_creator boolean;

update public.showcase_items s
set credit_creator = coalesce(crp.show_credit, true)
from public.collabs c
left join public.creator_profiles crp on crp.user_id = c.creator_id
where c.id = s.collab_id and s.shown;

-- The creator of the collab can see their video's Showcase entry (to make the choice).
create policy "Creator reads own showcased collabs" on public.showcase_items
  for select to authenticated
  using (
    exists (
      select 1 from public.collabs c
      where c.id = showcase_items.collab_id and c.creator_id = (select auth.uid())
    )
  );

-- The creator credits themselves (true) or not (false) on one Showcase video.
create function public.set_showcase_credit(collab uuid, credit boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
begin
  if credit is null then raise exception 'Choose whether to be credited.'; end if;
  if not exists (select 1 from public.collabs where id = collab and creator_id = me) then
    raise exception 'Collab not found.';
  end if;
  update public.showcase_items
  set credit_creator = credit, updated_at = now()
  where collab_id = collab and shown;
  if not found then
    raise exception 'This video isn''t in the restaurant''s Showcase anymore.';
  end if;
end;
$$;

revoke execute on function public.set_showcase_credit(uuid, boolean) from public, anon;
grant execute on function public.set_showcase_credit(uuid, boolean) to authenticated;

-- Tell the creator each time their video goes into a Showcase (newly or again).
create function public.showcase_items_notify_creator()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.shown and (tg_op = 'INSERT' or not old.shown) then
    perform public.notify(
      (select creator_id from public.collabs where id = new.collab_id),
      'video_showcased',
      new.collab_id
    );
  end if;
  return new;
end;
$$;

revoke execute on function public.showcase_items_notify_creator() from public, anon, authenticated;

create trigger showcase_items_notify_creator
  after insert or update of shown on public.showcase_items
  for each row execute function public.showcase_items_notify_creator();

-- The public Showcase: same as 0039, but the credit follows the creator's choice on that video.
create or replace function public.public_showcase(restaurant uuid)
returns table (
  collab_id uuid,
  storage_path text,
  comp_menu_name text,
  item_tags text[],
  custom_tags text[],
  comp_items jsonb,
  added_at timestamptz,
  creator_name text,
  creator_avatar_path text,
  creator_avatar_bg smallint,
  creator_avatar_fg smallint,
  creator_platforms jsonb
)
language sql
stable
security definer
set search_path = ''
as $$
  select s.collab_id, v.storage_path, c.comp_menu_name, s.item_tags, s.custom_tags,
         coalesce(
           (select jsonb_agg(jsonb_build_object(
                     'name', i->>'name',
                     'variant', i->>'variant',
                     'photo_path', i->>'photo_path',
                     'ingredients', i->>'ingredients',
                     'allergens', coalesce(i->'allergens', '[]'::jsonb),
                     'allergy_notes', i->>'allergy_notes',
                     'badges', coalesce(i->'badges', '[]'::jsonb)))
            from jsonb_array_elements(c.comp_items) i),
           '[]'::jsonb
         ),
         s.created_at,
         -- Credit only when the creator allows it (and is still approved).
         case when credit.ok then cp_profile.display_name end,
         case when credit.ok then cp_profile.avatar_path end,
         case when credit.ok then cp_profile.avatar_bg end,
         case when credit.ok then cp_profile.avatar_fg end,
         case when credit.ok then coalesce(
           (select jsonb_agg(jsonb_build_object('platform', pl.platform, 'handle', pl.handle)
                             order by pl.follower_count desc nulls last)
            from public.creator_platforms pl where pl.creator_id = c.creator_id),
           '[]'::jsonb) end
  from public.showcase_items s
  join public.videos v on v.id = s.video_id
  join public.collabs c on c.id = s.collab_id
  join public.profiles p on p.id = s.restaurant_id
  join public.profiles cp_profile on cp_profile.id = c.creator_id
  cross join lateral (
    select coalesce(s.credit_creator, false) and cp_profile.approval_status = 'approved' as ok
  ) credit
  where s.restaurant_id = restaurant
    and s.shown
    and v.deleted_at is null
    and p.approval_status = 'approved'
  order by s.created_at desc;
$$;

-- Replaced by showcase_items.credit_creator.
alter table public.creator_profiles drop column show_credit;
