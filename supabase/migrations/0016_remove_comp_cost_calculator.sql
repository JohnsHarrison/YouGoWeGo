-- Removes the comp cost calculator added in 0015: its trigger, functions, tables and the
-- cost column on comp menu items. Any costs and settings entered are deleted.

drop trigger if exists collabs_record_cost on public.collabs;
drop function if exists public.collabs_record_cost();
drop function if exists public.record_collab_cost(uuid);
drop table if exists public.collab_costs;
drop table if exists public.restaurant_cost_settings;
alter table public.comp_menu_items drop column if exists cost_cents;
