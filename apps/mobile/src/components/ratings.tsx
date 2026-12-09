import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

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
import { rpc, supabase } from '@/lib/supabase';
import type { Collab, CollabStatus, UserRole } from '@/lib/types';

type Score = { average: number | null; ratings: number; missed: number; score: number | null };

/** Collabs that ended with a visit (or a missed one) can be rated. */
const RATABLE: CollabStatus[] = ['approved', 'closed', 'expired', 'no_show'];
/** Ratings close (and are revealed) this many days after the collab ends. */
const RATING_DAYS = 14;

const MISSED_TEXT: Record<string, string> = {
  no_show: "Creator didn't come in for the visit",
  late_video: 'Creator delivered the video late',
  late_visit_confirm: "Restaurant didn't confirm the visit within 3 days",
  late_video_review: "Restaurant didn't review the video within 7 days",
};

function plural(n: number, word: string) {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}

function stars(n: number) {
  return '★'.repeat(n) + '☆'.repeat(5 - n);
}

/** "4.3 ★ · 12 ratings · 1 missed deadline" for a creator or restaurant. */
export function ScoreSummary({ userId }: { userId: string }) {
  const { state } = useLoad(async () => {
    const rows = (await rpc('user_score', { target: userId })) as Score[] | null;
    return rows?.[0] ?? { average: null, ratings: 0, missed: 0, score: null };
  }, [userId]);

  return (
    <Section title="Rating">
      <LoadView state={state}>
        {(s) => (
          <Card>
            {s.score === null ? (
              <ThemedText type="smallBold">New: no ratings yet</ThemedText>
            ) : (
              <ThemedText type="smallBold">
                {Number(s.score).toFixed(1)} ★
              </ThemedText>
            )}
            <ThemedText type="small" themeColor="textSecondary">
              {plural(s.ratings, 'rating')}
              {s.average !== null ? ` (average ${Number(s.average).toFixed(1)})` : ''} ·{' '}
              {plural(s.missed, 'missed deadline')}
            </ThemedText>
            {s.missed > 0 ? (
              <ThemedText type="small" themeColor="textSecondary">
                Each missed deadline takes 0.5 off the score.
              </ThemedText>
            ) : null}
          </Card>
        )}
      </LoadView>
    </Section>
  );
}

type Rating = { rater_id: string; stars: number; comment: string | null };

/** Rate the other side once a collab is finished, and see what they said about you. */
export function CollabRating({
  collab,
  role,
  myId,
  otherName,
}: {
  collab: Collab;
  role: UserRole;
  myId: string;
  otherName: string;
}) {
  const { state, reload } = useLoad(async () => {
    const [ratings, missed] = await Promise.all([
      supabase.from('collab_ratings').select('rater_id, stars, comment').eq('collab_id', collab.id),
      supabase.from('missed_deadlines').select('kind').eq('collab_id', collab.id).order('created_at'),
    ]);
    return {
      ratings: unwrap(ratings) as Rating[],
      missed: (unwrap(missed) as { kind: string }[]).map((m) => m.kind),
    };
  }, [collab.id]);

  const ratable = RATABLE.includes(collab.status) && collab.ended_at !== null;

  return (
    <LoadView state={state}>
      {({ ratings, missed }) => {
        if (!ratable && missed.length === 0) return null;
        const mine = ratings.find((r) => r.rater_id === myId);
        const theirs = ratings.find((r) => r.rater_id !== myId);
        const closesOn = collab.ended_at ? addDays(collab.ended_at.slice(0, 10), RATING_DAYS) : null;
        const open = ratable && closesOn !== null && todayIso() <= closesOn;

        return (
          <Section title="Ratings">
            {missed.length ? (
              <Card>
                <ThemedText type="smallBold">Missed deadlines</ThemedText>
                {missed.map((kind) => (
                  <ThemedText key={kind} type="small" themeColor="textSecondary">
                    {MISSED_TEXT[kind] ?? kind}
                  </ThemedText>
                ))}
              </Card>
            ) : null}

            {ratable && role !== 'admin' ? (
              <>
                {mine ? (
                  <Card>
                    <ThemedText type="smallBold">You rated {otherName}</ThemedText>
                    <ThemedText type="small">{stars(mine.stars)}</ThemedText>
                    {mine.comment ? <ThemedText type="small">{mine.comment}</ThemedText> : null}
                  </Card>
                ) : open ? (
                  <RateForm collabId={collab.id} otherName={otherName} onDone={reload} />
                ) : (
                  <ThemedText type="small" themeColor="textSecondary">
                    Rating closed on {formatDate(closesOn)}.
                  </ThemedText>
                )}

                {theirs ? (
                  <Card>
                    <ThemedText type="smallBold">{otherName} rated you</ThemedText>
                    <ThemedText type="small">{stars(theirs.stars)}</ThemedText>
                    {theirs.comment ? (
                      <ThemedText type="small">{theirs.comment}</ThemedText>
                    ) : null}
                  </Card>
                ) : open ? (
                  <ThemedText type="small" themeColor="textSecondary">
                    You&apos;ll see {otherName}&apos;s rating of you once you&apos;ve both rated, or
                    on {formatDate(closesOn)}.
                  </ThemedText>
                ) : null}
              </>
            ) : null}

            {ratable && role === 'admin'
              ? ratings.map((r) => (
                  <Card key={r.rater_id}>
                    <ThemedText type="smallBold">
                      {r.rater_id === collab.creator_id ? 'Creator' : 'Restaurant'} gave{' '}
                      {stars(r.stars)}
                    </ThemedText>
                    {r.comment ? <ThemedText type="small">{r.comment}</ThemedText> : null}
                  </Card>
                ))
              : null}
          </Section>
        );
      }}
    </LoadView>
  );
}

function RateForm({
  collabId,
  otherName,
  onDone,
}: {
  collabId: string;
  otherName: string;
  onDone: () => void;
}) {
  const theme = useTheme();
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function submit() {
    setBusy(true);
    setMessage(null);
    try {
      await rpc('rate_collab', { collab: collabId, rating, note: comment.trim() || null });
      onDone();
    } catch (error) {
      setMessage(errorMessage(error));
      setBusy(false);
    }
  }

  return (
    <Card>
      <ThemedText type="smallBold">Rate {otherName}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        How did this collab go? They won&apos;t see your rating until they&apos;ve rated you too.
      </ThemedText>
      <View style={styles.stars} accessibilityRole="radiogroup">
        {[1, 2, 3, 4, 5].map((n) => (
          <Pressable
            key={n}
            onPress={() => setRating(n)}
            hitSlop={4}
            accessibilityRole="radio"
            accessibilityState={{ checked: rating === n }}
            accessibilityLabel={plural(n, 'star')}>
            <ThemedText style={[styles.star, { color: n <= rating ? theme.accent : theme.textSecondary }]}>
              {n <= rating ? '★' : '☆'}
            </ThemedText>
          </Pressable>
        ))}
      </View>
      <TextField
        placeholder="Comment (optional)"
        multiline
        value={comment}
        onChangeText={setComment}
      />
      {message ? <Message>{message}</Message> : null}
      <Button label={busy ? 'Saving…' : 'Submit rating'} disabled={busy || rating === 0} onPress={submit} />
    </Card>
  );
}

const styles = StyleSheet.create({
  stars: {
    flexDirection: 'row',
    gap: Spacing.two,
    paddingVertical: Spacing.one,
  },
  star: {
    fontSize: 32,
    lineHeight: 38,
  },
});
