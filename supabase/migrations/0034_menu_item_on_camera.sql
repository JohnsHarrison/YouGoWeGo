-- Menu items get an "on camera" tag: the restaurant's own note that a dish films well
-- (Offer Builder, step 4). Private to the restaurant, like the rest of menu_items (0031).

alter table public.menu_items
  add column on_camera boolean not null default false;
