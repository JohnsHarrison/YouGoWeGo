import type { Collab, CollabStatus, UserRole } from '@/lib/types';

export const STATUS_LABELS: Record<CollabStatus, string> = {
  offered: 'Offered',
  declined: 'Declined',
  cancelled: 'Cancelled',
  booked: 'Booked',
  visited: 'Visited · video due',
  no_show: 'No-show',
  delivered: 'Video delivered',
  revision_requested: 'Revision requested',
  approved: 'Approved',
  closed: 'Closed: no final video agreed',
  expired: 'Expired',
};

/** The status as shown to people, telling apart the different kinds of ending. */
export function statusLabel(collab: Collab) {
  switch (collab.status) {
    case 'cancelled':
      if (collab.end_reason === 'account_deleted') return 'Cancelled: account deleted';
      if (collab.ended_by === 'both') return 'Cancelled by agreement';
      if (collab.ended_by === 'admin') return 'Cancelled by MeGoWeGo';
      if (collab.end_reason === 'comp_changed') return 'Withdrawn: comp changed';
      if (collab.ended_by === 'creator') return 'Withdrawn by the creator';
      if (collab.ended_by === 'restaurant') {
        return collab.stopped_step === 0 ? 'Withdrawn' : 'Cancelled by the restaurant';
      }
      return 'Cancelled';
    case 'expired':
      return collab.accepted_at ? 'Expired: no video delivered' : 'Offer expired';
    default:
      return STATUS_LABELS[collab.status];
  }
}

const ENDED: CollabStatus[] = ['declined', 'cancelled', 'no_show', 'approved', 'closed', 'expired'];

/**
 * When a finished collab closed: its end time, or its approval for collabs that only
 * recorded that. Falls back to when the offer was sent.
 */
export function closedAt(collab: Collab) {
  return collab.ended_at ?? collab.approved_at ?? collab.offered_at;
}

export function isEnded(status: CollabStatus) {
  return ENDED.includes(status);
}

/** True when the next step on this collab belongs to `role`. Drives "Waiting on you". */
export function isWaitingOn(collab: Collab, role: UserRole, today = todayIso()) {
  switch (collab.status) {
    case 'offered':
      return role === 'creator';
    case 'visited':
    case 'revision_requested':
      // Once the video is overdue the restaurant has a move too: extend or close.
      return role === 'creator' || (role === 'restaurant' && collab.delivery_deadline < today);
    case 'booked':
      // After a missed visit (case 7) the creator picks another day; if they don't in time,
      // the restaurant can report the no-show.
      if (collab.rebook_needed) {
        return collab.visit_window_end < today ? role === 'restaurant' : role === 'creator';
      }
      return role === 'restaurant' && collab.visit_date !== null && collab.visit_date <= today;
    case 'delivered':
      return role === 'restaurant';
    default:
      return false;
  }
}

/** One line telling this side what happens next. */
export function nextStepText(collab: Collab, role: UserRole) {
  if (role === 'admin') return statusLabel(collab);
  const isRestaurant = role === 'restaurant';
  switch (collab.status) {
    case 'offered':
      return isRestaurant ? 'Waiting for the creator to accept.' : 'Review the menu and terms, then accept or decline.';
    case 'booked':
      if (collab.rebook_needed) {
        return isRestaurant
          ? `Waiting for the creator to pick another day, by ${formatDate(collab.visit_window_end)}.`
          : `You missed your visit. Pick another day by ${formatDate(collab.visit_window_end)}.`;
      }
      return isRestaurant
        ? `Confirm the visit on or after ${formatDate(collab.visit_date)}.`
        : `Visit on ${formatDate(collab.visit_date)}.`;
    case 'visited':
      return isRestaurant
        ? `Video due by ${formatDate(collab.delivery_deadline)}.`
        : `Upload your video by ${formatDate(collab.delivery_deadline)}.`;
    case 'delivered':
      return isRestaurant ? 'Review the video.' : 'Waiting for the restaurant to review.';
    case 'revision_requested':
      return isRestaurant ? 'Waiting for the revised video.' : 'Upload your revised video.';
    default:
      return STATUS_LABELS[collab.status];
  }
}

