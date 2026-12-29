import { type Href, router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AccountWarnings } from '@/components/account-warnings';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { HorizontalScroll } from '@/components/horizontal-scroll';
import { CollabLists } from '@/components/home/collab-lists';
import { type CreatorMatch, CreatorStats } from '@/components/home/creator-stats';
import { LoadView } from '@/components/load-view';
import { hasHours } from '@/components/no-hours-warning';
import { Message } from '@/components/message';
import { loadScores } from '@/components/ratings';
import { Screen } from '@/components/screen';
import { Section } from '@/components/section';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { errorMessage, unwrap, useLoad } from '@/hooks/use-load';
import { type AvatarInfo, loadAvatars } from '@/lib/avatar';
import { describeBudget, loadBudget } from '@/lib/budget';
import { isEnded } from '@/lib/collab-status';
import { hoursOverlap } from '@/lib/availability';
import { compatibility } from '@/lib/compatibility';
import { loadCollabs, loadNames } from '@/lib/queries';
import { rpc, supabase } from '@/lib/supabase';
import type { CreatorPlatform, CreatorProfile, Pair, RestaurantProfile } from '@/lib/types';
import { useAuth } from '@/providers/auth-provider';

type WorkAgainRow = {
  other_id: string;
  again: boolean;
  answered_at: string;
  removed_from_list_at: string | null;
};

/**
 * Creators the restaurant said it would work with again (its latest answer about them is
 * yes) and hasn't taken off its list. Newest answer first.
 */
function pastCreatorIds(rows: WorkAgainRow[]) {
  const latest = new Map<string, WorkAgainRow>();
  for (const row of rows) {
    const seen = latest.get(row.other_id);
    if (!seen || row.answered_at > seen.answered_at) latest.set(row.other_id, row);
  }
  return [...latest.values()]
    .filter((r) => r.again && !r.removed_from_list_at)
    .sort((a, b) => b.answered_at.localeCompare(a.answered_at))
    .map((r) => r.other_id);
}

