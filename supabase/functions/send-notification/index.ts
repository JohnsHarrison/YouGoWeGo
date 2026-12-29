// Emails one row from public.notifications (PRD 5.9).
//
// Wire it up with a Database Webhook in the Supabase dashboard:
//   table public.notifications, event INSERT, type "Supabase Edge Functions",
//   function send-notification, with an HTTP header `x-webhook-secret: <WEBHOOK_SECRET>`.
//
// Secrets (supabase secrets set ...): RESEND_API_KEY, EMAIL_FROM, WEBHOOK_SECRET, APP_URL.
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided automatically.

import { createClient } from 'npm:@supabase/supabase-js@2';

type NotificationRow = {
  id: number;
  user_id: string;
  kind: string;
  collab_id: string | null;
};

const supabase = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
);

const APP_URL = Deno.env.get('APP_URL') ?? '';

// Subject and one line of body text for each kind of notification.
const MESSAGES: Record<string, { subject: string; body: string }> = {
  account_submitted: { subject: 'New account waiting for approval', body: 'Someone submitted their profile for review.' },
  account_approved: { subject: "You're approved", body: 'Your profile was approved. You can start collaborating.' },
  account_rejected: { subject: 'Your profile needs changes', body: 'Your profile was not approved yet. Open the app to see the note and resubmit.' },
  paired: { subject: 'You have a new match', body: "You've been paired for a collab. Open the app to see who." },
  offer_received: { subject: 'New collab offer', body: 'A restaurant sent you a collab offer. Review the menu and terms in the app.' },
  offer_accepted: { subject: 'Your offer was accepted', body: 'The creator accepted your offer and picked a visit date.' },
  visit_rescheduled: { subject: 'A visit was rescheduled', body: 'The creator moved their visit to a new day. Open the app to see the date.' },
  offer_declined: { subject: 'Your offer was declined', body: 'The creator declined your offer.' },
  collab_cancelled: { subject: 'A collab was cancelled', body: 'A collab you were part of was cancelled.' },
  visit_confirmed: { subject: 'Visit confirmed: your video is due', body: 'The restaurant confirmed your visit. Upload your video in the app by the deadline.' },
  marked_no_show: { subject: 'Visit marked as missed', body: 'A visit was marked as a no-show.' },
  video_delivered: { subject: 'Your video is ready to review', body: 'The creator delivered the video. Approve it or request one revision.' },
  revision_requested: { subject: 'Revision requested', body: 'The restaurant asked for a revision. See their note in the app.' },
  video_approved: { subject: 'Your video was approved', body: 'The restaurant approved your video. Nice work.' },
  collab_closed: { subject: 'A collab was closed', body: "The restaurant didn't approve the revised video, so the collab is closed. Open the app to see why. Closing doesn't lower anyone's trust score unless an admin finds it unfair." },
  close_ruled: { subject: 'An admin reviewed a closed collab', body: 'An admin ruled on whether closing this collab was fair. Open the app to see the result and how it affects trust scores.' },
  restaurant_closes_often: { subject: 'A restaurant is closing collabs often', body: 'A restaurant has now closed 2 of its last 5 finished collabs. Open the collab to review it.' },
  deadline_extended: { subject: 'Deadline extended', body: 'The restaurant gave you more time to deliver the video.' },
  visit_confirm_missed: { subject: 'Missed deadline: confirm the visit', body: "You didn't confirm the creator's visit within 3 days, so it counts as a missed deadline on your rating. Open the app to confirm it now." },
  video_auto_approved: { subject: 'Video approved automatically', body: "The video wasn't reviewed within 7 days, so it was approved automatically. You can download it in the app." },
  video_showcased: { subject: 'Your video is in a Showcase', body: 'A restaurant featured your video in its Showcase. Open the app to choose whether you are credited on it.' },
  offer_withdrawn: { subject: 'An offer was withdrawn', body: 'The restaurant withdrew its offer. Open the app to see why.' },
  creator_withdrew: { subject: 'A creator withdrew from your collab', body: 'The creator withdrew from this collab. Open the app to see why.' },
  restaurant_cancelled: { subject: 'Your visit was cancelled', body: 'The restaurant cancelled your visit. Open the app to see why. An admin will review it.' },
  review_needed: { subject: 'A collab ending needs a decision', body: 'A collab was cancelled, withdrawn or closed. Open it to decide whether anyone loses trust score.' },
  safety_report: { subject: 'Urgent: safety report', body: 'Someone ended a collab with a safety concern. Open the collab to read the report.' },
  review_ruled: { subject: 'An admin reviewed your collab', body: 'An admin decided whether ending this collab affects anyone\'s trust score. Open the app to see the decision.' },
  change_requested: { subject: 'A change was requested on your collab', body: 'The other side asked for a change, such as new dates, more time or a different comp. Open the app to accept or say no.' },
  request_accepted: { subject: 'Your request was accepted', body: 'The other side accepted the change you asked for. Open the app to see the updated collab.' },
  request_declined: { subject: 'Your request was declined', body: 'The other side said no to the change you asked for. The collab carries on as agreed. Open the app to keep going or end it.' },
  allergy_updated: { subject: 'Allergy details changed on your offer', body: 'The restaurant updated the ingredients or allergy details of a dish in your comp. Open the app to see the new details.' },
  cancel_requested: { subject: 'Cancel a collab by agreement?', body: 'The other side asked to cancel your collab by agreement. If you agree, it ends with no penalty for either of you. Open the app to answer.' },
  cancel_disputed: { subject: 'A cancel request was disputed', body: 'Someone said the other side asked them to cancel, and the other side says they did not. Open the collab to look into it.' },
  visit_missed: { subject: 'You missed your visit', body: 'The restaurant is giving you another day to come in. Open the app to pick one. If you miss it too, it counts as a no-show.' },
  no_show_disputed: { subject: 'A creator disputed a no-show', body: 'The creator says the no-show you reported is not right. An admin will review it.' },
  offer_expiring: { subject: 'An offer runs out in 2 days', body: 'You have an offer waiting. Accept or decline it in the next 2 days, or it closes on its own.' },
  offer_expired: { subject: 'An offer ran out of time', body: 'The offer was not answered before the visit window ended, so it was closed. Nobody is penalized.' },
  video_due_tomorrow: { subject: 'Your video is due tomorrow', body: 'Your collab video is due tomorrow. Upload it in the app. If you need more time, ask the restaurant for it there.' },
  video_overdue: { subject: 'Your video is overdue', body: 'Your collab video was due yesterday. Upload it as soon as you can, or ask the restaurant for more time in the app.' },
  review_due_2_days: { subject: 'A video is waiting for your review', body: 'You have 2 days left to approve the video or ask for changes.' },
  review_due_1_day: { subject: 'Last day to review a video', body: 'You have 1 day left to approve the video or ask for changes. Open the app to review it.' },
  account_warned: { subject: 'A warning about your account', body: 'MeGoWeGo sent you a warning. Open the app to read it.' },
  account_suspended: { subject: 'Your account is suspended', body: 'MeGoWeGo suspended your account, and your open collabs were cancelled. Sign in to see why.' },
  account_unsuspended: { subject: 'Your account is active again', body: 'Your account is no longer suspended. You can use MeGoWeGo again.' },
  offers_paused_by_admin: { subject: 'Accepting offers is turned off', body: 'As you asked, MeGoWeGo turned off Accepting offers on your profile. Turn it back on in your profile at any time.' },
  collab_cancelled_by_admin: { subject: 'A collab was cancelled by MeGoWeGo', body: 'MeGoWeGo cancelled one of your collabs. Open the app to see the details.' },
  admin_suggests_agreement: { subject: 'MeGoWeGo suggests cancelling by agreement', body: 'MeGoWeGo suggests you and the other side cancel this collab by agreement. If you both agree, nobody loses points. Open the collab to ask.' },
  collab_dates_fixed: { subject: 'A collab\'s dates were updated', body: 'MeGoWeGo fixed the dates on one of your collabs. Open the app to see the new dates.' },
  collab_comp_fixed: { subject: 'A collab\'s comp items were updated', body: 'MeGoWeGo corrected the comp items on one of your collabs. Open the app to see what is included now.' },
  collab_expired: { subject: 'A collab was closed as overdue', body: 'The video was not delivered by the deadline, so the collab was closed.' },
};

