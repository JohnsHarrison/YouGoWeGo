-- Menu items get the restaurant's own tags (to filter the menu by) and an optional use-by
-- date. Both are private to the restaurant, like the rest of menu_items (0031).

alter table public.menu_items
  add column tags text[] not null default '{}' check (cardinality(tags) <= 30),
  add column use_by date;
