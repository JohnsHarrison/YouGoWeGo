import type { CreatorPlatform, CreatorProfile, RestaurantProfile } from '@/lib/types';

export type Compatibility = {
  /** 0–100, or null when the restaurant hasn't picked any food types or platforms. */
  percent: number | null;
  cuisines: { matched: string[]; wanted: number };
  platforms: { matched: string[]; wanted: number };
};

/** Case-insensitive, so "tiktok" and "TikTok" match. */
function overlap(wanted: string[], has: string[]) {
  const theirs = new Set(has.map((x) => x.trim().toLowerCase()));
  return wanted.filter((w) => theirs.has(w.trim().toLowerCase()));
}

/**
 * How well a creator fits a restaurant: of the food types and platforms the restaurant
 * picked, the share the creator also has. Every pick counts the same, so 3 food types and
 * 2 platforms make 5 options; a creator matching 2 food types and 1 platform is 3/5 = 60%.
 */
export function compatibility(
  restaurant: Pick<RestaurantProfile, 'cuisines' | 'seeking_platforms'>,
  creator: Pick<CreatorProfile, 'cuisines'>,
  platforms: Pick<CreatorPlatform, 'platform'>[],
): Compatibility {
  const cuisines = overlap(restaurant.cuisines, creator.cuisines);
  const matchedPlatforms = overlap(
    restaurant.seeking_platforms,
    platforms.map((p) => p.platform),
  );
  const wanted = restaurant.cuisines.length + restaurant.seeking_platforms.length;
  return {
    percent: wanted
      ? Math.round(((cuisines.length + matchedPlatforms.length) / wanted) * 100)
      : null,
    cuisines: { matched: cuisines, wanted: restaurant.cuisines.length },
    platforms: { matched: matchedPlatforms, wanted: restaurant.seeking_platforms.length },
  };
}
