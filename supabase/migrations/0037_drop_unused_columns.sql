-- Drop two columns nothing uses anymore.
--
-- restaurant_profiles.monthly_collab_budget: the old monthly limit, counted in collabs.
-- The monthly dollar budget in restaurant_budgets (0035) replaced it, and the current
-- send_offer_to_creator (0036) no longer reads it.
--
-- comp_menu_items.item_key: kept copies of a dish in sync across comp menus (0027).
-- comp_menu_items.menu_item_id (0035) links each item to its dish instead; the app no
-- longer writes item_key. Dropping the column drops its index too.

alter table public.restaurant_profiles drop column if exists monthly_collab_budget;

alter table public.comp_menu_items drop column if exists item_key;
