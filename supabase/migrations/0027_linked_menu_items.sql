-- Menu items reused across comp menus stay linked: copies share an item_key, and saving a
-- menu updates the other menus' rows with the same key (the app does this; the restaurant
-- can already update its own items). Offers already sent keep their own copy of the items
-- (collabs.comp_items), so they don't change.

alter table public.comp_menu_items
  add column item_key uuid not null default gen_random_uuid();

create index comp_menu_items_item_key_idx on public.comp_menu_items (item_key);
