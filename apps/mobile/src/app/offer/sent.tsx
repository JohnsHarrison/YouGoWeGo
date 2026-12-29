import { type Href, router, useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { BudgetBar } from '@/components/budget-bar';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { CompListView } from '@/components/comp-list-view';
import { LoadView } from '@/components/load-view';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { unwrap, useLoad } from '@/hooks/use-load';
import { describeBudget, loadBudget } from '@/lib/budget';
import { formatDate, formatMoney } from '@/lib/collab-status';
import { loadNames } from '@/lib/queries';
import { supabase } from '@/lib/supabase';
import type { Collab } from '@/lib/types';

/**
 * Shown right after a restaurant sends an offer (Offer Builder step 9): what the creator was
 * offered, what it costs to make and where that leaves the monthly budget. The cost and the
 * budget are private to the restaurant.
 */
export default function OfferSentScreen() {
  const { collab: collabId } = useLocalSearchParams<{ collab: string }>();

  const { state } = useLoad(async () => {
    const [collab, cost, budget] = await Promise.all([
      supabase
        .from('collabs')
        .select('*')
        .eq('id', collabId)
        .single()
        .then((result) => unwrap(result) as Collab),
      supabase
        .from('collab_costs')
        .select('cost_cents, items_missing_cost')
        .eq('collab_id', collabId)
        .maybeSingle()
        .then(
          (result) =>
            unwrap(result) as { cost_cents: number; items_missing_cost: number } | null,
        ),
      loadBudget(),
    ]);
    const names = await loadNames([collab.creator_id]);
    return { collab, cost, budget, creatorName: names[collab.creator_id] ?? 'the creator' };
  }, [collabId]);

  return (
    <Screen variant="stack">
      <LoadView state={state}>
        {({ collab, cost, budget, creatorName }) => (
          <>
            <ThemedText type="subtitle">✓ Offer sent to {creatorName}</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              They can accept between {formatDate(collab.visit_window_start)} and{' '}
              {formatDate(collab.visit_window_end)}. You&apos;ll get a notification when they
              respond.
            </ThemedText>

            <Card>
              <ThemedText type="smallBold">What it costs you (only you see this)</ThemedText>
              <ThemedText type="small">
                {formatMoney(collab.comp_total_cents)} of food for{' '}
                {formatMoney(cost?.cost_cents ?? 0)} in cost to make.
              </ThemedText>
              {cost?.items_missing_cost ? (
                <ThemedText type="small" themeColor="textSecondary">
                  {cost.items_missing_cost === 1
                    ? '1 dish had no cost entered'
                    : `${cost.items_missing_cost} dishes had no cost entered`}
                  , so the real cost may be higher.
                </ThemedText>
              ) : null}
              <View style={styles.budget}>
                <ThemedText type="small" themeColor="textSecondary">
                  Monthly budget: {describeBudget(budget)}
                </ThemedText>
                <BudgetBar budget={budget} />
              </View>
            </Card>

            <ThemedText type="smallBold">What {creatorName} sees</ThemedText>
            <CompListView
              name={collab.comp_menu_name}
              items={collab.comp_items}
              totalCents={collab.comp_total_cents}
              notes={collab.comp_notes}
            />

            <Button label="View the collab" onPress={() => router.replace(`/collab/${collab.id}`)} />
            <Button label="Back to Dashboard" variant="secondary" onPress={() => router.replace('/dashboard' as Href)} />
          </>
        )}
      </LoadView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  budget: {
    marginTop: Spacing.two,
    gap: Spacing.one,
  },
});
