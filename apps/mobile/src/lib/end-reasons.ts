// Why a collab ended (migration 0044, docs/megowego-guide/collab-endings.md). The codes match
// public.end_reason_ok in the database.

import type { Collab } from '@/lib/types';

/** Which way a collab is being ended. */
export type EndKind =
  | 'decline_offer' // case 1: the creator declines an offer
  | 'withdraw_offer' // case 2: the restaurant withdraws an offer
  | 'creator_before_visit' // case 4
  | 'restaurant_before_visit' // case 5
  | 'creator_after_visit' // case 8
  | 'close'; // case 11: the restaurant declines the revised video

export type EndReason = { code: string; label: string };

const SAFETY_RESTAURANT = 'safety_restaurant';
const SAFETY_CREATOR = 'safety_creator';

export const END_REASONS: Record<EndKind, EndReason[]> = {
  decline_offer: [
    { code: 'wrong_food', label: 'Not my kind of food' },
    { code: 'comp_too_small', label: "The comp isn't enough for the work asked" },
    { code: 'dates_dont_work', label: "The dates don't work for me" },
    { code: 'terms', label: "I don't agree with the terms or video rights" },
    { code: 'too_far', label: 'Too far away' },
    { code: 'not_taking_collabs', label: "I'm not taking collabs right now" },
    { code: 'other', label: 'Other' },
  ],
  withdraw_offer: [
    { code: 'sent_by_mistake', label: 'Sent by mistake' },
    { code: 'change_offer', label: 'I want to change the comp list or dates' },
    { code: 'plans_changed', label: 'Our plans or budget changed' },
    { code: 'other_creator', label: "We're working with another creator for this" },
    { code: 'other', label: 'Other' },
  ],
  creator_before_visit: [
    { code: 'schedule_changed', label: "My schedule changed and I can't make the visit" },
    { code: 'changed_mind', label: 'I changed my mind about working with this restaurant' },
    { code: 'emergency', label: 'Health or personal emergency' },
    { code: 'restaurant_asked', label: 'The restaurant asked me to cancel' },
    {
      code: SAFETY_RESTAURANT,
      label: "Concerns about the restaurant (conduct, safety, or the offer isn't what was agreed)",
    },
    { code: 'other', label: 'Other' },
  ],
  restaurant_before_visit: [
    { code: 'closed_that_day', label: "We're closed that day (holiday, private event, repairs)" },
    { code: 'cant_serve_comp', label: "We can't serve the comp items anymore" },
    { code: 'short_staffed', label: "We're short-staffed or too busy that day" },
    { code: 'pausing_collabs', label: "Our budget or plans changed: we're pausing creator collabs" },
    { code: 'creator_asked', label: 'The creator asked us to cancel' },
    {
      code: SAFETY_CREATOR,
      label: 'Concerns about the creator (conduct, messages, or something on their profile)',
    },
    { code: 'other', label: 'Other' },
  ],
  creator_after_visit: [
    { code: 'cant_meet_deadline', label: "I can't meet the agreed deadline" },
    { code: 'cant_make_changes', label: "I can't make the requested changes" },
    { code: 'footage_lost', label: "My footage didn't turn out or was lost" },
    { code: 'changed_mind', label: 'I changed my mind about working with this restaurant' },
    { code: 'emergency', label: 'Health or personal emergency' },
    {
      code: SAFETY_RESTAURANT,
      label: "Concerns about the restaurant (how I was treated, or the comp wasn't as offered)",
    },
    { code: 'other', label: 'Other' },
  ],
  close: [
    { code: 'ignored_notes', label: "The revision didn't address my notes" },
    { code: 'food_not_shown_well', label: "The food or restaurant isn't shown well" },
    { code: 'quality', label: 'Video or audio quality' },
    { code: 'missing_content', label: 'Missing required content (tags, mentions, length)' },
    {
      code: 'unusable_content',
      label: "Content we can't use (music, branding, anything inappropriate)",
    },
    { code: 'other', label: 'Other' },
  ],
};

/** The reasons this ending can use; "I can't make the requested changes" needs a revision. */
export function reasonsFor(kind: EndKind, collab: Collab) {
  return END_REASONS[kind].filter(
    (r) => r.code !== 'cant_make_changes' || collab.status === 'revision_requested',
  );
}

export function isSafetyReason(code: string | null | undefined) {
  return code === SAFETY_RESTAURANT || code === SAFETY_CREATOR;
}

