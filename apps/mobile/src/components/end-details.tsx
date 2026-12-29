import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { LoadView } from '@/components/load-view';
import { Message } from '@/components/message';
import { Section } from '@/components/section';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { errorMessage, unwrap, useLoad } from '@/hooks/use-load';
import { useTheme } from '@/hooks/use-theme';
import { addDays, formatDate, todayIso } from '@/lib/collab-status';
import { ChipSelect } from '@/components/chip-select';
import { endReasonLabel, NO_SHOW_DISPUTE_REASONS } from '@/lib/end-reasons';
import { rpc, supabase } from '@/lib/supabase';
import type { Collab, UserRole } from '@/lib/types';

type Review = {
  kind:
    | 'close'
    | 'creator_withdrew'
    | 'restaurant_cancelled'
    | 'creator_withdrew_after_visit'
    | 'no_show_dispute'
    | 'admin_cancel';
  /** The creator's reason and note when disputing a no-show (0046). */
  dispute_reason: string | null;
  dispute_note: string | null;
  urgent: boolean;
  status: 'open' | 'ruled';
  penalty_to: 'creator' | 'restaurant' | null;
  automatic: boolean;
  /** The ending came after the other side refused this person's request (0045). */
  after_refusal: boolean;
  note: string | null;
  ruled_at: string | null;
};

type SafetyReport = { reporter_id: string | null; note: string; created_at: string };

const ENDED = ['declined', 'cancelled', 'closed', 'no_show'];

/**
 * On a collab that someone ended (migration 0044): who ended it and why, the admin's
 * decision on any penalty, and for admins the safety report and the buttons to decide.
 */
export function EndDetails({
  collab,
  role,
  myId,
  names,
}: {
  collab: Collab;
  role: UserRole;
  myId: string;
  names: Record<string, string>;
}) {
  const ended = ENDED.includes(collab.status);
  const { state, reload } = useLoad(async () => {
    if (!ended) return null;
    const [review, reports] = await Promise.all([
      supabase.from('collab_reviews').select('*').eq('collab_id', collab.id).maybeSingle(),
      // Admins read every report; a reporter only their own.
      supabase
        .from('safety_reports')
        .select('reporter_id, note, created_at')
        .eq('collab_id', collab.id)
        .order('created_at'),
    ]);
    return {
      review: unwrap(review) as Review | null,
      reports: (unwrap(reports) ?? []) as SafetyReport[],
    };
  }, [collab.id, ended]);

  if (!ended) return null;
  const reason =
    endReasonLabel(collab.end_reason) ??
    (collab.status === 'no_show' ? endReasonLabel('no_show') : null);
  const creator = names[collab.creator_id] ?? 'The creator';
  const restaurant = names[collab.restaurant_id] ?? 'The restaurant';
  const who =
    collab.ended_by === 'creator'
      ? creator
      : collab.ended_by === 'restaurant'
        ? restaurant
        : null;
  // Cancelled by MeGoWeGo (cases 15 and 16): only admins see why.
  const byAdmin = collab.ended_by === 'admin' && role !== 'admin';
  // A safety reason's label is shown, but its note stays with the admins.
  const title = collab.status === 'closed' ? 'Closed because' : 'Why it ended';

  return (
    <Section title={title}>
      <Card>
        {who ? (
          <ThemedText type="small" themeColor="textSecondary">
            Ended by {who}
            {collab.ended_at ? ` on ${formatDate(collab.ended_at.slice(0, 10))}` : ''}
          </ThemedText>
        ) : null}
        {byAdmin ? (
          <ThemedText type="small">This collab was cancelled by MeGoWeGo.</ThemedText>
        ) : reason ? (
          <ThemedText type="smallBold">{reason}</ThemedText>
        ) : null}
        {byAdmin ? null : collab.close_reason ? (
          <ThemedText type="small">{collab.close_reason}</ThemedText>
        ) : !reason ? (
          <ThemedText type="small" themeColor="textSecondary">
            No reason was given.
          </ThemedText>
        ) : null}
        <DeclineReplyView collab={collab} role={role} creator={creator} />
      </Card>
      <LoadView state={state}>
        {(data) =>
          data ? (
            <>
              <Reports
                reports={data.reports}
                isAdmin={role === 'admin'}
                myId={myId}
              />
              {!data.review && collab.status === 'no_show' && role === 'creator' ? (
                <DisputeNoShow collab={collab} onDone={reload} />
              ) : null}
              {data.review ? (
                <ReviewCard
                  collabId={collab.id}
                  review={data.review}
                  isAdmin={role === 'admin'}
                  creator={creator}
                  restaurant={restaurant}
                  onChanged={reload}
                />
              ) : null}
            </>
          ) : null
        }
      </LoadView>
    </Section>
  );
}

