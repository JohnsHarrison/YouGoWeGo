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

type Score = {
  average: number | null;
  ratings: number;
  missed: number;
  /** Endings an admin (or the app, for withdrawing after a visit) counted against them (0044). */
  review_penalties: number;
  /** Restaurants: closes past the first among their last 5 finished collabs. */
  extra_closes: number;
  score: number | null;
};

/** Collabs that ended with a visit (or a missed one) can be rated. */
const RATABLE: CollabStatus[] = ['approved', 'closed', 'expired', 'no_show'];
/** Ratings close (and are revealed) this many days after the collab ends. */
const RATING_DAYS = 14;

const MISSED_TEXT: Record<string, string> = {
  no_show: "Creator didn't come in for the visit",
  late_video: 'Creator delivered the video late',
  late_visit_confirm: "Restaurant didn't confirm the visit within 3 days",
};

function plural(n: number, word: string) {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}

function stars(n: number) {
  return '★'.repeat(n) + '☆'.repeat(5 - n);
}

/** A trust score's color: green from 4.0, and under 3.0 a warning that gets more serious as it drops. */
function scoreColor(score: number, theme: ReturnType<typeof useTheme>) {
  if (score < 2.0) return theme.danger; // 1.9 and below
  if (score < 2.5) return theme.warning; // 2.0–2.4
  if (score < 3.0) return theme.caution; // 2.5–2.9
  if (score >= 4.0) return theme.success; // 4.0 and up
  return theme.text; // 3.0–3.9
}

/** "Trust score 4.3 ★", or "⚠ 2.7 ★" in yellow, orange or red when it's below 3.0. */
export function TrustScore({ score }: { score: number | null }) {
  const theme = useTheme();
  if (score === null) {
    return (
      <ThemedText type="small" themeColor="textSecondary">
        Trust score: new, no ratings yet
      </ThemedText>
    );
  }
  const low = score < 3.0;
  return (
    <ThemedText type="small" themeColor="textSecondary">
      Trust score:{' '}
      <ThemedText type="smallBold" style={{ color: scoreColor(score, theme) }}>
        {low ? '⚠ ' : ''}
        {score.toFixed(1)} ★
      </ThemedText>
    </ThemedText>
  );
}

/** Each user's trust score (null = no ratings yet), by user id. */
export async function loadScores(userIds: string[]) {
  const entries = await Promise.all(
    [...new Set(userIds)].map(async (id) => {
      const rows = (await rpc('user_score', { target: id })) as Score[] | null;
      const score = rows?.[0]?.score;
      return [id, score === null || score === undefined ? null : Number(score)] as const;
    }),
  );
  return Object.fromEntries(entries) as Record<string, number | null>;
}

/** "4.3 ★ · 12 ratings · 1 missed deadline" for a creator or restaurant. */
export function ScoreSummary({ userId }: { userId: string }) {
  const { state } = useLoad(async () => {
    const rows = (await rpc('user_score', { target: userId })) as Score[] | null;
    return (
      rows?.[0] ?? {
        average: null,
        ratings: 0,
        missed: 0,
        review_penalties: 0,
        extra_closes: 0,
        score: null,
      }
    );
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
              {s.review_penalties > 0 ? ` · ${plural(s.review_penalties, 'review')} against` : ''}
              {s.extra_closes > 0 ? ` · ${plural(s.extra_closes, 'extra recent close')}` : ''}
            </ThemedText>
            {s.missed > 0 || s.review_penalties > 0 ? (
              <ThemedText type="small" themeColor="textSecondary">
                Each missed deadline, and each ended collab counted against you (by an admin, or
                for withdrawing after a visit), takes 0.5 off the score.
              </ThemedText>
            ) : null}
            {s.extra_closes > 0 ? (
              <ThemedText type="small" themeColor="textSecondary">
                You closed {s.extra_closes + 1} of your last 5 finished collabs. Each close after
                the first takes 0.25 off the score.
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
    const [ratings, missed, skips] = await Promise.all([
      supabase.from('collab_ratings').select('rater_id, stars, comment').eq('collab_id', collab.id),
      supabase.from('missed_deadlines').select('kind').eq('collab_id', collab.id).order('created_at'),
      // Only your own skip is readable (migration 0030).
      supabase.from('rating_skips').select('user_id').eq('collab_id', collab.id),
    ]);
    return {
      ratings: unwrap(ratings) as Rating[],
      missed: (unwrap(missed) as { kind: string }[]).map((m) => m.kind),
      skipped: (unwrap(skips) as { user_id: string }[]).some((x) => x.user_id === myId),
    };
  }, [collab.id, myId]);
  const [rateAnyway, setRateAnyway] = useState(false);

  const ratable = RATABLE.includes(collab.status) && collab.ended_at !== null;

  return (
    <LoadView state={state}>
      {({ ratings, missed, skipped }) => {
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
                ) : open && skipped && !rateAnyway ? (
                  <Card>
                    <ThemedText type="small" themeColor="textSecondary">
                      You skipped rating {otherName}. You can still rate them until{' '}
                      {formatDate(closesOn)}.
                    </ThemedText>
                    <Button
                      label="Rate anyway"
                      variant="secondary"
                      onPress={() => setRateAnyway(true)}
                    />
                  </Card>
                ) : open ? (
                  <RateForm
                    collabId={collab.id}
                    otherName={otherName}
                    closesOn={closesOn}
                    canSkip={!skipped}
                    onDone={() => {
                      setRateAnyway(false);
                      reload();
                    }}
                  />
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
  closesOn,
  canSkip,
  onDone,
}: {
  collabId: string;
  otherName: string;
  closesOn: string | null;
  /** False when they've already skipped and chose to rate anyway. */
  canSkip: boolean;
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

  async function skip() {
    setBusy(true);
    setMessage(null);
    try {
      await rpc('skip_rating', { collab: collabId });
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
        How did this collab go? Neither of you sees the other&apos;s rating until you&apos;ve both
        rated. If either of you skips, ratings are shown on {formatDate(closesOn)}.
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
      {canSkip ? (
        <Button label="Skip rating" variant="secondary" disabled={busy} onPress={skip} />
      ) : null}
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
