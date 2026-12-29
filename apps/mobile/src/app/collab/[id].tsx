import { router, useLocalSearchParams } from 'expo-router';
import { type ReactNode, useState } from 'react';
import { Linking, Platform, StyleSheet, View } from 'react-native';

import { AdminCollabTools } from '@/components/admin-collab-tools';
import { CancelByAgreement, PickAnotherDay, VisitCheck } from '@/components/agreements';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { ChangeRequests } from '@/components/change-requests';
import { CollabProgress } from '@/components/collab-progress';
import { CompListView } from '@/components/comp-list-view';
import { EndCollab } from '@/components/end-collab';
import { EndDetails } from '@/components/end-details';
import { LoadView } from '@/components/load-view';
import { Message } from '@/components/message';
import { Screen } from '@/components/screen';
import { Section } from '@/components/section';
import { TermsCard } from '@/components/terms-card';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { DatePicker } from '@/components/date-range-picker';
import { CollabRating } from '@/components/ratings';
import { RichText } from '@/components/rich-text';
import { ShowcasePrompt } from '@/components/showcase-prompt';
import { VideoPreview } from '@/components/video-preview';
import { VideoUpload } from '@/components/video-upload';
import { WorkAgain } from '@/components/work-again';
import { Spacing } from '@/constants/theme';
import { errorMessage, unwrap, useLoad } from '@/hooks/use-load';
import {
  describeAvailability,
  isOpenOn,
  type WeeklyAvailability,
} from '@/lib/availability';
import { type AvatarInfo, loadAvatars } from '@/lib/avatar';
import { collabSummary } from '@/lib/collab-summary';
import {
  addDays,
  displayPhone,
  formatDate,
  DATE_PLACEHOLDER,
  parseDate,
  statusLabel,
  todayIso,
} from '@/lib/collab-status';
import { isWebUrl, openUserLink } from '@/lib/links';
import { loadNames } from '@/lib/queries';
import { rpc, supabase } from '@/lib/supabase';
import type { Collab, CollabRequest, ContentTerms, UserRole, Video } from '@/lib/types';
import { VIDEO_BUCKET } from '@/lib/video-common';
import { useAuth } from '@/providers/auth-provider';

type CollabData = {
  collab: Collab;
  terms: ContentTerms;
  acceptances: { user_id: string; accepted_at: string }[];
  videos: Video[];
  names: Record<string, string>;
  /** The other side's contact details; only readable once the offer is accepted. */
  contact: { email: string | null; phone: string | null } | null;
  /** Both sides' profile pictures, for the progress bar. */
  avatars: Record<string, AvatarInfo>;
  /** The restaurant's hours: closed days can't be picked for the visit. */
  restaurantHours: WeeklyAvailability;
  /** Requests for a change, oldest first (migration 0045). */
  requests: CollabRequest[];
};

/** One collab, start to finish (PRD 5.5): details, status, and the next action. */
export default function CollabScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { profile } = useAuth();
  const role = profile!.role!;

  const { state, reload } = useLoad<CollabData>(async () => {
    const collab = unwrap(
      await supabase.from('collabs').select('*').eq('id', id).single(),
    ) as Collab;
    const otherId = role === 'creator' ? collab.restaurant_id : collab.creator_id;
    const [terms, acceptances, videos, names, contact, avatars, hours, requests] = await Promise.all([
      supabase.from('content_terms').select('*').eq('version', collab.terms_version).single(),
      supabase.from('collab_terms_acceptances').select('user_id, accepted_at').eq('collab_id', id),
      supabase.from('videos').select('*').eq('collab_id', id).order('version'),
      loadNames([collab.restaurant_id, collab.creator_id]),
      supabase.from('contact_details').select('email, phone').eq('user_id', otherId).maybeSingle(),
      loadAvatars([collab.restaurant_id, collab.creator_id]),
      supabase
        .from('restaurant_profiles')
        .select('hours')
        .eq('user_id', collab.restaurant_id)
        .maybeSingle(),
      supabase.from('collab_requests').select('*').eq('collab_id', id).order('created_at'),
    ]);
    return {
      collab,
      terms: unwrap(terms) as ContentTerms,
      acceptances: unwrap(acceptances) ?? [],
      videos: unwrap(videos) as Video[],
      names,
      contact: role === 'admin' ? null : unwrap(contact),
      avatars,
      restaurantHours: (unwrap(hours) as { hours: WeeklyAvailability } | null)?.hours ?? {},
      requests: (unwrap(requests) as CollabRequest[]) ?? [],
    };
  }, [id]);

  return (
    <Screen variant="stack">
      <LoadView state={state}>
        {(data) => <CollabDetails data={data} role={role} reload={reload} />}
      </LoadView>
    </Screen>
  );
}

