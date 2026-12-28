// The restaurant's menu (0031–0034): tags, use-by dates, costs, on-camera, sorting and filtering.

import { formatDate, formatMoney, todayIso } from '@/lib/collab-status';
import type { MenuItem, MenuItemVariant } from '@/lib/types';

/** Same limit as the database (0032). */
export const MAX_MENU_TAGS = 30;

/** Dietary badges a dish can show (0038). Public, like allergens. Same codes as the database. */
export const DIETARY_BADGES = [
  { code: 'GF', label: 'Gluten free' },
  { code: 'GFO', label: 'Gluten free option' },
  { code: 'V', label: 'Vegetarian' },
  { code: 'VO', label: 'Vegetarian option' },
  { code: 'VG', label: 'Vegan' },
] as const;

export type DietaryBadge = (typeof DIETARY_BADGES)[number]['code'];

/** "GF - Gluten free", as the chips read. */
export const badgeChip = (b: (typeof DIETARY_BADGES)[number]) => `${b.code} - ${b.label}`;

/** A badge's full name, for screen readers and tooltips; the code itself if unknown. */
export function badgeLabel(code: string) {
  return DIETARY_BADGES.find((b) => b.code === code)?.label ?? code;
}

/** Badges in the standard order (GF, GFO, V, VO, VG), dropping unknown codes. */
export function sortBadges(codes: readonly string[] | null | undefined): DietaryBadge[] {
  return DIETARY_BADGES.map((b) => b.code).filter((c) => codes?.includes(c));
}

/** Tap-to-add ideas for menu tags. */
export const SUGGESTED_MENU_TAGS = [
  'Appetizer',
  'Main',
  'Dessert',
  'Drink',
  'Vegetarian',
  'Vegan',
  'Gluten free',
  'Spicy',
  'Seasonal',
] as const;

export const MENU_SORTS = [
  'Name',
  'Price: low to high',
  'Price: high to low',
  'Cost: low to high',
  'Margin: high to low',
  'Use by: soonest',
] as const;
export type MenuSort = (typeof MENU_SORTS)[number];

export const USE_BY_FILTERS = ['Any', 'Has a date', 'Within 7 days', 'Within 3 days'] as const;
export type UseByFilter = (typeof USE_BY_FILTERS)[number];