Deno.serve(async (req) => {
  const secret = Deno.env.get('WEBHOOK_SECRET');
  if (!secret || req.headers.get('x-webhook-secret') !== secret) {
    return new Response('Unauthorized', { status: 401 });
  }

  const payload = await req.json();
  const row = payload.record as NotificationRow | undefined;
  if (payload.type !== 'INSERT' || !row) return new Response('Ignored');

  const message = MESSAGES[row.kind] ?? { subject: 'Update on your collab', body: 'Something changed. Open the app to see.' };

  const { data: contact } = await supabase
    .from('contact_details')
    .select('email')
    .eq('user_id', row.user_id)
    .single();

  let error: string | null = null;
  if (!contact?.email) {
    error = 'No email on file';
  } else {
    const link = APP_URL && row.collab_id ? `${APP_URL}/collab/${row.collab_id}` : APP_URL;
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${Deno.env.get('RESEND_API_KEY')}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: Deno.env.get('EMAIL_FROM'),
        to: contact.email,
        subject: message.subject,
        html: `<p>${message.body}</p>${link ? `<p><a href="${link}">Open the app</a></p>` : ''}`,
      }),
    });
    if (!response.ok) error = `Resend ${response.status}: ${await response.text()}`;
  }

  await supabase
    .from('notifications')
    .update(error ? { email_error: error } : { emailed_at: new Date().toISOString() })
    .eq('id', row.id);

  return new Response(error ?? 'Sent', { status: error ? 500 : 200 });
});