function CollabDetails({
  data,
  role,
  reload,
}: {
  data: CollabData;
  role: UserRole;
  reload: () => void;
}) {
  const { collab, terms, acceptances, videos, names, contact } = data;
  const otherId = role === 'creator' ? collab.restaurant_id : collab.creator_id;
  const title =
    role === 'admin'
      ? `${names[collab.restaurant_id]} × ${names[collab.creator_id]}`
      : names[otherId];

  return (
    <>
      <View style={styles.header}>
        <ThemedText type="subtitle">{title}</ThemedText>
        <ThemedText themeColor="textSecondary">
          Tier {collab.tier} · {statusLabel(collab)}
        </ThemedText>
        <CollabProgress collab={collab} avatars={data.avatars} names={names} />
        <Card>
          <ThemedText type="small">{collabSummary(collab, role, names)}</ThemedText>
        </Card>
        {role !== 'admin' ? (
          <Button
            label="View their profile"
            variant="secondary"
            onPress={() => router.push(`/account/${otherId}`)}
          />
        ) : null}
      </View>

      <Actions
        collab={collab}
        terms={terms}
        role={role}
        reload={reload}
        restaurantHours={data.restaurantHours}
        requests={data.requests}
        names={names}
      />

      {role === 'admin' ? <AdminCollabTools collab={collab} names={names} onDone={reload} /> : null}

      <CollabRating
        collab={collab}
        role={role}
        myId={role === 'creator' ? collab.creator_id : collab.restaurant_id}
        otherName={names[otherId]}
      />

      <WorkAgain
        collab={collab}
        role={role}
        myId={role === 'creator' ? collab.creator_id : collab.restaurant_id}
        names={names}
      />

      <ShowcasePrompt
        collab={collab}
        role={role}
        hasVideo={videos.some((v) => v.deleted_at === null)}
      />

      {collab.revision_note ? (
        <Section title="Revision note">
          <Card>
            <ThemedText type="small">{collab.revision_note}</ThemedText>
          </Card>
        </Section>
      ) : null}
      <EndDetails
        collab={collab}
        role={role}
        myId={role === 'creator' ? collab.creator_id : collab.restaurant_id}
        names={names}
      />

      {videos.length ? (
        <Section title="Videos">
          {videos.map((v) => (
            <VideoRow
              key={v.id}
              video={v}
              role={role}
              declined={role === 'restaurant' && collab.status === 'closed'}
            />
          ))}
          {collab.status === 'delivered' && role === 'creator' ? (
            <VideoUpload collabId={collab.id} onDelivered={reload} replacing />
          ) : null}
        </Section>
      ) : null}

      <CompListView
        name={collab.comp_menu_name}
        items={collab.comp_items}
        totalCents={collab.comp_total_cents}
        notes={collab.comp_notes}
      />

      <Section title="Dates">
        <Card>
          <ThemedText type="small">
            Visit window: {formatDate(collab.visit_window_start)} – {formatDate(collab.visit_window_end)}
          </ThemedText>
          {collab.visit_date ? (
            <ThemedText type="small">Visit: {formatDate(collab.visit_date)}</ThemedText>
          ) : null}
          {collab.second_visit_date ? (
            <ThemedText type="small">
              Second visit to film again: {formatDate(collab.second_visit_date)}
            </ThemedText>
          ) : null}
          <ThemedText type="small">
            Video due: {formatDate(collab.delivery_deadline)}
            {collab.deadline_extended ? ' (extended)' : ''}
          </ThemedText>
        </Card>
      </Section>

      {contact ? (
        <Section title="Contact">
          <Card>
            <ThemedText type="small">{contact.email ?? '—'}</ThemedText>
            {contact.phone ? <ThemedText type="small">{displayPhone(contact.phone)}</ThemedText> : null}
          </Card>
        </Section>
      ) : null}

      {collab.collab_terms ? (
        <Section title="Collab terms">
          <ThemedText type="small" themeColor="textSecondary">
            The restaurant&apos;s requirements for this collab.
          </ThemedText>
          <Card>
            <RichText text={collab.collab_terms} />
          </Card>
        </Section>
      ) : null}

      <Section title="Content terms">
        <TermsCard terms={terms} />
        {acceptances.map((a) => (
          <ThemedText key={a.user_id} type="small" themeColor="textSecondary">
            Accepted by {names[a.user_id]} on {formatDate(a.accepted_at)}
          </ThemedText>
        ))}
      </Section>

      {collab.creator_post_url ? (
        <Section title="Creator's post">
          <ThemedText type="linkPrimary" onPress={() => openUserLink(collab.creator_post_url!)}>
            {collab.creator_post_url}
          </ThemedText>
        </Section>
      ) : null}
    </>
  );
}

