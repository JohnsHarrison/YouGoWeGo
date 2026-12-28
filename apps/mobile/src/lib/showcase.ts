// Showcase: approved collab videos a restaurant features, with tags (migration 0025).

import type { Collab } from '@/lib/types';

export type ShowcaseItem = {
  collab_id: string;
  restaurant_id: string;
  video_id: string | null;
  /** False when the restaurant said "not now" or took it off; it isn't asked again. */
  shown: boolean;
  /** From the collab's comp items. */
  item_tags: string[];
  /** The restaurant's own tags. */
  custom_tags: string[];
  /** The creator's choice to be credited on this video; null until they choose (0041). */
  credit_creator: boolean | null;
  created_at: string;
  updated_at: string;
};

/** Same limits as the database. */
export const MAX_TAGS = 30;
export const MAX_TAG_LENGTH = 40;

/** Tap-to-add ideas for custom tags. */
export const SUGGESTED_TAGS = [
  'Popular',
  'Meal under $20',
  'Seasonal',
  'New on the menu',
  "Chef's special",
  'Date night',
  'Family friendly',
  'Happy hour',
  'Brunch',
  'Late night',
  'Vegetarian',
  'Vegan',
  'Gluten-free',
  'Spicy',
  'Dessert',
  'Drinks',
  'Great for groups',
  'Limited time',
];

/** The comp item names on a collab, as tag options. */
export function itemTagsFor(collab: Collab) {
  return [...new Set((collab.comp_items ?? []).map((i) => i.name.trim()).filter(Boolean))];
}

/** Trimmed, no blanks, no repeats ignoring case, first spelling kept. */
export function cleanTags(tags: string[]) {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of tags) {
    const tag = raw.trim().slice(0, MAX_TAG_LENGTH);
    if (!tag || seen.has(tag.toLowerCase())) continue;
    seen.add(tag.toLowerCase());
    out.push(tag);
  }
  return out;
}
