-- Menu items get what they cost the restaurant to make. Private to the restaurant, like the
-- rest of menu_items (0031): creators never read this table, and offers copy items from
-- comp menus, not from here.
--
-- Nullable because items added before this have no cost yet; the app asks for one on save.

alter table public.menu_items
  add column cost_cents integer check (cost_cents >= 0);