export function todayIso() {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 10);
}

// Dates: the database and the API use YYYY-MM-DD. People always see and type MM/DD/YYYY.
// Convert with formatDate (for showing) and parseDate (for reading what was typed).

/** Example shown in date fields and error messages. */
export const DATE_PLACEHOLDER = 'MM/DD/YYYY';

const pad = (n: number) => String(n).padStart(2, '0');

/**
 * Shows a YYYY-MM-DD date, or a full timestamp, as MM/DD/YYYY. Timestamps are UTC, so
 * they show the day it was in the viewer's time zone. Always month/day/year, whatever
 * the phone's region setting.
 */
export function formatDate(iso: string | null | undefined) {
  if (!iso) return '—';
  if (iso.length > 10) {
    const date = new Date(iso);
    return `${pad(date.getMonth() + 1)}/${pad(date.getDate())}/${date.getFullYear()}`;
  }
  const [y, m, d] = iso.split('-');
  return `${m}/${d}/${y}`;
}

/**
 * Reads a typed MM/DD/YYYY date (M/D/YYYY and dashes also work) into YYYY-MM-DD.
 * Returns null unless it's a real calendar date, so 02/30/2026 is rejected.
 */
export function parseDate(text: string) {
  const match = /^\s*(\d{1,2})[/-](\d{1,2})[/-](\d{4})\s*$/.exec(text);
  if (!match) return null;
  const iso = `${match[3]}-${pad(Number(match[1]))}-${pad(Number(match[2]))}`;
  const date = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === iso ? iso : null;
}

/** Digits from a typed count like "12,500"; null when there are none. */
/** "john", "@john" or "@@ john" → "@john". Empty stays empty. */
export function formatHandle(text: string) {
  const name = text.replace(/\s/g, '').replace(/^@+/, '');
  return name ? `@${name}` : '';
}

/**
 * US phone number as you type: "5" → "(5", "555" → "(555)", "5555" → "(555) 5",
 * "5555555555" → "(555) 555-5555". A leading country code 1 is dropped.
 *
 * Pass the field's previous text as `previous` while typing: then backspacing over the ")"
 * deletes the digit before it, instead of the ")" coming straight back.
 */
export function formatPhone(text: string, previous?: string) {
  let digits = text.replace(/\D/g, '');
  if (previous !== undefined && text.length < previous.length) {
    // Something was deleted but no digit went with it (just the ")"): drop the last digit.
    if (digits === previous.replace(/\D/g, '')) digits = digits.slice(0, -1);
  }
  if (digits.length === 11 && digits.startsWith('1')) digits = digits.slice(1);
  digits = digits.slice(0, 10);
  if (!digits) return '';
  if (digits.length < 3) return `(${digits}`;
  if (digits.length === 3) return `(${digits})`;
  if (digits.length <= 6) return `(${digits.slice(0, 3)}) ${digits.slice(3)}`;
  return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`;
}

/** A saved phone number for display: US numbers as (555) 555-5555, anything else as saved. */
export function displayPhone(phone: string) {
  const digits = phone.replace(/\D/g, '');
  const us = digits.length === 10 || (digits.length === 11 && digits.startsWith('1'));
  return us ? formatPhone(digits) : phone;
}

/** For count fields as you type: keeps digits only and adds commas, "100000" → "100,000". */
export function formatCountInput(text: string) {
  const digits = text.replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, 10);
  return digits ? Number(digits).toLocaleString('en-US') : '';
}

export function parseCount(text: string) {
  const digits = text.replace(/\D/g, '');
  return digits ? Math.min(Number(digits), 2_147_483_647) : null;
}

export function formatMoney(cents: number) {
  return `$${(cents / 100).toFixed(cents % 100 === 0 ? 0 : 2)}`;
}

/** Accepts "12", "12.5" or "$12.50"; returns cents or null if it isn't a number. */
export function parseMoney(text: string) {
  const value = Number(text.replace(/[$,\s]/g, ''));
  return Number.isFinite(value) && value >= 0 ? Math.round(value * 100) : null;
}

export function addDays(iso: string, days: number) {
  const [y, m, d] = iso.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d + days));
  return date.toISOString().slice(0, 10);
}