export function RestaurantHome() {
  const { session } = useAuth();
  const userId = session!.user.id;

  const { state, reload } = useLoad(async () => {
    const [collabs, pairs, restaurant, creators, platforms, ignored, answers, myRatings] =
      await Promise.all([
        loadCollabs(),
        supabase.from('pairs').select('*').eq('restaurant_id', userId).order('created_at'),
        supabase
          .from('restaurant_profiles')
          .select('cuisines, seeking_platforms, min_audience, hours')
          .eq('user_id', userId)
          .single(),
        // Only approved creators are readable, so this is everyone a restaurant could work with.
        supabase
          .from('creator_profiles')
          .select('user_id, cuisines, city, weekly_availability, accepting_offers'),
        supabase.from('creator_platforms').select('creator_id, platform, site_name, follower_count'),
        // Creators either side said they wouldn't work with again (migration 0020).
        rpc('my_ignored_users') as Promise<string[] | null>,
        supabase
          .from('work_again')
          .select('other_id, again, answered_at, removed_from_list_at')
          .eq('user_id', userId),
        // The stars this restaurant gave, for "your average rating" on past creators.
        supabase.from('collab_ratings').select('ratee_id, stars').eq('rater_id', userId),
      ]);
    const ignoredIds = new Set(ignored ?? []);
    const pairRows = unwrap(pairs) as Pair[];
    const creatorRows = (
      unwrap(creators) as Pick<
        CreatorProfile,
        'user_id' | 'cuisines' | 'city' | 'weekly_availability' | 'accepting_offers'
      >[]
    ).filter((c) => !ignoredIds.has(c.user_id));
    const platformRows = unwrap(platforms) as Pick<
      CreatorPlatform,
      'creator_id' | 'platform' | 'site_name' | 'follower_count'
    >[];
    const me = unwrap(restaurant) as Pick<
      RestaurantProfile,
      'cuisines' | 'seeking_platforms' | 'min_audience' | 'hours'
    >;
    const [names, scores, avatars, budget] = await Promise.all([
      loadNames([...pairRows.map((p) => p.creator_id), ...creatorRows.map((c) => c.user_id)]),
      loadScores(creatorRows.map((c) => c.user_id)),
      loadAvatars(creatorRows.map((c) => c.user_id)),
      loadBudget(),
    ]);

    // Every creator with how well they fit. Audience is followers across all their platforms.
    const all: CreatorMatch[] = creatorRows.map((creator) => {
      const theirPlatforms = platformRows
        .filter((p) => p.creator_id === creator.user_id)
        .sort((a, b) => (b.follower_count ?? 0) - (a.follower_count ?? 0));
      return {
        creatorId: creator.user_id,
        city: creator.city,
        fit: compatibility(me, creator, theirPlatforms),
        // Shown on the card but not part of the match percentage.
        hoursOverlap: hoursOverlap(me.hours, creator.weekly_availability),
        hoursSet: hasHours(creator.weekly_availability),
        accepting: creator.accepting_offers !== false,
        platforms: theirPlatforms,
        followers: theirPlatforms.reduce((sum, p) => sum + (p.follower_count ?? 0), 0),
        score: scores[creator.user_id] ?? null,
        pair: pairRows.find((p) => p.creator_id === creator.user_id) ?? null,
      };
    });

    // Past creators get their own list, so they're left out of the suggestions.
    const pastIds = pastCreatorIds(unwrap(answers) as WorkAgainRow[]);
    const past = pastIds
      .map((id) => all.find((c) => c.creatorId === id))
      .filter((c): c is CreatorMatch => Boolean(c));
    const pastSet = new Set(past.map((c) => c.creatorId));

    const ratings: Record<string, { average: number; count: number }> = {};
    for (const r of unwrap(myRatings) as { ratee_id: string; stars: number }[]) {
      const entry = (ratings[r.ratee_id] ??= { average: 0, count: 0 });
      entry.average = (entry.average * entry.count + r.stars) / (entry.count + 1);
      entry.count += 1;
    }

    // Suggestions: most compatible first, ties to the bigger audience, then by name.
    // Creators below the restaurant's minimum audience (if it set one) are left out.
    const minAudience = me.min_audience ?? 0;
    // Creators without availability (0023) or with offers paused (0024) can't get offers, so
    // they aren't suggested.
    const others = all.filter((c) => !pastSet.has(c.creatorId) && c.hoursSet && c.accepting);
    const ranked = others
      // Creators an admin paired with the restaurant always show.
      .filter((c) => c.pair || c.followers >= minAudience)
      .sort(
        (a, b) =>
          (b.fit.percent ?? 0) - (a.fit.percent ?? 0) ||
          b.followers - a.followers ||
          names[a.creatorId].localeCompare(names[b.creatorId]),
      );

    return {
      collabs,
      ranked,
      past,
      ratings,
      avatars,
      hidden: others.length - ranked.length,
      minAudience,
      names,
      budget,
    };
  }, [userId]);

  return (
    <Screen title="Your collabs">
      <AccountWarnings />
      <LoadView state={state}>
        {({ collabs, ranked, past, ratings, avatars, hidden, minAudience, names, budget }) => {
          // Creators with an offer or collab still open; only one at a time per creator.
          const busy = new Set(collabs.filter((c) => !isEnded(c.status)).map((c) => c.creator_id));
          // They're left out of the suggestions until that collab is finished; it's listed
          // above with the other collabs.
          const suggestions = ranked.filter((c) => !busy.has(c.creatorId));
          const inProgress = ranked.length - suggestions.length;
          const sendOffer = (creatorId: string) =>
            router.push({ pathname: '/offer/new', params: { creator: creatorId } });

          return (
            <>
              {budget.budget_cents === null ? (
                // No budget yet: offers still send freely, but nudge them to set one.
                <Card>
                  <ThemedText type="smallBold">Set a monthly budget</ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">
                    Tell us the most you want comped food to cost you each month, and we&apos;ll
                    warn you before an offer goes over it. Only your restaurant sees it.
                  </ThemedText>
                  <View style={styles.nudgeButton}>
                    <Button
                      label="Set a budget"
                      variant="secondary"
                      onPress={() => router.push('/more/profile' as Href)}
                    />
                  </View>
                </Card>
              ) : (
                <ThemedText type="small" themeColor="textSecondary">
                  Monthly budget: {describeBudget(budget)}
                </ThemedText>
              )}

              <CollabLists
                collabs={collabs}
                role="restaurant"
                names={names}
                otherSide={(c) => c.creator_id}
              />

              {past.length ? (
                <Section title="Past creators">
                  <ThemedText type="small" themeColor="textSecondary">
                    Creators you said you&apos;d work with again. Tap one to see your collabs
                    together.
                  </ThemedText>
                  <HorizontalScroll contentContainerStyle={styles.pastRow}>
                    {past.map((creator) => (
                      <PastCreatorCard
                        key={creator.creatorId}
                        creator={creator}
                        name={names[creator.creatorId]}
                        avatar={avatars[creator.creatorId]}
                        rating={ratings[creator.creatorId]}
                        collabCount={
                          collabs.filter((c) => c.creator_id === creator.creatorId).length
                        }
                        busy={busy.has(creator.creatorId)}
                        onOffer={() => sendOffer(creator.creatorId)}
                        onRemoved={reload}
                      />
                    ))}
                  </HorizontalScroll>
                </Section>
              ) : null}

              <Section title="Creators for you">
                <ThemedText type="small" themeColor="textSecondary">
                  Most compatible first. The match is how many of your food types and wanted
                  platforms each creator has. Send any of them an offer; once they accept,
                  you&apos;re paired.
                </ThemedText>
                {hidden ? (
                  <ThemedText type="small" themeColor="textSecondary">
                    {hidden === 1 ? '1 creator is' : `${hidden} creators are`} hidden for having
                    fewer than {minAudience.toLocaleString('en-US')} followers, your minimum
                    audience. You can change it in your profile.
                  </ThemedText>
                ) : null}
                {inProgress ? (
                  <ThemedText type="small" themeColor="textSecondary">
                    {inProgress === 1
                      ? "1 creator you're working with right now is"
                      : `${inProgress} creators you're working with right now are`}{' '}
                    left out until that collab is finished.
                  </ThemedText>
                ) : null}
                {suggestions.length === 0 ? (
                  <Message>
                    {inProgress || past.length
                      ? 'No other creators to suggest right now.'
                      : hidden
                        ? 'No creators meet your minimum audience yet.'
                        : "No approved creators yet. They'll show up here."}
                  </Message>
                ) : (
                  suggestions.map((creator) => (
                    <Card key={creator.creatorId}>
                      <CreatorStats
                        creator={creator}
                        name={names[creator.creatorId]}
                        avatar={avatars[creator.creatorId]}
                      />
                      <View style={styles.actions}>
                        <Button
                          label="View profile and samples"
                          variant="secondary"
                          onPress={() => router.push(`/account/${creator.creatorId}`)}
                        />
                        <Button
                          label="Send offer"
                          onPress={() => sendOffer(creator.creatorId)}
                        />
                      </View>
                    </Card>
                  ))
                )}
              </Section>
            </>
          );
        }}
      </LoadView>
    </Screen>
  );
}