function VideoRow({
  video,
  role,
  declined,
}: {
  video: Video;
  role: UserRole;
  /** The restaurant declined it and closed the collab: the files stay with the creator. */
  declined: boolean;
}) {
  const [message, setMessage] = useState<string | null>(null);
  // Everyone watches in the page. The restaurant (and admins) can also download; the
  // creator already has the original.
  const canDownload = role !== 'creator';

  async function download() {
    setMessage(null);
    // On web, open the tab during the tap: browsers block window.open after an await.
    const tab = Platform.OS === 'web' ? window.open('', '_blank') : null;
    const { data, error } = await supabase.storage
      .from(VIDEO_BUCKET)
      .createSignedUrl(video.storage_path, 60 * 60, { download: video.file_name ?? true });
    if (error) {
      tab?.close();
      return setMessage(error.message);
    }
    if (tab) tab.location.href = data.signedUrl;
    else if (Platform.OS === 'web') window.location.assign(data.signedUrl);
    else Linking.openURL(data.signedUrl);
  }

  // Videos are kept 30 days after delivery. Treat one as gone once its time is up, even
  // before the nightly cleanup has deleted the file.
  const expired = video.deleted_at !== null || new Date(video.expires_at) <= new Date();

  return (
    <Card>
      <ThemedText type="smallBold">
        Version {video.version}
      </ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {video.file_name ?? 'video'} · uploaded {formatDate(video.created_at)}
      </ThemedText>
      {video.creator_note ? (
        <ThemedText type="small">Creator&apos;s note: “{video.creator_note}”</ThemedText>
      ) : null}
      {declined ? (
        <ThemedText type="small" themeColor="textSecondary">
          You declined this video and closed the collab, so it isn&apos;t available to you.
        </ThemedText>
      ) : expired ? (
        <ThemedText type="small" themeColor="textSecondary">
          Deleted {formatDate(video.deleted_at ?? video.expires_at)}. Videos are kept for 30
          days after delivery.
        </ThemedText>
      ) : (
        <>
          <ThemedText type="small" themeColor="textSecondary">
            {video.expires_at === 'infinity'
              ? // Showcased videos never expire (migration 0025).
                'Kept while it’s in the restaurant’s Showcase'
              : `Available until ${formatDate(video.expires_at)}${
                  role === 'restaurant' ? '. Download a copy before then to keep it.' : ''
                }`}
          </ThemedText>
          <VideoPreview key={video.storage_path} storagePath={video.storage_path} />
          {canDownload ? (
            <Button label="Download full quality" variant="secondary" onPress={download} />
          ) : null}
        </>
      )}
      {message ? <Message>{message}</Message> : null}
    </Card>
  );
}

