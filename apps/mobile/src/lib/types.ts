import type { WeeklyAvailability } from '@/lib/availability';

// Row shapes for the tables the app reads. Mirrors supabase/migrations/0001_init.sql.

export type UserRole = 'creator' | 'restaurant' | 'admin' | 'diner';
export type ApprovalStatus = 'draft' | 'pending' | 'approved' | 'rejected' | 'suspended';

export type CollabStatus =
  | 'offered'
  | 'declined'
  | 'cancelled'
  | 'booked'
  | 'visited'
  | 'no_show'
  | 'delivered'
  | 'revision_requested'
  | 'approved'
  | 'closed'
  | 'expired';

export type Profile = {
  id: string;
  role: UserRole | null;
  approval_status: ApprovalStatus;
  display_name: string | null;
  review_note: string | null;
};

export type CreatorProfile = {
  user_id: string;
  cuisines: string[];
  cuisine_notes: string | null;
  city: string | null;
  availability: string | null;
  weekly_availability: WeeklyAvailability | null;
  bio: string | null;
  /** Off while the creator can't take offers; their availability is kept (migration 0024). */
  accepting_offers: boolean;
  /** Show "Made with <creator>" and their socials on Showcase videos (migration 0030). */
};

export type CreatorPlatform = {
  id: string;
  creator_id: string;
  platform: string;
  handle: string;
  follower_count: number | null;
  /** The site or app's name when platform is "Other" (migration 0040), else null. */
  site_name: string | null;
};

export type PortfolioSample = {
  id: string;
  creator_id: string;
  url: string;
  caption: string | null;
};

export type RestaurantProfile = {
  user_id: string;
  name: string;
  cuisines: string[];
  specialties: string | null;
  address: string | null;
  city: string | null;
  vibe_tags: string[];
  vibe_notes: string | null;
  seeking_platforms: string[];
  seeking_style: string | null;
  min_audience: number | null;
  /** Hours of operation: the days listed are the days it's open (migration 0022). */
  hours: WeeklyAvailability;
};

/** A comp list (comp_menus in the database): what the restaurant will comp on an offer. */
export type CompMenu = {
  id: string;
  restaurant_id: string;
  name: string;
  notes: string | null;
  archived_at: string | null;
  comp_menu_items?: CompMenuItem[];
};

export type CompMenuItem = {
  id: string;
  menu_id: string;
  name: string;
  retail_value_cents: number;
  position: number;
  ingredients: string | null;
  allergens: string[];
  allergy_notes: string | null;
  /** Dietary badges: GF, GFO, V, VO, VG (0038). */
  badges: string[];
  photo_path: string | null;
  /** The dish on the restaurant's menu this came from; null if the dish was deleted (0035). */
  menu_item_id: string | null;
  /** How many of this dish the creator gets (0035). */
  quantity: number;
  /** The dish's variant (size etc.); null for a dish without variants (0039). */
  variant_id: string | null;
  /** The variant's label, copied like the name so creators can read it (0039). */
  variant_label: string | null;
};

/**
 * One version of a dish (a size, an ounce count, a portion...) with its own price and cost
 * (0039). Private to the restaurant.
 */
export type MenuItemVariant = {
  id: string;
  menu_item_id: string;
  label: string;
  price_cents: number;
  /** Null until one is entered. */
  cost_cents: number | null;
  position: number;
};

/** One dish on the restaurant's menu: everything it sells (0031). Private to the restaurant. */
export type MenuItem = {
  id: string;
  restaurant_id: string;
  name: string;
  price_cents: number;
  /** What it costs the restaurant to make (0033); null until one is entered. */
  cost_cents: number | null;
  ingredients: string | null;
  allergens: string[];
  allergy_notes: string | null;
  /** Dietary badges: GF, GFO, V, VO, VG (0038). */
  badges: string[];
  photo_path: string | null;
  /** The restaurant's own labels, used to filter the menu (0032). */
  tags: string[];
  /** Optional YYYY-MM-DD date the ingredients should be used by (0032). */
  use_by: string | null;
  /** The restaurant's note that this dish films well (0034). */
  on_camera: boolean;
  /** On the restaurant's public Menu (0052); hidden dishes can still go in comp lists. */
  show_on_menu: boolean;
  created_at: string;
  updated_at: string;
  /**
   * Its variants, when loaded with MENU_ITEM_SELECT (0039). With variants, price_cents is
   * the lowest variant price and cost_cents is null; each variant has its own.
   */
  menu_item_variants?: MenuItemVariant[];
};

