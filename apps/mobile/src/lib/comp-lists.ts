// Comp lists (comp_menus in the database, 0035): what a restaurant comps on an offer, built
// from its Menu. Each item links to a dish (menu_item_id) and has a quantity.

import { unwrap } from '@/hooks/use-load';
import { listCost } from '@/lib/budget';
import { supabase } from '@/lib/supabase';
import type { CompItemSnapshot, CompMenu, CompMenuItem } from '@/lib/types';

/**
 * A comp list item with its dish's cost to make and, for a dish with variants, the chosen
 * variant's (null if not entered, or the dish or variant was deleted).
 */
export type CompListItemWithCost = CompMenuItem & {
  menu_items: { cost_cents: number | null } | null;
  menu_item_variants: { cost_cents: number | null } | null;
};

export type CompListWithCosts = Omit<CompMenu, 'comp_menu_items'> & {
  comp_menu_items: CompListItemWithCost[];
};

/**
 * Select for a comp list with each item's dish and variant cost (only the restaurant can
 * read costs).
 */
export const COMP_LIST_SELECT =
  '*, comp_menu_items(*, menu_items(cost_cents), menu_item_variants!comp_menu_items_variant_id_fkey(cost_cents))';

/** Same rule as the database (comp_list_cost, 0039): a line with a variant uses its cost. */
export function itemCost(item: CompListItemWithCost) {
  return item.variant_id
    ? (item.menu_item_variants?.cost_cents ?? null)
    : (item.menu_items?.cost_cents ?? null);
}

/** A saved comp list item as the creator sees it (CompItemSnapshot), with its variant. */
export function snapshotOf(item: CompMenuItem): CompItemSnapshot {
  return { ...item, variant: item.variant_label };
}

/**
 * Copies a comp list (name + " (copy)", its notes and its dishes with their quantities) and
 * returns the new list's id. Dishes stay linked to the Menu, so the copy keeps updating.
 */
export async function duplicateCompList(list: CompListWithCosts, restaurantId: string) {
  const created = unwrap<{ id: string }>(
    await supabase
      .from('comp_menus')
      .insert({ restaurant_id: restaurantId, name: `${list.name} (copy)`, notes: list.notes })
      .select('id')
      .single(),
  );
  const items = [...(list.comp_menu_items ?? [])].sort((a, b) => a.position - b.position);
  if (items.length) {
    unwrap(
      await supabase.from('comp_menu_items').insert(
        items.map((i, position) => ({
          menu_id: created.id,
          menu_item_id: i.menu_item_id,
          variant_id: i.variant_id,
          variant_label: i.variant_label,
          quantity: i.quantity,
          position,
          name: i.name,
          retail_value_cents: i.retail_value_cents,
          ingredients: i.ingredients,
          allergens: i.allergens,
          allergy_notes: i.allergy_notes,
          badges: i.badges,
          photo_path: i.photo_path,
        })),
      ),
    );
  }
  return created.id;
}

/** Dishes, menu value (price × quantity) and cost to make for a comp list. */
export function compListTotals(list: CompListWithCosts) {
  const items = list.comp_menu_items ?? [];
  const retail = items.reduce((sum, i) => sum + i.retail_value_cents * i.quantity, 0);
  const { cost, missing } = listCost(
    items.map((i) => ({ quantity: i.quantity, cost_cents: itemCost(i) })),
  );
  return { dishCount: items.length, retail, cost, missing };
}