/** Whole days from today to a YYYY-MM-DD date: 0 is today, negative is past. */
export function daysUntil(iso: string, today = todayIso()) {
  return Math.round((Date.parse(`${iso}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
}

/**
 * How urgent a use-by date is, for the badge: red once it has passed, orange from 3 days
 * out (today included), yellow from 7 days out, plain after that.
 */
export function describeUseBy(iso: string, today = todayIso()) {
  const days = daysUntil(iso, today);
  if (days < 0) return { text: `Expired ${formatDate(iso)}`, urgency: 'past' as const };
  if (days === 0) return { text: 'Use by today', urgency: 'urgent' as const };
  if (days === 1) return { text: 'Use by tomorrow', urgency: 'urgent' as const };
  if (days <= 3) return { text: `Use by in ${days} days`, urgency: 'urgent' as const };
  if (days <= 7) return { text: `Use by in ${days} days`, urgency: 'soon' as const };
  return { text: `Use by ${formatDate(iso)}`, urgency: 'later' as const };
}

export type UseByUrgency = ReturnType<typeof describeUseBy>['urgency'];

/**
 * Standard red, orange and yellow, the same in light and dark mode, with black or white
 * text for contrast. Red: expired. Orange: within 3 days. Yellow: within 7 days.
 */
const URGENCY_COLORS = {
  past: { color: '#FF3B30', textColor: '#FFFFFF' },
  urgent: { color: '#FF9500', textColor: '#000000' },
  soon: { color: '#FFCC00', textColor: '#000000' },
} as const;

/** The banner colors for a use-by date, or null when it's more than a week away. */
export function urgencyColors(urgency: UseByUrgency) {
  return urgency === 'later' ? null : URGENCY_COLORS[urgency];
}

/** Profit on one item at menu price: in cents and as a share of the price (0–100). */
export function margin(priceCents: number, costCents: number) {
  const cents = priceCents - costCents;
  return {
    cents,
    /** Profit as a share of the menu price. Never above 100%. */
    percent: priceCents > 0 ? Math.round((cents / priceCents) * 100) : 0,
    /** Profit as a share of the cost; null when the cost is $0 (no markup to speak of). */
    markupPercent: costCents > 0 ? Math.round((cents / costCents) * 100) : null,
  };
}

/** e.g. "Profit $4 · Margin 50% · Markup 100%", or "Loses $2 per item" when cost > price. */
export function describeProfit(priceCents: number, costCents: number) {
  const m = margin(priceCents, costCents);
  if (m.cents < 0) return { text: `Loses ${formatMoney(-m.cents)} per item`, losing: true };
  const parts = [`Profit ${formatMoney(m.cents)}`, `Margin ${m.percent}%`];
  if (m.markupPercent !== null) parts.push(`Markup ${m.markupPercent}%`);
  return { text: parts.join(' · '), losing: false };
}

/**
 * Loads a dish with its variants. The hint names the foreign key: comp_menu_items also links
 * dishes and variants, which would make a plain `menu_item_variants(*)` ambiguous.
 */
export const MENU_ITEM_SELECT = '*, menu_item_variants!menu_item_variants_menu_item_id_fkey(*)';

/** Most variants a dish can have (the app's limit). */
export const MAX_VARIANTS = 12;

/** A dish's variants in order; empty for a dish without variants. */
export function variantsOf(dish: MenuItem): MenuItemVariant[] {
  return [...(dish.menu_item_variants ?? [])].sort(
    (a, b) => a.position - b.position || a.label.localeCompare(b.label),
  );
}

/** What a dish can be ordered as: each variant, or the dish itself when it has none. */
function priceOptions(dish: MenuItem): { price_cents: number; cost_cents: number | null }[] {
  const variants = variantsOf(dish);
  return variants.length ? variants : [dish];
}

/** "$4.00", or "$4.00 – $6.00" when the amounts differ. */
export function formatMoneyRange(amounts: number[]) {
  const min = Math.min(...amounts);
  const max = Math.max(...amounts);
  return min === max ? formatMoney(min) : `${formatMoney(min)} – ${formatMoney(max)}`;
}

const percentRange = (values: number[]) => {
  const min = Math.min(...values);
  const max = Math.max(...values);
  return min === max ? `${min}%` : `${min}–${max}%`;
};

/** The dish's menu price, as a range across its variants. */
export function describePrice(dish: MenuItem) {
  return formatMoneyRange(priceOptions(dish).map((o) => o.price_cents));
}

/**
 * Cost to make, profit, margin and markup for the Menu: one set of numbers for a dish, or
 * ranges across its variants. Null when no cost is entered anywhere.
 */
export function describeCost(dish: MenuItem): { text: string; losing: boolean } | null {
  const options = priceOptions(dish);
  const costed = options.filter((o) => o.cost_cents !== null);
  if (costed.length === 0) return null;
  if (options.length === 1) {
    const profit = describeProfit(options[0].price_cents, options[0].cost_cents!);
    return { text: `Cost ${formatMoney(options[0].cost_cents!)} · ${profit.text}`, losing: profit.losing };
  }
  const margins = costed.map((o) => margin(o.price_cents, o.cost_cents!));
  const losing = margins.filter((m) => m.cents < 0).length;
  const markups = margins.flatMap((m) => (m.markupPercent === null ? [] : [m.markupPercent]));
  const parts = [
    `Cost ${formatMoneyRange(costed.map((o) => o.cost_cents!))}`,
    `Profit ${formatMoneyRange(margins.map((m) => m.cents))}`,
    `Margin ${percentRange(margins.map((m) => m.percent))}`,
  ];
  if (markups.length) parts.push(`Markup ${percentRange(markups)}`);
  const missing = options.length - costed.length;
  if (missing) parts.push(`${missing} without a cost`);
  if (losing) parts.push(`${losing === 1 ? '1 variant loses' : `${losing} variants lose`} money`);
  return { text: parts.join(' · '), losing: losing > 0 };
}

/** Every tag used on the menu, A to Z. */
export function allTags(items: MenuItem[]) {
  const byKey = new Map<string, string>();
  for (const item of items) for (const tag of item.tags) byKey.set(tag.toLowerCase(), tag);
  return [...byKey.values()].sort((a, b) => a.localeCompare(b));
}

/** Shown under the on-camera switch: what tends to film well. */
export const ON_CAMERA_TIP = 'Bright colors, steam, sizzle, a cheese pull, a pour or a tall stack film well.';

/**
 * Sorts items that have no value for the sort (e.g. no cost entered) after those that do,
 * then by name.
 */
function compareMissingLast<V>(a: V | null, b: V | null, compare: (x: V, y: V) => number) {
  if (a === null && b === null) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return compare(a, b);
}

/**
 * Best margin as a share of price, for sorting; null without a cost. With variants, the
 * best-margin variant. (Markup sorts the same.)
 */
function marginShare(item: MenuItem) {
  const shares = priceOptions(item)
    .filter((o) => o.cost_cents !== null && o.price_cents > 0)
    .map((o) => (o.price_cents - o.cost_cents!) / o.price_cents);
  return shares.length ? Math.max(...shares) : null;
}

/** Lowest cost to make across the dish's variants (or the dish), for sorting. */
function lowestCost(item: MenuItem) {
  const costs = priceOptions(item).flatMap((o) => (o.cost_cents === null ? [] : [o.cost_cents]));
  return costs.length ? Math.min(...costs) : null;
}

const highestPrice = (item: MenuItem) => Math.max(...priceOptions(item).map((o) => o.price_cents));
const lowestPrice = (item: MenuItem) => Math.min(...priceOptions(item).map((o) => o.price_cents));

/**
 * Applies the filters, then the sort. An item must have every selected tag. "Within N
 * days" includes dates that have already passed, since those need moving most.
 */
export function filterAndSort(
  items: MenuItem[],
  {
    tags,
    useBy,
    onCamera = false,
    sort,
  }: { tags: string[]; useBy: UseByFilter; onCamera?: boolean; sort: MenuSort },
  today = todayIso(),
) {
  const wanted = tags.map((t) => t.toLowerCase());
  const filtered = items.filter((item) => {
    const has = new Set(item.tags.map((t) => t.toLowerCase()));
    if (!wanted.every((t) => has.has(t))) return false;
    if (onCamera && !item.on_camera) return false;
    if (useBy === 'Any') return true;
    if (!item.use_by) return false;
    if (useBy === 'Has a date') return true;
    return daysUntil(item.use_by, today) <= (useBy === 'Within 3 days' ? 3 : 7);
  });
  const byName = (a: MenuItem, b: MenuItem) => a.name.localeCompare(b.name);
  return filtered.sort((a, b) => {
    switch (sort) {
      case 'Price: low to high':
        return lowestPrice(a) - lowestPrice(b) || byName(a, b);
      case 'Price: high to low':
        return highestPrice(b) - highestPrice(a) || byName(a, b);
      case 'Cost: low to high':
        return compareMissingLast(lowestCost(a), lowestCost(b), (x, y) => x - y) || byName(a, b);
      case 'Margin: high to low':
        return (
          compareMissingLast(marginShare(a), marginShare(b), (x, y) => y - x) || byName(a, b)
        );
      case 'Use by: soonest':
        return (
          compareMissingLast(a.use_by, b.use_by, (x, y) => (x < y ? -1 : x > y ? 1 : 0)) ||
          byName(a, b)
        );
      default:
        return byName(a, b);
    }
  });
}