export type Pair = {
  id: string;
  restaurant_id: string;
  creator_id: string;
  tier: number;
};

export type ContentTerms = {
  version: number;
  title: string;
  body: string;
  creator_may_post: boolean;
  is_draft: boolean;
};

export type Collab = {
  id: string;
  /** Empty until the creator accepts, unless an admin paired them first. */
  pair_id: string | null;
  restaurant_id: string;
  creator_id: string;
  tier: number;
  status: CollabStatus;
  /** The comp list it was sent from (the restaurant's); null if that list was deleted. */
  comp_menu_id: string | null;
  comp_menu_name: string;
  comp_notes: string | null;
  /** Copied from the comp list when the offer was sent. Older offers lack the details. */
  comp_items: CompItemSnapshot[];
  comp_total_cents: number;
  visit_window_start: string;
  visit_window_end: string;
  visit_date: string | null;
  delivery_deadline: string;
  deadline_extended: boolean;
  terms_version: number;
  /** The restaurant's own requirements for this collab (video length, style, dos and don'ts). */
  collab_terms: string | null;
  revision_count: number;
  revision_note: string | null;
  /** The optional note from whoever ended the collab (never a safety note). */
  close_reason: string | null;
  /** Who ended it (migration 0044). */
  ended_by: 'creator' | 'restaurant' | 'both' | 'admin' | 'system' | null;
  /** Why, as a code from lib/end-reasons. */
  end_reason: string | null;
  /** The tracker step it stopped at: 0 Offer, 1 Visit, 2 Video, 3 Review. */
  stopped_step: number | null;
  /** Ended with nobody at fault: a grey bar instead of red. */
  no_fault: boolean;
  /** What the creator would rather have, sent with a declined offer (migration 0045). */
  decline_reply: DeclineReply | null;
  /** A second visit to film again, agreed after the first (migration 0045). */
  second_visit_date: string | null;
  /** The restaurant gave the creator another day after a missed visit (0046). */
  another_day_given: boolean;
  /** Waiting for the creator to pick that day. */
  rebook_needed: boolean;
  creator_post_url: string | null;
  offered_at: string;
  accepted_at: string | null;
  visited_at: string | null;
  delivered_at: string | null;
  approved_at: string | null;
  ended_at: string | null;
};

export type Video = {
  id: string;
  collab_id: string;
  version: number;
  storage_path: string;
  file_name: string | null;
  size_bytes: number | null;
  created_at: string;
  /** 30 days after delivery; the file is deleted after this (see migration 0004). */
  expires_at: string;
  /** Set once the file has been deleted. The row stays as history. */
  deleted_at: string | null;
  /** The creator's note with this version, e.g. what they couldn't change (0045). */
  creator_note: string | null;
};

export type DeclineReply =
  | { type: 'dishes'; dishes: string[] }
  | { type: 'bigger_comp' }
  | { type: 'dates'; start: string; end: string }
  | { type: 'terms' };

export type CollabRequestKind =
  | 'new_dates'
  | 'propose_dates'
  | 'more_time'
  | 'film_again'
  | 'swap_comp'
  | 'cancel';

/** One side asking the other for a change instead of ending the collab (0045). */
export type CollabRequest = {
  id: string;
  collab_id: string;
  kind: CollabRequestKind;
  from_side: 'creator' | 'restaurant';
  status: 'pending' | 'accepted' | 'declined' | 'withdrawn';
  reason: string | null;
  note: string | null;
  proposed_date: string | null;
  proposed_start: string | null;
  proposed_end: string | null;
  proposed_deadline: string | null;
  comp_menu_name: string | null;
  comp_notes: string | null;
  comp_items: CompItemSnapshot[] | null;
  comp_total_cents: number | null;
  created_at: string;
  answered_at: string | null;
  acknowledged_at: string | null;
};

export type CompItemSnapshot = {
  /** The menu dish it came from (0045); missing on older offers. */
  menu_item_id?: string | null;
  name: string;
  /** The variant's label, e.g. "Large" (0039); missing for dishes without variants. */
  variant?: string | null;
  retail_value_cents: number;
  ingredients?: string | null;
  allergens?: string[] | null;
  allergy_notes?: string | null;
  /** Dietary badges (0038); missing on older offers. */
  badges?: string[] | null;
  photo_path?: string | null;
  /** How many the creator gets; missing on offers sent before 0035 (means 1). */
  quantity?: number;
};
