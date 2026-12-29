// One or two sentences under a collab's progress bar saying where things stand, written
// for whoever is looking: the restaurant, the creator, or (plainly) an admin.

import { formatDate, todayIso } from '@/lib/collab-status';
import { endReasonLabel } from '@/lib/end-reasons';
import type { Collab, UserRole } from '@/lib/types';

export function collabSummary(collab: Collab, role: UserRole, names: Record<string, string>) {
  const r = names[collab.restaurant_id] || 'the restaurant';
  const c = names[collab.creator_id] || 'the creator';
  const visit = formatDate(collab.visit_date);
  const due = `${formatDate(collab.delivery_deadline)}${collab.deadline_extended ? ' (extended)' : ''}`;
  const pick = (restaurant: string, creator: string, admin: string) =>
    role === 'restaurant' ? restaurant : role === 'creator' ? creator : admin;
  const label = endReasonLabel(collab.end_reason);
  /** " Reason: The dates don't work for me." when there is one. */
  const why = label && collab.end_reason !== 'account_deleted' ? ` Reason: ${label}.` : '';

  switch (collab.status) {
    case 'offered':
      return pick(
        `You sent ${c} an offer. Waiting for them to accept; they have until ${formatDate(collab.visit_window_end)}.`,
        `${r} sent you an offer. Look over the menu and terms below, then accept and pick your visit day by ${formatDate(collab.visit_window_end)}.`,
        `Waiting on ${c} to accept or decline ${r}'s offer.`,
      );

    case 'declined':
      return pick(
        `${c} declined your offer.${why}`,
        `You declined ${r}'s offer.${why}`,
        `${c} declined ${r}'s offer.${why}`,
      );

    case 'cancelled':
      if (collab.end_reason === 'account_deleted') {
        return pick(
          `This collab was cancelled because ${c} deleted their account.`,
          `This collab was cancelled because ${r} deleted their account.`,
          `Cancelled: an account was deleted (${r} × ${c}).`,
        );
      }
      // Case 15 and 16: the reason stays with the admins.
      if (collab.ended_by === 'admin') {
        return pick(
          `This collab with ${c} was cancelled by MeGoWeGo.`,
          `This collab with ${r} was cancelled by MeGoWeGo.`,
          `An admin cancelled this collab (${r} × ${c}).${why}`,
        );
      }
      if (collab.ended_by === 'both') {
        return pick(
          `You and ${c} agreed to cancel this collab. It doesn't affect anyone's trust score.${why}`,
          `You and ${r} agreed to cancel this collab. It doesn't affect anyone's trust score.${why}`,
          `${r} and ${c} agreed to cancel this collab.${why}`,
        );
      }
      if (collab.ended_by === 'restaurant' && collab.stopped_step === 0) {
        return pick(
          `You withdrew your offer to ${c}.${why}`,
          `${r} withdrew their offer.${why}`,
          `${r} withdrew their offer to ${c}.${why}`,
        );
      }
      if (collab.ended_by === 'restaurant') {
        return pick(
          `You cancelled ${c}'s visit.${why}`,
          `${r} cancelled your visit.${why}`,
          `${r} cancelled ${c}'s visit.${why}`,
        );
      }
      if (collab.ended_by === 'creator') {
        const after = collab.stopped_step === 2 ? ' after their visit' : '';
        return pick(
          `${c} withdrew from this collab${after}.${why}`,
          `You withdrew from this collab with ${r}${after ? ' after your visit' : ''}.${why}`,
          `${c} withdrew from ${r}'s collab${after}.${why}`,
        );
      }
      return pick(
        `This collab with ${c} was cancelled.`,
        `This collab with ${r} was cancelled.`,
        `The collab between ${r} and ${c} was cancelled.`,
      );

    case 'booked': {
      const today = todayIso();
      const day = collab.visit_date ?? today;
      if (day > today) {
        return pick(
          `${c} accepted your offer and will visit on ${visit}.`,
          `You accepted ${r}'s offer and will visit on ${visit}.`,
          `Waiting on ${c} to visit ${r} on ${visit}.`,
        );
      }
      if (day === today) {
        return pick(
          `${c} is visiting today (${visit}). Confirm the visit once they've been in.`,
          `You're visiting ${r} today (${visit}). After your visit, ${r} will confirm it.`,
          `${c} visits ${r} today (${visit}). Then waiting on ${r} to confirm the visit.`,
        );
      }
      return pick(
        `${c} was scheduled to visit on ${visit}. Confirm the visit if they came in.`,
        `Your visit to ${r} was on ${visit}. Waiting for ${r} to confirm it.`,
        `Waiting on ${r} to confirm ${c}'s visit on ${visit}.`,
      );
    }

    case 'visited':
      return pick(
        `${c} visited on ${visit}. Their video is due by ${due}.`,
        `${r} confirmed your visit. Upload your video by ${due}.`,
        `Waiting on ${c} to deliver the video for ${r}, due ${due}.`,
      );

    case 'no_show':
      return pick(
        `${c} didn't show up for their visit on ${visit}.`,
        `${r} marked you as a no-show for your visit on ${visit}.`,
        `${r} marked ${c} as a no-show for ${visit}.`,
      );

    case 'delivered':
      return pick(
        `${c} delivered their video. Watch it below, then approve it or ask for changes.`,
        `You delivered your video. Waiting for ${r} to review it.`,
        `Waiting on ${r} to review ${c}'s video.`,
      );

    case 'revision_requested':
      return pick(
        `You asked ${c} for changes. Waiting for their revised video.`,
        `${r} asked for changes to your video. Read their note below and upload a new version.`,
        `Waiting on ${c} to upload a revised video for ${r}.`,
      );

    case 'approved':
      return pick(
        `You approved ${c}'s video. This collab is complete.`,
        `${r} approved your video. This collab is complete. Nice work!`,
        `${r} approved ${c}'s video. Complete.`,
      );

    case 'closed':
      return pick(
        `You declined the revised video, so this collab is closed. The video won't be added to your account and can't go in your Showcase.`,
        `${r} didn't approve your revised video, so this collab is closed. They can't download or use the video.`,
        `${r} closed this collab after declining ${c}'s revised video.`,
      );

    case 'expired':
      return collab.accepted_at
        ? pick(
            `${c} didn't deliver a video by the ${due} deadline.`,
            `Your video for ${r} wasn't delivered by the ${due} deadline.`,
            `${c} missed the video deadline (${due}) for ${r}.`,
          )
        : pick(
            `Your offer to ${c} expired before they accepted.`,
            `${r}'s offer expired before you accepted it.`,
            `${r}'s offer to ${c} expired without a reply.`,
          );
  }
}