/** The buttons for whatever this side can do next, given the collab's status. */
function Actions({
  collab,
  terms,
  role,
  reload,
  restaurantHours,
  requests,
  names,
}: {
  collab: Collab;
  terms: ContentTerms;
  role: UserRole;
  reload: () => void;
  restaurantHours: WeeklyAvailability;
  requests: CollabRequest[];
  names: Record<string, string>;
}) {
  // Opened from a menu or hours warning: start the ending card with this reason picked.
  const params = useLocalSearchParams<{ end?: string; note?: string }>();
  const today = todayIso();
  const closed = (day: string) => !isOpenOn(restaurantHours, day);
  const closedNote = describeAvailability(restaurantHours).length ? (
    <ThemedText type="small" themeColor="textSecondary">
      Greyed-out days are when the restaurant is closed. Open: {describeAvailability(restaurantHours).join(' · ')}
    </ThemedText>
  ) : null;
  // The creator taps their visit day on a calendar (YYYY-MM-DD). Only days inside the
  // visit window, from today on, can be picked. The new deadline is typed as MM/DD/YYYY.
  const firstVisitDay =
    collab.visit_window_start > today ? collab.visit_window_start : today;
  const windowPassed = firstVisitDay > collab.visit_window_end;
  const [visitDate, setVisitDate] = useState<string | null>(null);
  const [rescheduling, setRescheduling] = useState(false);
  const [newVisitDate, setNewVisitDate] = useState<string | null>(null);
  const [agreed, setAgreed] = useState(false);
  const [note, setNote] = useState('');
  const [newDeadline, setNewDeadline] = useState(
    formatDate(addDays(collab.delivery_deadline, 7)),
  );
  const [postUrl, setPostUrl] = useState(collab.creator_post_url ?? '');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function act(name: string, args: Record<string, unknown>) {
    setBusy(true);
    setMessage(null);
    try {
      await rpc(name, { collab: collab.id, ...args });
      setNote('');
      reload();
      return true;
    } catch (error) {
      setMessage(errorMessage(error));
      return false;
    } finally {
      setBusy(false);
    }
  }

  const isCreator = role === 'creator';
  const isRestaurant = role === 'restaurant';
  const overdue = collab.delivery_deadline < today;
  const content: ReactNode[] = [];
  const mySide = isCreator ? 'creator' : 'restaurant';
  // The other side refused this side's request: any penalty for ending is the admins' call.
  const afterRefusal = requests.some((r) => r.from_side === mySide && r.status === 'declined');
  const endProps = { restaurantHours, afterRefusal, onEnded: reload };

  content.push(
    <ChangeRequests
      key="requests"
      collab={collab}
      role={role}
      requests={requests}
      names={names}
      restaurantHours={restaurantHours}
      reload={reload}
    />,
  );

  if (collab.status === 'offered' && isCreator) {
    content.push(
      <Card key="accept">
        <ThemedText type="smallBold">Accept this offer</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          Read the menu{collab.collab_terms ? ', the collab terms' : ''} and the content terms
          below. If you accept, pick when you&apos;ll visit.
        </ThemedText>
        <ThemedText type="smallBold">When will you visit?</ThemedText>
        {windowPassed ? (
          <ThemedText type="small" themeColor="textSecondary">
            The visit window ({formatDate(collab.visit_window_start)} –{' '}
            {formatDate(collab.visit_window_end)}) has passed, so this offer can&apos;t be
            accepted any more.
          </ThemedText>
        ) : (
          <>
            <ThemedText type="small" themeColor="textSecondary">
              The restaurant can host you {formatDate(collab.visit_window_start)} –{' '}
              {formatDate(collab.visit_window_end)}. Tap the day you&apos;ll go. Your video is
              due {formatDate(collab.delivery_deadline)}, marked in red.
            </ThemedText>
            <DatePicker
              value={visitDate}
              onChange={setVisitDate}
              minDate={firstVisitDay}
              maxDate={collab.visit_window_end}
              markers={[{ day: collab.delivery_deadline, label: 'Video due' }]}
              describe={(day) => `Visit on ${formatDate(day)}`}
              isClosed={closed}
            />
            {closedNote}
          </>
        )}
        <Button
          label={
            collab.collab_terms
              ? agreed
                ? `✓ You accept the collab terms and content terms (v${terms.version})`
                : 'I accept the collab terms and content terms below'
              : agreed
                ? `✓ You accept the content terms (v${terms.version})`
                : 'I accept the content terms below'
          }
          variant={agreed ? 'primary' : 'secondary'}
          onPress={() => setAgreed((a) => !a)}
        />
        <Button
          label="Accept and book"
          disabled={busy || !agreed || !visitDate || windowPassed}
          onPress={() =>
            act('respond_to_offer', {
              accept: true,
              chosen_visit_date: visitDate,
              accepted_terms_version: terms.version,
            })
          }
        />
      </Card>,
      <EndCollab key="decline" collab={collab} kind="decline_offer" {...endProps} />,
    );
  }

  if (collab.status === 'offered' && isRestaurant) {
    content.push(
      <EndCollab key="withdraw" collab={collab} kind="withdraw_offer" {...endProps} />,
    );
  }

  if (collab.status === 'booked') {
    // The visit day has come (or the creator was given another day, case 7).
    if (
      isRestaurant &&
      (collab.rebook_needed || (collab.visit_date && collab.visit_date <= today))
    ) {
      content.push(
        <VisitCheck
          key="visit"
          collab={collab}
          creatorName={names[collab.creator_id]}
          onDone={reload}
        />,
      );
    }
    if (isCreator && collab.rebook_needed) {
      content.push(
        <PickAnotherDay
          key="another-day"
          collab={collab}
          restaurantName={names[collab.restaurant_id]}
          restaurantHours={restaurantHours}
          onDone={reload}
        />,
      );
    }
    if (isCreator && !windowPassed && !collab.rebook_needed) {
      content.push(
        rescheduling ? (
          <Card key="reschedule">
            <ThemedText type="smallBold">Pick a new visit day</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              The restaurant can host you {formatDate(collab.visit_window_start)} –{' '}
              {formatDate(collab.visit_window_end)}. Your video is still due{' '}
              {formatDate(collab.delivery_deadline)}, marked in red.
            </ThemedText>
            <DatePicker
              value={newVisitDate}
              onChange={setNewVisitDate}
              minDate={firstVisitDay}
              maxDate={collab.visit_window_end}
              markers={[{ day: collab.delivery_deadline, label: 'Video due' }]}
              describe={(day) => `Visit on ${formatDate(day)}`}
              isClosed={closed}
            />
            {closedNote}
            <Button
              label="Save new date"
              disabled={busy || !newVisitDate || newVisitDate === collab.visit_date}
              onPress={async () => {
                if (await act('reschedule_visit', { new_visit_date: newVisitDate })) {
                  setRescheduling(false);
                }
              }}
            />
            <Button
              label="Keep my current date"
              variant="secondary"
              disabled={busy}
              onPress={() => setRescheduling(false)}
            />
          </Card>
        ) : (
          <Button
            key="reschedule"
            label="Reschedule visit"
            variant="secondary"
            disabled={busy}
            onPress={() => {
              setNewVisitDate(collab.visit_date);
              setRescheduling(true);
            }}
          />
        ),
      );
    }
    if (role !== 'admin') {
      content.push(
        <EndCollab
          key="cancel"
          collab={collab}
          kind={isCreator ? 'creator_before_visit' : 'restaurant_before_visit'}
          {...endProps}
          initialReason={isRestaurant ? (params.end ?? null) : null}
          initialNote={isRestaurant ? (params.note ?? '') : ''}
          startOpen={isRestaurant && !!params.end}
        />,
      );
    }
  }

  // Case 13 (and case 10: after the visit, it's the restaurant's only way out).
  if (
    role !== 'admin' &&
    ['booked', 'visited', 'revision_requested'].includes(collab.status)
  ) {
    content.push(
      <CancelByAgreement
        key="agree"
        collab={collab}
        role={role}
        restaurantHours={restaurantHours}
        onDone={reload}
      />,
    );
  }

  if ((collab.status === 'visited' || collab.status === 'revision_requested') && isCreator) {
    content.push(
      <VideoUpload key="upload" collabId={collab.id} onDelivered={reload} />,
      <EndCollab key="withdraw" collab={collab} kind="creator_after_visit" {...endProps} />,
    );
  }

  if ((collab.status === 'visited' || collab.status === 'revision_requested') && isRestaurant && overdue) {
    content.push(
      <Card key="overdue">
        <ThemedText type="smallBold">The video is overdue</ThemedText>
        {!collab.deadline_extended ? (
          <>
            <TextField
              label="New deadline (you can extend once)"
              placeholder={DATE_PLACEHOLDER}
              keyboardType="numbers-and-punctuation"
              value={newDeadline}
              onChangeText={setNewDeadline}
            />
            <Button
              label="Extend deadline"
              disabled={busy || !parseDate(newDeadline)}
              onPress={() => act('extend_deadline', { new_deadline: parseDate(newDeadline) })}
            />
          </>
        ) : null}
        <Button
          label="Close collab"
          variant="secondary"
          disabled={busy}
          onPress={() => act('close_overdue', {})}
        />
      </Card>,
    );
  }

  if (collab.status === 'delivered' && isRestaurant) {
    const canRevise = collab.revision_count === 0;
    const finalVersion = collab.revision_count >= 2;
    content.push(
      <Card key="review">
        <ThemedText type="smallBold">Review the video</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {canRevise
            ? 'Watch it below. Approve it, or request one revision with a note.'
            : finalVersion
              ? 'This is the final version. Approve it, or decline and close the collab.'
              : 'This is the revised video. Approve it, or decline it: then give one more chance or close the collab.'}
        </ThemedText>
        {collab.delivered_at ? (
          <ThemedText type="small" themeColor="textSecondary">
            Review by {formatDate(addDays(collab.delivered_at.slice(0, 10), 7))}. After that the
            video is approved automatically.
          </ThemedText>
        ) : null}
        <Button
          label="Approve"
          disabled={busy}
          onPress={() => act('review_video', { decision: 'approve' })}
        />
        {canRevise ? (
          <>
            <TextField
              placeholder="What should change?"
              multiline
              value={note}
              onChangeText={setNote}
            />
            <Button
              label="Request revision"
              variant="secondary"
              disabled={busy || !note.trim()}
              onPress={() => act('review_video', { decision: 'revise', note: note.trim() })}
            />
          </>
        ) : (
          <EndCollab
            collab={collab}
            kind="close"
            inline
            {...endProps}
            extraWarning="Declining closes the collab: you won't be able to watch, download or showcase the video."
          />
        )}
      </Card>,
    );
  }

  if (collab.status === 'approved' && isCreator) {
    content.push(
      <Card key="post">
        <ThemedText type="smallBold">Posted it yourself? (optional)</ThemedText>
        <TextField
          placeholder="Link to your post"
          autoCapitalize="none"
          keyboardType="url"
          value={postUrl}
          onChangeText={setPostUrl}
        />
        <Button
          label="Save link"
          variant="secondary"
          disabled={busy}
          onPress={() =>
            postUrl.trim() && !isWebUrl(postUrl)
              ? setMessage('Use a full link starting with https://')
              : act('set_creator_post_url', { url: postUrl })
          }
        />
      </Card>,
    );
  }

  if (content.length === 0 && !message) return null;
  return (
    <View style={styles.actions}>
      {content}
      {message ? <Message>{message}</Message> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    gap: Spacing.two,
  },
  actions: {
    gap: Spacing.three,
  },
});
