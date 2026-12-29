-- Case 16 reason 3 ("Fix the collab"): after a platform error an admin can also correct a
-- collab's comp, by swapping in one of the restaurant's own comp lists. It's a correction,
-- so it applies straight away (no creator review), and both sides are told. A pending comp
-- swap request on the collab is withdrawn, since it no longer applies.
--
-- Safe to run again: it only replaces a function.

create or replace function public.admin_fix_comp(collab uuid, menu uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.collabs;
  m public.comp_menus;
  items jsonb;
  total integer;
  dish_name text;
begin
  if not public.is_admin() then raise exception 'Only admins can do this.'; end if;
  select * into c from public.collabs where id = collab for update;
  if c is null then raise exception 'Collab not found.'; end if;
  if c.status not in ('offered', 'booked', 'visited', 'delivered', 'revision_requested') then
    raise exception 'This collab has already ended.';
  end if;

  select * into m from public.comp_menus
  where id = menu and restaurant_id = c.restaurant_id and archived_at is null;
  if m is null then raise exception 'Pick one of this restaurant''s comp lists.'; end if;
  if m.id = c.comp_menu_id then raise exception 'This collab already uses that comp list.'; end if;

  select i.name into dish_name
  from public.comp_menu_items i
  where i.menu_id = m.id
    and i.variant_id is null
    and i.menu_item_id is not null
    and exists (select 1 from public.menu_item_variants v where v.menu_item_id = i.menu_item_id)
  limit 1;
  if dish_name is not null then
    raise exception 'That comp list needs a variant picked for "%" first.', dish_name;
  end if;

  items := public.comp_list_snapshot(m.id);
  if items is null then raise exception 'That comp list has no items.'; end if;
  select coalesce(sum(i.retail_value_cents * i.quantity), 0) into total
  from public.comp_menu_items i where i.menu_id = m.id;

  update public.collabs
  set comp_menu_id = m.id, comp_menu_name = m.name, comp_notes = m.notes,
      comp_items = items, comp_total_cents = total
  where id = c.id;

  update public.collab_costs cc
  set cost_cents = l.cost_cents, items_missing_cost = l.missing
  from public.comp_list_cost(m.id, c.restaurant_id) l
  where cc.collab_id = c.id;

  update public.collab_requests r
  set status = 'withdrawn', answered_at = now()
  where r.collab_id = c.id and r.kind = 'swap_comp' and r.status = 'pending';

  perform public.notify(c.creator_id, 'collab_comp_fixed', c.id);
  perform public.notify(c.restaurant_id, 'collab_comp_fixed', c.id);
end;
$$;

revoke execute on function public.admin_fix_comp(uuid, uuid) from public, anon;
grant execute on function public.admin_fix_comp(uuid, uuid) to authenticated;
