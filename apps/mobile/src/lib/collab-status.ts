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

/** Formats a YYYY-MM-DD date as e.g. "Nov 12". */
export function formatDate(iso: string | null | undefined) {
  if (!iso) return '—';
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function formatMoney(cents: number) {
  return `$${(cents / 100).toFixed(cents % 100 === 0 ? 0 : 2)}`;
}

/** Accepts "12", "12.5" or "$12.50"; returns cents or null if it isn't a number. */
export function parseMoney(text: string) {
  const value = Number(text.replace(/[$,\s]/g, ''));
  return Number.isFinite(value) && value >= 0 ? Math.round(value * 100) : null;
}

export function isIsoDate(text: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(text) && !Number.isNaN(new Date(text).getTime());
}

export function addDays(iso: string, days: number) {
  const [y, m, d] = iso.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d + days));
  return date.toISOString().slice(0, 10);
}
