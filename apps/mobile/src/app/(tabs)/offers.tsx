import { type Href, router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { BudgetBar } from '@/components/budget-bar';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { LoadView } from '@/components/load-view';
import { Message } from '@/components/message';
import { Screen } from '@/components/screen';
import { Section } from '@/components/section';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { errorMessage, unwrap, useLoad } from '@/hooks/use-load';
import {
  type CompListWithCosts,
  COMP_LIST_SELECT,
  compListTotals,
  duplicateCompList,
} from '@/lib/comp-lists';
import { describeBudget, loadBudget } from '@/lib/budget';
import { formatMoney } from '@/lib/collab-status';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/auth-provider';

/**
 * Offer builder (0035): the restaurant's comp lists, built from its Menu, with what each
 * costs to make against the monthly budget. Private to the restaurant.
 */
export default function OffersScreen() {
  const { session, profile } = useAuth();
  const userId = session!.user.id;

  const [duplicating, setDuplicating] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const { state, reload } = useLoad(async () => {
    const [lists, budget] = await Promise.all([
      supabase
        .from('comp_menus')
        .select(COMP_LIST_SELECT)
        .eq('restaurant_id', userId)
        .is('archived_at', null)
        .order('created_at', { ascending: false })
        .then((result) => unwrap(result) as unknown as CompListWithCosts[]),
      loadBudget(),
    ]);
    return { lists, budget };
  }, [userId]);

  /** Copies a comp list, then opens the copy to edit. */
  async function duplicate(list: CompListWithCosts) {
    setDuplicating(list.id);
    setMessage(null);
    try {
      const copyId = await duplicateCompList(list, userId);
      reload();
      router.push(`/menu/${copyId}`);
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setDuplicating(null);
    }
  }

  if (profile?.role !== 'restaurant') {
    return (
      <Screen title="Offer builder">
        <Message>Only restaurant accounts can build offers.</Message>
      </Screen>
    );
  }

  return (
    <Screen
      title="Offer builder"
      subtitle="Build comp lists from your Menu: exactly what you'll comp on an offer. Costs and your budget are private to your restaurant.">
      <LoadView state={state}>
        {({ lists, budget }) => (
          <>
            <Card>
              <ThemedText type="smallBold">Monthly budget</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {describeBudget(budget)}. Offers count once they&apos;re sent.
              </ThemedText>
              {budget.budget_cents === null ? (
                <View style={styles.cardAction}>
                  <Button
                    label="Set a monthly budget"
                    variant="secondary"
                    onPress={() => router.push('/more/profile' as Href)}
                  />
                </View>
              ) : (
                <BudgetBar budget={budget} />
              )}
            </Card>

            <Button label="Build a comp list" onPress={() => router.push('/menu/new')} />

            <Section title="Your comp lists">
              {lists.length === 0 ? (
                <Message>
                  No comp lists yet. Build one from the dishes on your Menu, then pick it when you
                  send an offer.
                </Message>
              ) : (
                lists.map((list) => {
                  const totals = compListTotals(list);
                  return (
                    <Card key={list.id}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Edit ${list.name}`}
                        onPress={() => router.push(`/menu/${list.id}`)}
                        style={({ pressed }) => [styles.cardText, pressed && styles.pressed]}>
                        <ThemedText type="smallBold">{list.name}</ThemedText>
                        <ThemedText type="small" themeColor="textSecondary">
                          {totals.dishCount} {totals.dishCount === 1 ? 'dish' : 'dishes'} ·{' '}
                          {formatMoney(totals.retail)} menu value · {formatMoney(totals.cost)} to
                          make
                        </ThemedText>
                        {totals.missing ? (
                          <ThemedText type="small" themeColor="textSecondary">
                            {totals.missing === 1
                              ? '1 dish has no cost entered (counted as $0)'
                              : `${totals.missing} dishes have no cost entered (counted as $0)`}
                          </ThemedText>
                        ) : null}
                      </Pressable>
                      <View style={styles.cardButtons}>
                        <View style={styles.flex}>
                          <Button
                            label="Edit"
                            variant="secondary"
                            onPress={() => router.push(`/menu/${list.id}`)}
                          />
                        </View>
                        <View style={styles.flex}>
                          <Button
                            label={duplicating === list.id ? 'Copying…' : 'Duplicate'}
                            variant="secondary"
                            disabled={duplicating !== null}
                            onPress={() => duplicate(list)}
                          />
                        </View>
                      </View>
                    </Card>
                  );
                })
              )}
              {message ? <Message>{message}</Message> : null}
            </Section>
          </>
        )}
      </LoadView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  cardAction: {
    marginTop: Spacing.two,
  },
  cardText: {
    gap: Spacing.one,
  },
  cardButtons: {
    flexDirection: 'row',
    gap: Spacing.two,
    marginTop: Spacing.two,
  },
  flex: {
    flex: 1,
  },
  pressed: {
    opacity: 0.7,
  },
});
