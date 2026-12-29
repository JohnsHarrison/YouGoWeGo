// Why a restaurant declined the revised video and closed the collab (migration 0043).

export const CLOSE_REASONS = [
  { code: 'ignored_notes', label: "The revision didn't address my notes" },
  { code: 'food_not_shown_well', label: "The food or restaurant isn't shown well" },
  { code: 'quality', label: 'Video or audio quality' },
  { code: 'missing_content', label: 'Missing required content (tags, mentions, length)' },
  { code: 'unusable_content', label: "Content we can't use (music, branding, anything inappropriate)" },
  { code: 'other', label: 'Other' },
] as const;

export type CloseReason = (typeof CLOSE_REASONS)[number]['code'];

export function closeReasonLabel(code: string | null | undefined) {
  return CLOSE_REASONS.find((r) => r.code === code)?.label ?? null;
}

/** Shown before closing and on closed collabs. */
export const CLOSE_SCORE_NOTE =
  "Closing doesn't lower anyone's trust score unless an admin finds it unfair.";