function PastCreatorCard({
  creator,
  name,
  avatar,
  rating,
  collabCount,
  busy,
  onOffer,
  onRemoved,
}: {
  creator: CreatorMatch;
  name: string;
  avatar: AvatarInfo | undefined;
  rating: { average: number; count: number } | undefined;
  collabCount: number;
  busy: boolean;
  onOffer: () => void;
  onRemoved: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function remove() {
    setMessage(null);
    try {
      await rpc('remove_past_partner', { other: creator.creatorId });
      onRemoved();
    } catch (error) {
      setMessage(errorMessage(error));
    }
  }

  return (
    <View style={styles.pastCard}>
      <Card>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Your collabs with ${name}`}
          onPress={() => router.push(`/creator-history/${creator.creatorId}` as Href)}
          style={({ pressed }) => [styles.pastBody, pressed && styles.pressed]}>
          <CreatorStats creator={creator} name={name} avatar={avatar} />
          <ThemedText type="smallBold">
            {rating
              ? `Your average rating: ${rating.average.toFixed(1)} ★ (${rating.count} ${rating.count === 1 ? 'rating' : 'ratings'})`
              : 'You haven’t rated them yet'}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {collabCount} {collabCount === 1 ? 'collab' : 'collabs'} together
            {busy ? ' · collab in progress' : ''} · Tap to see your history
          </ThemedText>
        </Pressable>
        <View style={styles.actions}>
          {!busy && creator.hoursSet && creator.accepting ? (
            <Button
              label="Send offer"
              onPress={onOffer}
            />
          ) : null}
          {confirming ? (
            <>
              <ThemedText type="small" themeColor="textSecondary">
                Take {name} off your past creators? They&apos;ll go back into your suggestions.
              </ThemedText>
              <Button label="Yes, remove" onPress={remove} />
              <Button label="Keep them" variant="secondary" onPress={() => setConfirming(false)} />
            </>
          ) : (
            <Button
              label="Remove from past creators"
              variant="secondary"
              onPress={() => setConfirming(true)}
            />
          )}
          {message ? <Message>{message}</Message> : null}
        </View>
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  nudgeButton: {
    marginTop: Spacing.two,
  },
  actions: {
    gap: Spacing.two,
    marginTop: Spacing.two,
  },
  pastRow: {
    gap: Spacing.three,
    paddingBottom: Spacing.two,
  },
  pastCard: {
    width: 300,
  },
  pastBody: {
    gap: Spacing.one,
  },
  pressed: {
    opacity: 0.7,
  },
});