export function noteRequired(code: string | null | undefined) {
  return code === 'other' || isSafetyReason(code);
}

/** The prompt above the note box for a safety reason. Only admins read the answer. */
export function safetyPrompt(kind: EndKind) {
  if (kind === 'restaurant_before_visit') {
    return {
      title: 'We take the safety of our creators very seriously. Tell us what happened.',
      hint: "Only MeGoWeGo admins see this. The creator won't.",
    };
  }
  if (kind === 'creator_after_visit') {
    return {
      title: 'We take the safety of our users very seriously. Tell us what happened during your visit.',
      hint: "Only MeGoWeGo admins see this. The restaurant won't.",
    };
  }
  return {
    title: 'We take the safety of our users very seriously. Tell us what went wrong.',
    hint: "Only MeGoWeGo admins see this. The restaurant won't.",
  };
}

/** What ending this way does to the trust score, shown before confirming. */
export function scoreNote(kind: EndKind, reason: string | null, afterRefusal = false) {
  if (afterRefusal && kind !== 'decline_offer' && kind !== 'withdraw_offer' && kind !== 'close') {
    return 'They said no to your request, so an admin will decide whether ending it affects anyone’s trust score.';
  }
  switch (kind) {
    case 'decline_offer':
    case 'withdraw_offer':
      return "This doesn't affect your trust score.";
    case 'creator_before_visit':
    case 'restaurant_before_visit':
      return 'An admin will review this and decide whether it affects your trust score.';
    case 'creator_after_visit':
      return isSafetyReason(reason)
        ? 'An admin will review this and decide whether it affects anyone’s trust score.'
        : 'Withdrawing after your visit takes 0.5 off your trust score, because the restaurant already gave you the comp.';
    case 'close':
      return "Closing doesn't lower anyone's trust score unless an admin finds it unfair.";
  }
}

const EXTRA_LABELS: Record<string, string> = {
  account_deleted: 'The account was deleted',
  comp_changed: 'The restaurant changed the comp',
  no_show: "They didn't come in",
  scheduling: "Scheduling didn't work out",
  closure: 'Restaurant closure or emergency',
  personal_emergency: 'Personal emergency',
  comp_unavailable: "The comp items aren't available",
  came_served: 'I came in and was served',
  turned_away: 'I came in but was turned away',
  date_changed: 'The visit date had been changed',
  account_suspended: 'The account was suspended',
  offer_expired: 'Nobody answered in time',
  dispute: 'Dispute between both sides',
  safety: 'Safety concern',
  platform_error: 'Platform error',
  policy_violation: 'Policy violation',
  fraud: 'Fake or fraudulent account',
  user_request: "At the user's request",
};

/** Case 13: why both sides would cancel. */
export const AGREED_CANCEL_REASONS: EndReason[] = [
  { code: 'scheduling', label: "Scheduling didn't work out" },
  { code: 'closure', label: 'Restaurant closure or emergency' },
  { code: 'personal_emergency', label: 'Personal emergency' },
  { code: 'comp_unavailable', label: "The comp items aren't available" },
  { code: 'other', label: 'Other' },
];

/** Case 7: why the creator disputes a no-show. */
export const NO_SHOW_DISPUTE_REASONS: EndReason[] = [
  { code: 'came_served', label: 'I came in and was served' },
  { code: 'turned_away', label: 'I came in but was turned away' },
  { code: 'date_changed', label: 'The visit date had been changed' },
  { code: 'other', label: 'Other' },
];

/** Case 15: why an admin acts on an account. */
export const ACCOUNT_REASONS: EndReason[] = [
  { code: 'policy_violation', label: 'Policy violation' },
  { code: 'safety', label: 'Safety concern' },
  { code: 'fraud', label: 'Fake or fraudulent account' },
  { code: 'user_request', label: "At the user's request" },
  { code: 'other', label: 'Other' },
];

/** Case 16: why an admin cancels one collab. */
export const ADMIN_CANCEL_REASONS: EndReason[] = [
  { code: 'dispute', label: 'Dispute between both sides' },
  { code: 'safety', label: 'Safety concern' },
  { code: 'platform_error', label: 'Platform error' },
  { code: 'other', label: 'Other' },
];

/** The label for any reason code, from any list. */
export function endReasonLabel(code: string | null | undefined) {
  if (!code) return null;
  for (const list of Object.values(END_REASONS)) {
    const found = list.find((r) => r.code === code);
    if (found) return found.label;
  }
  return EXTRA_LABELS[code] ?? null;
}
