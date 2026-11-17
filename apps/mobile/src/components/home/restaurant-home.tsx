import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { CollabLists } from '@/components/home/collab-lists';
import { LoadView } from '@/components/load-view';
import { Message } from '@/components/message';
import { Screen } from '@/components/screen';
import { Section } from '@/components/section';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { unwrap, useLoad } from '@/hooks/use-load';
import { isEnded } from '@/lib/collab-status';
import { loadCollabs, loadNames } from '@/lib/queries';
import { supabase } from '@/lib/supabase';
import type { Collab, Pair } from '@/lib/types';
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
  const { session } = useAuth();
  const userId = session!.user.id;

  const { state } = useLoad(async () => {
    const [collabs, pairs, restaurant] = await Promise.all([
      loadCollabs(),
      supabase.from('pairs').select('*').eq('restaurant_id', userId).order('created_at'),
      supabase
        .from('restaurant_profiles')
        .select('monthly_collab_budget')
        .eq('user_id', userId)
        .single(),
    ]);
    const pairRows = unwrap(pairs) as Pair[];
    const names = await loadNames(pairRows.map((p) => p.creator_id));
    return {
      collabs,
      pairs: pairRows,
      names,
      budget: unwrap(restaurant).monthly_collab_budget as number,
    };
  }, [userId]);

  return (
    <Screen title="Your collabs">
      <LoadView state={state}>
        {({ collabs, pairs, names, budget }) => {
          const used = budgetUsed(collabs);
          const busyPairs = new Set(
            collabs.filter((c) => !isEnded(c.status)).map((c) => c.pair_id),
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

              <Section title="Your creators">
                {pairs.length === 0 ? (
                  <Message>
                    No creators matched yet. We pair you with creators who fit your food and
                    vibe; they&apos;ll show up here.
                  </Message>
                ) : (
                  pairs.map((pair) => (
                    <Card key={pair.id}>
                      <ThemedText type="smallBold">{names[pair.creator_id]}</ThemedText>
                      <ThemedText type="small" themeColor="textSecondary">
                        Tier {pair.tier}
                        {busyPairs.has(pair.id) ? ' · collab in progress' : ''}
                      </ThemedText>
                      <View style={styles.actions}>
                        <Button
                          label="View profile and samples"
                          variant="secondary"
                          onPress={() => router.push(`/account/${pair.creator_id}`)}
                        />
                        {!busyPairs.has(pair.id) ? (
                          <Button
                            label={used < budget ? 'Send offer' : 'Monthly budget reached'}
                            disabled={used >= budget}
                            onPress={() =>
                              router.push({ pathname: '/offer/new', params: { pair: pair.id } })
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
});
