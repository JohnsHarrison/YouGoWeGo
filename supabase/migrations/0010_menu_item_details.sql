-- Comp menu items get ingredients, allergy warnings and a photo.
--
-- Photos live in the public `menu-photos` bucket under <restaurant id>/..., so they can be
-- shown with a plain URL. Only the restaurant can add, change or remove its own photos.
-- Old photos aren't deleted when a menu changes: offers already sent keep a copy of the
-- items, including the photo path, so they keep showing what the creator agreed to.

alter table public.comp_menu_items
  add column ingredients text check (char_length(ingredients) <= 1000),
  add column allergens text[] not null default '{}',
  add column allergy_notes text check (char_length(allergy_notes) <= 500),
  add column photo_path text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('menu-photos', 'menu-photos', true, 10485760, array['image/*'])
on conflict (id) do nothing;

create policy "Restaurant uploads own menu photos" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'menu-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "Restaurant updates own menu photos" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'menu-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "Restaurant deletes own menu photos" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'menu-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- send_offer copies the menu's items onto the collab. Rebuild that copy with the new
-- details, so the creator sees the ingredients, allergens and photos they're agreeing to.
create function public.snapshot_comp_items()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  items jsonb;
begin
  if new.comp_menu_id is null then return new; end if;
  select jsonb_agg(
           jsonb_build_object(
             'name', i.name,
             'retail_value_cents', i.retail_value_cents,
             'ingredients', i.ingredients,
             'allergens', to_jsonb(i.allergens),
             'allergy_notes', i.allergy_notes,
             'photo_path', i.photo_path
           )
           order by i.position, i.name
         )
  into items
  from public.comp_menu_items i
  where i.menu_id = new.comp_menu_id;
  if items is not null then new.comp_items := items; end if;
  return new;
end;
$$;

revoke execute on function public.snapshot_comp_items() from public, anon;

create trigger collabs_snapshot_comp_items
  before insert on public.collabs
  for each row execute function public.snapshot_comp_items();
