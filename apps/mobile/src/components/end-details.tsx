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
import { formatDate } from '@/lib/collab-status';
import { endReasonLabel } from '@/lib/end-reasons';
import { rpc, supabase } from '@/lib/supabase';
import type { Collab, UserRole } from '@/lib/types';

type Review = {
  kind: 'close' | 'creator_withdrew' | 'restaurant_cancelled' | 'creator_withdrew_after_visit';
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

const ENDED = ['declined', 'cancelled', 'closed'];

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
  const reason = endReasonLabel(collab.end_reason);
  const creator = names[collab.creator_id] ?? 'The creator';
  const restaurant = names[collab.restaurant_id] ?? 'The restaurant';
  const who =
    collab.ended_by === 'creator'
      ? creator
      : collab.ended_by === 'restaurant'
        ? restaurant
        : null;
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
        {reason ? <ThemedText type="smallBold">{reason}</ThemedText> : null}
        {collab.close_reason ? (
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
  const verdict =
    review.status === 'open'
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
