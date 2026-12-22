import type { WeeklyAvailability } from '@/lib/availability';

// Row shapes for the tables the app reads. Mirrors supabase/migrations/0001_init.sql.

export type UserRole = 'creator' | 'restaurant' | 'admin';
export type ApprovalStatus = 'draft' | 'pending' | 'approved' | 'rejected';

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
  show_credit: boolean;
};

export type CreatorPlatform = {
  id: string;
  creator_id: string;
  platform: string;
  handle: string;
  follower_count: number | null;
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
  monthly_collab_budget: number;
  /** Hours of operation: the days listed are the days it's open (migration 0022). */
  hours: WeeklyAvailability;
};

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
  photo_path: string | null;
  /** Shared by copies of the same item on different menus; editing one updates all (0027). */
  item_key: string;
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
  comp_menu_name: string;
  comp_notes: string | null;
  /** Copied from the comp menu when the offer was sent. Older offers lack the details. */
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
  close_reason: string | null;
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
};

export type CompItemSnapshot = {
  name: string;
  retail_value_cents: number;
  ingredients?: string | null;
  allergens?: string[] | null;
  allergy_notes?: string | null;
  photo_path?: string | null;
};
