import { type Href, router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { ChoiceChips } from '@/components/choice-chips';
import { DishPicture } from '@/components/dish-picture';
import { LoadView } from '@/components/load-view';
import { Message } from '@/components/message';
import { Section } from '@/components/section';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { errorMessage, useLoad } from '@/hooks/use-load';
import { formatDate } from '@/lib/collab-status';
import { type FoodLogEntry, loadFoodLog } from '@/lib/dish-marks';
import { rpc } from '@/lib/supabase';

const FILTERS = ['All', 'Loved'] as const;
type Filter = (typeof FILTERS)[number];

type Group = { key: string; restaurantId: string | null; name: string; open: boolean; entries: FoodLogEntry[] };

/** Group the log by restaurant, most recently marked first. */
function groupByRestaurant(entries: FoodLogEntry[]): Group[] {
  const groups = new Map<string, Group>();
  for (const e of entries) {
    const key = e.restaurant_id ?? `gone:${e.restaurant_name ?? ''}`;
    let g = groups.get(key);
    if (!g) {
      g = {
        key,
        restaurantId: e.restaurant_id,
        name: e.restaurant_name ?? 'A restaurant no longer on MeGoWeGo',
        open: false,
        entries: [],
      };
      groups.set(key, g);
    }
    g.entries.push(e);
    if (e.available) g.open = true;
  }
  return [...groups.values()];
}

/** A diner's private food log: the dishes they tried and loved, by restaurant. */
export function FoodLog() {
  const { state, reload } = useLoad(loadFoodLog);
  const [filter, setFilter] = useState<Filter>('All');
  const [message, setMessage] = useState<string | null>(null);

  async function remove(entry: FoodLogEntry) {
    setMessage(null);
    try {
      if (entry.menu_item_id) await rpc('unmark_dish', { dish: entry.menu_item_id, what: 'tried' });
      else await rpc('remove_log_entry', { entry: entry.id });
      reload();
    } catch (error) {
      setMessage(errorMessage(error));
    }
  }

  return (
    <Section title="Your food log">
      <LoadView state={state}>
        {(entries) => {
          if (!entries.length) {
            return (
              <Message>
                Nothing here yet. Open a restaurant and mark the dishes you&apos;ve tried or loved.
              </Message>
            );
          }
          const loved = entries.filter((e) => e.loved_at).length;
          const shown = filter === 'Loved' ? entries.filter((e) => e.loved_at) : entries;
          return (
            <>
              <ThemedText type="small" themeColor="textSecondary">
                {entries.length} {entries.length === 1 ? 'dish' : 'dishes'} tried · {loved} loved.
                Only you see this.
              </ThemedText>
              <ChoiceChips label="Show" options={FILTERS} value={filter} onChange={setFilter} />
              {message ? <Message>{message}</Message> : null}
              {shown.length === 0 ? <Message>No loved dishes yet.</Message> : null}
              {groupByRestaurant(shown).map((g) => (
                <Card key={g.key}>
                  {g.restaurantId && g.open ? (
                    <Pressable onPress={() => router.push(`/restaurant/${g.restaurantId}` as Href)}>
                      <ThemedText type="linkPrimary">{g.name} →</ThemedText>
                    </Pressable>
                  ) : (
                    <ThemedText type="smallBold">{g.name}</ThemedText>
                  )}
                  {g.entries.map((e) => (
                    <View key={e.id} style={styles.row}>
                      <DishPicture name={e.dish_name} photoPath={e.photo_path} width={44} borderRadius={Spacing.one} />
                      <View style={styles.flex}>
                        <ThemedText type="small">
                          {e.loved_at ? '👍 ' : ''}
                          {e.dish_name}
                        </ThemedText>
                        <ThemedText type="small" themeColor="textSecondary">
                          {e.loved_at ? `Loved ${formatDate(e.loved_at)}` : `Tried ${formatDate(e.tried_at)}`}
                          {e.available ? '' : ' · No longer on the menu'}
                        </ThemedText>
                      </View>
                      <Button label="Remove" variant="secondary" onPress={() => remove(e)} />
                    </View>
                  ))}
                </Card>
              ))}
            </>
          );
        }}
      </LoadView>
    </Section>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  flex: {
    flex: 1,
  },
});
