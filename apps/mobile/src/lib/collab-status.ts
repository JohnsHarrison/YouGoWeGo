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
  closed: 'Closed',
  expired: 'Expired',
};

const ENDED: CollabStatus[] = ['declined', 'cancelled', 'no_show', 'approved', 'closed', 'expired'];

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
      return role === 'restaurant' && collab.visit_date !== null && collab.visit_date <= today;
    case 'delivered':
      return role === 'restaurant';
    default:
      return false;
  }
}

/** One line telling this side what happens next. */
export function nextStepText(collab: Collab, role: UserRole) {
  if (role === 'admin') return STATUS_LABELS[collab.status];
  const isRestaurant = role === 'restaurant';
  switch (collab.status) {
    case 'offered':
      return isRestaurant ? 'Waiting for the creator to accept.' : 'Review the menu and terms, then accept or decline.';
    case 'booked':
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
