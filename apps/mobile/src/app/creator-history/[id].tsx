import { Stack, router, useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Avatar } from '@/components/avatar';
import { Button } from '@/components/button';
import { CollabCard } from '@/components/collab-card';
import { LoadView } from '@/components/load-view';
import { Message } from '@/components/message';
import { canGetOffers } from '@/components/no-hours-warning';
import { Screen } from '@/components/screen';
import { Section } from '@/components/section';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { unwrap, useLoad } from '@/hooks/use-load';
import { useTheme } from '@/hooks/use-theme';
import { loadAvatars } from '@/lib/avatar';
import { loadNames } from '@/lib/queries';
import { supabase } from '@/lib/supabase';
import type { Collab, CreatorProfile } from '@/lib/types';
import { useAuth } from '@/providers/auth-provider';

/** A restaurant's collabs with one creator, newest first, with the stars it gave each. */
export default function CreatorHistoryScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useAuth();
  const userId = session!.user.id;
  const theme = useTheme();

  const { state } = useLoad(async () => {
    const [collabs, ratings, names, avatars, profile] = await Promise.all([
      // Collabs are only readable by their own restaurant and creator, so these are ours.
      supabase
        .from('collabs')
        .select('*')
        .eq('creator_id', id)
        .order('offered_at', { ascending: false }),
      supabase
        .from('collab_ratings')
        .select('collab_id, stars')
        .eq('rater_id', userId)
        .eq('ratee_id', id),
      loadNames([id]),
      loadAvatars([id]),
      supabase
        .from('creator_profiles')
        .select('weekly_availability, accepting_offers')
        .eq('user_id', id)
        .maybeSingle(),
    ]);
    const creator = unwrap(profile) as Pick<
      CreatorProfile,
      'weekly_availability' | 'accepting_offers'
    > | null;
    const stars = Object.fromEntries(
      (unwrap(ratings) as { collab_id: string; stars: number }[]).map((r) => [
        r.collab_id,
        r.stars,
      ]),
    );
    return {
      collabs: unwrap(collabs) as Collab[],
      stars,
      name: names[id],
      avatar: avatars[id],
      // Unreadable profile (e.g. no longer approved): treat as not accepting.
      available: creator ? canGetOffers(creator) : false,
    };
  }, [id, userId]);

  return (
    <Screen variant="stack">
      <LoadView state={state}>
        {({ collabs, stars, name, avatar, available }) => {
          const given = Object.values(stars);
          const average = given.length ? given.reduce((a, b) => a + b, 0) / given.length : null;
          return (
            <>
              <Stack.Screen options={{ title: `Collabs with ${name ?? 'creator'}` }} />
              <View style={styles.header}>
                <Avatar info={avatar} kind="creator" size={64} name={name} />
                <View style={styles.headerText}>
                  <ThemedText type="subtitle">{name ?? 'Creator'}</ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">
                    {collabs.length} {collabs.length === 1 ? 'collab' : 'collabs'} together
                    {average !== null ? ` · your average rating ${average.toFixed(1)} ★` : ''}
                  </ThemedText>
                </View>
              </View>
              {!available ? (
                <View
                  accessibilityRole="alert"
                  style={[styles.notice, { borderColor: theme.warning }]}>
                  <ThemedText type="smallBold" style={{ color: theme.warning }}>
                    ⚠ {name ?? 'This creator'} isn&apos;t accepting offers right now
                  </ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">
                    You can&apos;t send them an offer until they turn offers back on and have their
                    availability set.
                  </ThemedText>
                </View>
              ) : null}
              <Button
                label="View profile and samples"
                variant="secondary"
                onPress={() => router.push(`/account/${id}`)}
              />
              <Section title="Collab history">
                {collabs.length === 0 ? (
                  <Message>No collabs with this creator yet.</Message>
                ) : (
                  collabs.map((c) => (
                    <View key={c.id} style={styles.item}>
                      <CollabCard
                        collab={c}
                        role="restaurant"
                        otherName={name ?? 'Creator'}
                        showDates
                      />
                      <ThemedText type="small" themeColor="textSecondary">
                        {stars[c.id] ? `You rated this collab ${stars[c.id]} ★` : 'Not rated'}
                      </ThemedText>
                    </View>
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
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  headerText: {
    flex: 1,
    gap: Spacing.half,
  },
  item: {
    gap: Spacing.one,
  },
  notice: {
    borderWidth: 1,
    borderRadius: Spacing.three,
    padding: Spacing.three,
    gap: Spacing.one,
  },
});
