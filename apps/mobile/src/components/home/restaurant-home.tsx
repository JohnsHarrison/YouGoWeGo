import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Avatar } from '@/components/avatar';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { CollabLists } from '@/components/home/collab-lists';
import { LoadView } from '@/components/load-view';
import { Message } from '@/components/message';
import { loadScores, TrustScore } from '@/components/ratings';
import { Screen } from '@/components/screen';
import { Section } from '@/components/section';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { unwrap, useLoad } from '@/hooks/use-load';
import { useTheme } from '@/hooks/use-theme';
import { loadAvatars } from '@/lib/avatar';
import { isEnded } from '@/lib/collab-status';
import { compatibility } from '@/lib/compatibility';
import { loadCollabs, loadNames } from '@/lib/queries';
import { supabase } from '@/lib/supabase';
import type {
  Collab,
  CreatorPlatform,
  CreatorProfile,
  Pair,
  RestaurantProfile,
} from '@/lib/types';
import { useAuth } from '@/providers/auth-provider';

/** Same rule the server enforces in send_offer: accepted this month plus open offers. */
function budgetUsed(collabs: Collab[]) {
  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);
  return collabs.filter(
    (c) =>
      c.status === 'offered' ||
      (c.accepted_at !== null &&
        new Date(c.accepted_at) >= monthStart &&
        c.status !== 'cancelled'),
  ).length;
}