/** What the creator asked for when declining an offer (case 1, migration 0045). */
function DeclineReplyView({
  collab,
  role,
  creator,
}: {
  collab: Collab;
  role: UserRole;
  creator: string;
}) {
  const reply = collab.decline_reply;
  if (!reply) return null;
  const asked =
    reply.type === 'dishes'
      ? `${creator} would rather feature: ${reply.dishes.join(', ')}.`
      : reply.type === 'dates'
        ? `${creator} is free ${formatDate(reply.start)} – ${formatDate(reply.end)}.`
        : reply.type === 'bigger_comp'
          ? `${creator} asked for a bigger comp (see the note above).`
          : `${creator} asked for different terms (see the note above).`;
  return (
    <>
      <ThemedText type="smallBold">What they asked for</ThemedText>
      <ThemedText type="small">{asked}</ThemedText>
      {role === 'restaurant' ? (
        <Button
          label="Send a new offer"
          onPress={() =>
            router.push({
              pathname: '/offer/new',
              params: { creator: collab.creator_id, from: collab.id },
            })
          }
        />
      ) : null}
    </>
  );
}

/** Case 7: the creator says the no-show isn't right, within 7 days. Admins decide. */
function DisputeNoShow({ collab, onDone }: { collab: Collab; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  // Disputes are open for 7 days after the no-show was reported.
  const lastDay = addDays(collab.ended_at?.slice(0, 10) ?? todayIso(), 7);
  if (todayIso() > lastDay) return null;

  if (!open) {
    return (
      <Card>
        <ThemedText type="small">
          Think this no-show is wrong? You can dispute it until{' '}
          {formatDate(lastDay)}.
        </ThemedText>
        <Button label="This isn't right" variant="secondary" onPress={() => setOpen(true)} />
      </Card>
    );
  }

  const label = (code: string | null) => NO_SHOW_DISPUTE_REASONS.find((r) => r.code === code)?.label;
  const needsNote = reason === 'other';

  async function send() {
    setBusy(true);
    setMessage(null);
    try {
      await rpc('dispute_no_show', { collab: collab.id, reason, note: note.trim() || null });
      onDone();
    } catch (error) {
      setMessage(errorMessage(error));
      setBusy(false);
    }
  }

  return (
    <Card>
      <ThemedText type="smallBold">What happened?</ThemedText>
      <ChipSelect
        options={NO_SHOW_DISPUTE_REASONS.map((r) => r.label)}
        selected={reason ? [label(reason)!] : []}
        onChange={(next) => {
          const picked = next.find((n) => n !== label(reason));
          setReason(NO_SHOW_DISPUTE_REASONS.find((r) => r.label === picked)?.code ?? null);
        }}
      />
      <TextField
        placeholder={needsNote ? 'Tell us what happened (required)' : 'Add details (optional)'}
        multiline
        maxLength={1000}
        value={note}
        onChangeText={setNote}
      />
      <ThemedText type="small" themeColor="textSecondary">
        An admin reviews it. If they overturn the no-show, your 0.5 comes back and the
        restaurant loses 0.5. Until then, the no-show stands.
      </ThemedText>
      {message ? <Message>{message}</Message> : null}
      <Button
        label={busy ? 'Sending…' : 'Send to an admin'}
        disabled={busy || !reason || (needsNote && !note.trim())}
        onPress={send}
      />
      <Button label="Leave it" variant="secondary" disabled={busy} onPress={() => setOpen(false)} />
    </Card>
  );
}

function Reports({
  reports,
  isAdmin,
  myId,
}: {
  reports: SafetyReport[];
  isAdmin: boolean;
  myId: string;
}) {
  const theme = useTheme();
  if (isAdmin) {
    return reports.length ? (
      <View style={[styles.report, { borderColor: theme.danger }]}>
        <ThemedText type="smallBold" style={{ color: theme.danger }}>
          Safety report (only admins see this)
        </ThemedText>
        {reports.map((r) => (
          <ThemedText key={r.created_at} type="small">
            {r.note}
          </ThemedText>
        ))}
      </View>
    ) : null;
  }
  if (reports.some((r) => r.reporter_id === myId)) {
    return (
      <ThemedText type="small" themeColor="textSecondary">
        You reported a safety concern. Only MeGoWeGo admins can read it, and they&apos;ll follow
        up.
      </ThemedText>
    );
  }
  return null;
}

const KIND_HINT: Record<Review['kind'], string> = {
  close: 'Fair close: −0.5 to the creator. Unfair close: −0.5 to the restaurant.',
  creator_withdrew: 'The creator withdrew before the visit.',
  restaurant_cancelled: 'The restaurant cancelled before the visit.',
  creator_withdrew_after_visit: 'The creator withdrew after the visit, so the video never came.',
  admin_cancel: 'An admin cancelled this collab.',
  no_show_dispute:
    'The creator disputes the no-show. Uphold it: the no-show stays (−0.5 to the creator). Overturn it: the no-show is removed, and the restaurant loses 0.5.',
};

function ReviewCard({
  collabId,
  review,
  isAdmin,
  creator,
  restaurant,
  onChanged,
}: {
  collabId: string;
  review: Review;
  isAdmin: boolean;
  creator: string;
  restaurant: string;
  onChanged: () => void;
}) {
  const theme = useTheme();
  const [note, setNote] = useState(review.note ?? '');
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function decide(penalty: 'none' | 'creator' | 'restaurant') {
    setBusy(true);
    setMessage(null);
    try {
      await rpc('admin_rule_review', { collab: collabId, penalty, note: note.trim() || null });
      setEditing(false);
      onChanged();
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  const loser = review.penalty_to === 'creator' ? creator : restaurant;
  const dispute = review.kind === 'no_show_dispute';
  const verdict = dispute
    ? review.status === 'open'
      ? `${creator} disputes this no-show. An admin will decide. Until then, the no-show stands.`
      : review.penalty_to === 'creator'
        ? 'An admin reviewed the dispute and upheld the no-show.'
        : review.penalty_to === 'restaurant'
          ? `An admin overturned the no-show: ${creator}'s 0.5 is back, and ${restaurant}'s trust score is 0.5 lower.`
          : 'An admin overturned the no-show. No penalty for anyone.'
    : review.status === 'open'
      ? 'An admin will review this and decide whether anyone’s trust score is affected.'
      : review.penalty_to === null
        ? 'An admin reviewed this: no penalty for anyone.'
        : review.automatic
          ? `This took 0.5 off ${loser}'s trust score. An admin can still change that.`
          : `An admin reviewed this: ${loser}'s trust score is 0.5 lower.`;

  return (
    <Card>
      <ThemedText type="smallBold">
        Admin review{review.urgent && review.status === 'open' && isAdmin ? ' · Urgent' : ''}
      </ThemedText>
      <ThemedText
        type="small"
        style={review.penalty_to ? { color: theme.danger } : undefined}
        themeColor={review.penalty_to ? undefined : 'textSecondary'}>
        {verdict}
      </ThemedText>
      {dispute && review.dispute_reason ? (
        <ThemedText type="small">
          {creator}&apos;s dispute: {endReasonLabel(review.dispute_reason)}
          {review.dispute_note ? `. “${review.dispute_note}”` : ''}
        </ThemedText>
      ) : null}
      {review.after_refusal ? (
        <ThemedText type="small" themeColor="textSecondary">
          This ended after the other side said no to a requested change, so an admin decides.
          See the requests on this collab.
        </ThemedText>
      ) : null}
      {review.status === 'ruled' && !review.automatic && review.ruled_at ? (
        <ThemedText type="small" themeColor="textSecondary">
          Decided {formatDate(review.ruled_at.slice(0, 10))}
          {review.note ? `: ${review.note}` : '.'}
        </ThemedText>
      ) : null}

      {isAdmin && (review.status === 'open' || editing) ? (
        <>
          <ThemedText type="small" themeColor="textSecondary">
            {KIND_HINT[review.kind]} Both sides are told your decision.
          </ThemedText>
          <TextField
            placeholder="Note for both sides (optional)"
            multiline
            maxLength={1000}
            value={note}
            onChangeText={setNote}
          />
          {message ? <Message>{message}</Message> : null}
          <View style={styles.buttons}>
            {dispute ? (
              <>
                <Button
                  label="Uphold the no-show"
                  disabled={busy}
                  onPress={() => decide('creator')}
                />
                <Button
                  label="Overturn the no-show"
                  variant="secondary"
                  disabled={busy}
                  onPress={() => decide('restaurant')}
                />
              </>
            ) : (
              <>
                <Button label="No penalty" disabled={busy} onPress={() => decide('none')} />
                <Button
                  label={`−0.5 to ${creator}`}
                  variant="secondary"
                  disabled={busy}
                  onPress={() => decide('creator')}
                />
                <Button
                  label={`−0.5 to ${restaurant}`}
                  variant="secondary"
                  disabled={busy}
                  onPress={() => decide('restaurant')}
                />
              </>
            )}
            {editing ? (
              <Button
                label="Keep the decision"
                variant="secondary"
                disabled={busy}
                onPress={() => setEditing(false)}
              />
            ) : null}
          </View>
        </>
      ) : isAdmin ? (
        <Button label="Change decision" variant="secondary" onPress={() => setEditing(true)} />
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  report: {
    borderWidth: 1,
    borderRadius: Spacing.three,
    padding: Spacing.three,
    gap: Spacing.one,
  },
  buttons: {
    gap: Spacing.two,
  },
});
