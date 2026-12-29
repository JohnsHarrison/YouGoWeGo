// Public menus and diners' "Tried it" / "Loved it" marks (migration 0052).

import { formatMoneyRange } from '@/lib/menu';
import { rpc, supabase } from '@/lib/supabase';
import type { CompItemSnapshot } from '@/lib/types';

/** Love counts show in public from this many loves up. */
export const MIN_PUBLIC_LOVES = 3;

/** A dish on a restaurant's public menu: no cost, use-by or private labels. */
export type PublicDish = {
  id: string;
  name: string;
  price_cents: number;
  ingredients: string | null;
  allergens: string[];
  allergy_notes: string | null;
  badges: string[];
  photo_path: string | null;
  variants: { label: string; price_cents: number }[];
  /** Null under MIN_PUBLIC_LOVES. */
  loves: number | null;
};

/** The dish card's shape (it's shared with comp lists). */
export function asCardItem(dish: PublicDish): CompItemSnapshot & { id: string } {
  return {
    id: dish.id,
    menu_item_id: dish.id,
    name: dish.name,
    retail_value_cents: dish.price_cents,
    ingredients: dish.ingredients,
    allergens: dish.allergens,
    allergy_notes: dish.allergy_notes,
    badges: dish.badges,
    photo_path: dish.photo_path,
  };
}

export function publicPriceText(dish: PublicDish) {
  const prices = dish.variants.length ? dish.variants.map((v) => v.price_cents) : [dish.price_cents];
  return formatMoneyRange(prices);
}

export function lovesText(loves: number | null) {
  if (loves === null) return null;
  return `👍 ${loves} ${loves === 1 ? 'person' : 'people'} loved this`;
}

export async function loadPublicMenu(restaurantId: string) {
  return ((await rpc('public_menu', { restaurant: restaurantId })) as PublicDish[] | null) ?? [];
}

/** The signed-in diner's marks at one restaurant, by dish id: loved or just tried. */
export async function loadMyMarks(restaurantId: string) {
  const { data, error } = await supabase
    .from('dish_marks')
    .select('menu_item_id, loved_at')
    .eq('restaurant_id', restaurantId);
  if (error) throw error;
  const marks: Record<string, 'loved' | 'tried'> = {};
  for (const m of (data ?? []) as { menu_item_id: string | null; loved_at: string | null }[]) {
    if (m.menu_item_id) marks[m.menu_item_id] = m.loved_at ? 'loved' : 'tried';
  }
  return marks;
}

export type FoodLogEntry = {
  id: number;
  menu_item_id: string | null;
  restaurant_id: string | null;
  dish_name: string;
  restaurant_name: string | null;
  photo_path: string | null;
  badges: string[] | null;
  tried_at: string;
  loved_at: string | null;
  /** False once the dish or restaurant is gone or hidden. */
  available: boolean;
};

export async function loadFoodLog() {
  return ((await rpc('my_food_log')) as FoodLogEntry[] | null) ?? [];
}