export function RestaurantHome() {
  const theme = useTheme();
  const { session } = useAuth();
  const userId = session!.user.id;

  const { state } = useLoad(async () => {
    const [collabs, pairs, restaurant, creators, platforms] = await Promise.all([
      loadCollabs(),
      supabase.from('pairs').select('*').eq('restaurant_id', userId).order('created_at'),
      supabase
        .from('restaurant_profiles')
        .select('monthly_collab_budget, cuisines, seeking_platforms, min_audience')
        .eq('user_id', userId)
        .single(),
      // Only approved creators are readable, so this is everyone a restaurant could work with.
      supabase.from('creator_profiles').select('user_id, cuisines, city'),
      supabase.from('creator_platforms').select('creator_id, platform, follower_count'),
    ]);
    const pairRows = unwrap(pairs) as Pair[];
    const creatorRows = unwrap(creators) as Pick<CreatorProfile, 'user_id' | 'cuisines' | 'city'>[];
    const platformRows = unwrap(platforms) as Pick<
      CreatorPlatform,
      'creator_id' | 'platform' | 'follower_count'
    >[];
    const me = unwrap(restaurant) as Pick<
      RestaurantProfile,
      'monthly_collab_budget' | 'cuisines' | 'seeking_platforms' | 'min_audience'
    >;
    const [names, scores, avatars] = await Promise.all([
      loadNames([...pairRows.map((p) => p.creator_id), ...creatorRows.map((c) => c.user_id)]),
      loadScores(creatorRows.map((c) => c.user_id)),
      loadAvatars(creatorRows.map((c) => c.user_id)),
    ]);

    // Every creator with how well they fit, most compatible first. Ties go to the bigger
    // audience, then by name. Audience is followers across all their platforms; creators
    // below the restaurant's minimum audience (if it set one) are left out.
    const all = creatorRows.map((creator) => {
      const theirPlatforms = platformRows
        .filter((p) => p.creator_id === creator.user_id)
        .sort((a, b) => (b.follower_count ?? 0) - (a.follower_count ?? 0));
      return {
        creatorId: creator.user_id,
        city: creator.city,
        fit: compatibility(me, creator, theirPlatforms),
        platforms: theirPlatforms,
        followers: theirPlatforms.reduce((sum, p) => sum + (p.follower_count ?? 0), 0),
        score: scores[creator.user_id] ?? null,
        pair: pairRows.find((p) => p.creator_id === creator.user_id) ?? null,
      };
    });
    const minAudience = me.min_audience ?? 0;
    const ranked = all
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
      avatars,
      hidden: all.length - ranked.length,
      minAudience,
      names,
      budget: me.monthly_collab_budget,
    };
  }, [userId]);

  return (
    <Screen title="Your collabs">
      <LoadView state={state}>
        {({ collabs, ranked, avatars, hidden, minAudience, names, budget }) => {
          const used = budgetUsed(collabs);
          // Creators with an offer or collab still open; only one at a time per creator.
          const busy = new Set(
            collabs.filter((c) => !isEnded(c.status)).map((c) => c.creator_id),
          );

          return (
            <>
              <ThemedText type="small" themeColor="textSecondary">
                {used} of {budget} collabs used this month
              </ThemedText>

              <CollabLists
                collabs={collabs}
                role="restaurant"
                names={names}
                otherSide={(c) => c.creator_id}
              />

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
                {ranked.length === 0 ? (
                  <Message>
                    {hidden
                      ? 'No creators meet your minimum audience yet.'
                      : "No approved creators yet. They'll show up here."}
                  </Message>
                ) : (
                  ranked.map(({ creatorId, city, fit, pair, platforms, followers, score }) => (
                    <Card key={creatorId}>
                      <View style={styles.titleRow}>
                        <Avatar info={avatars[creatorId]} kind="creator" size={44} />
                        <ThemedText type="smallBold" style={styles.name}>
                          {names[creatorId]}
                        </ThemedText>
                        {fit.percent !== null ? (
                          <View style={[styles.badge, { backgroundColor: theme.backgroundSelected }]}>
                            <ThemedText type="smallBold">{fit.percent}% match</ThemedText>
                          </View>
                        ) : null}
                      </View>
                      <ThemedText type="small">
                        {followers.toLocaleString('en-US')} followers
                        {platforms.some((p) => p.follower_count)
                          ? ` (${platforms
                              .filter((p) => p.follower_count)
                              .map((p) => `${p.platform} ${p.follower_count!.toLocaleString('en-US')}`)
                              .join(' · ')})`
                          : ''}
                      </ThemedText>
                      <TrustScore score={score} />
                      {fit.percent === null ? (
                        <ThemedText type="small" themeColor="textSecondary">
                          Pick food types and platforms in your profile to see how well creators
                          match.
                        </ThemedText>
                      ) : (
                        <>
                          {fit.cuisines.wanted ? (
                            <ThemedText type="small" themeColor="textSecondary">
                              Food: {fit.cuisines.matched.length} of {fit.cuisines.wanted}
                              {fit.cuisines.matched.length
                                ? ` (${fit.cuisines.matched.join(', ')})`
                                : ''}
                            </ThemedText>
                          ) : null}
                          {fit.platforms.wanted ? (
                            <ThemedText type="small" themeColor="textSecondary">
                              Platforms: {fit.platforms.matched.length} of {fit.platforms.wanted}
                              {fit.platforms.matched.length
                                ? ` (${fit.platforms.matched.join(', ')})`
                                : ''}
                            </ThemedText>
                          ) : null}
                        </>
                      )}
                      <ThemedText type="small" themeColor="textSecondary">
                        {[
                          city,
                          pair ? `Paired · Tier ${pair.tier}` : 'Not paired yet',
                          busy.has(creatorId) ? 'collab in progress' : null,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </ThemedText>
                      <View style={styles.actions}>
                        <Button
                          label="View profile and samples"
                          variant="secondary"
                          onPress={() => router.push(`/account/${creatorId}`)}
                        />
                        {!busy.has(creatorId) ? (
                          <Button
                            label={used < budget ? 'Send offer' : 'Monthly budget reached'}
                            disabled={used >= budget}
                            onPress={() =>
                              router.push({ pathname: '/offer/new', params: { creator: creatorId } })
                            }
                          />
                        ) : null}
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

const styles = StyleSheet.create({
  actions: {
    gap: Spacing.two,
    marginTop: Spacing.two,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  name: {
    flex: 1,
  },
  badge: {
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.half,
    borderRadius: 999,
  },
});
