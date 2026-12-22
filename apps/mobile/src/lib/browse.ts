// The public home page's restaurant search (migration 0028: browse_restaurants).

import type { AvatarInfo } from '@/lib/avatar';

export type BrowseRestaurant = AvatarInfo & {
  user_id: string;
  name: string;
  city: string | null;
  cuisines: string[];
  vibe_tags: string[];
};

export type GuestMatch = {
  /** Share of the picked food types and vibes the restaurant has; null if nothing picked. */
  percent: number | null;
  cuisines: string[];
  vibes: string[];
};

const lower = (list: string[]) => new Set(list.map((x) => x.trim().toLowerCase()));

/**
 * How well a restaurant fits what a guest picked, the same way restaurants and creators are
 * matched: matching picks ÷ all picks.
 */
export function guestMatch(
  restaurant: BrowseRestaurant,
  pickedCuisines: string[],
  pickedVibes: string[],
): GuestMatch {
  const theirCuisines = lower(restaurant.cuisines ?? []);
  const theirVibes = lower(restaurant.vibe_tags ?? []);
  const cuisines = pickedCuisines.filter((c) => theirCuisines.has(c.trim().toLowerCase()));
  const vibes = pickedVibes.filter((v) => theirVibes.has(v.trim().toLowerCase()));
  const total = pickedCuisines.length + pickedVibes.length;
  return {
    percent: total ? Math.round(((cuisines.length + vibes.length) / total) * 100) : null,
    cuisines,
    vibes,
  };
}

/** Lowercase words, split on spaces and punctuation: "Joe's Tacos, TX" -> joe s tacos tx. */
function wordsOf(text: string) {
  return text
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

/**
 * How well the search text matches a restaurant's name or city; 0 means no match. Each word
 * typed has to match the start of a word, so "A" finds "Austin" and "Amy's Tacos" but not
 * "Pizza", and "piz" finds "Pizza Palace". Higher is better:
 *   3  the name starts with what was typed
 *   2  every word typed starts a word in the name
 *   1  every word typed starts a word in the name or city
 * Empty search text matches everything (1).
 */
export function searchScore(restaurant: BrowseRestaurant, text: string) {
  const typed = wordsOf(text);
  if (typed.length === 0) return 1;
  const nameWords = wordsOf(restaurant.name);
  const allWords = [...nameWords, ...wordsOf(restaurant.city ?? '')];
  const startsAWord = (pool: string[]) => typed.every((t) => pool.some((w) => w.startsWith(t)));
  if (!startsAWord(allWords)) return 0;
  if (nameWords.join(' ').startsWith(typed.join(' '))) return 3;
  return startsAWord(nameWords) ? 2 : 1;
}

/** The standard options plus anything restaurants have actually used, standard ones first. */
export function tagOptions(standard: readonly string[], used: string[]) {
  const seen = new Set(standard.map((s) => s.toLowerCase()));
  const extra = [...new Set(used.map((u) => u.trim()).filter(Boolean))]
    .filter((u) => !seen.has(u.toLowerCase()))
    .sort((a, b) => a.localeCompare(b));
  return [...standard, ...extra];
}
