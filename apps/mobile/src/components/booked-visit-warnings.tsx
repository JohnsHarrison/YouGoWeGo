// Warnings when a restaurant's change affects visits it has already booked
// (docs/megowego-guide/collab-endings.md, cases 6 and 18): new opening hours that close a booked day, or
// a menu dish that's in a booked comp. Each visit gets its own choices.

import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { unwrap } from '@/hooks/use-load';
import { useTheme } from '@/hooks/use-theme';
import { isOpenOn, type WeeklyAvailability } from '@/lib/availability';
import { formatDate, todayIso } from '@/lib/collab-status';
import { loadNames } from '@/lib/queries';
import { supabase } from '@/lib/supabase';
import type { CompItemSnapshot } from '@/lib/types';

export type BookedVisit = {
  id: string;
  creatorName: string;
  visitDate: string | null;
};

type BookedRow = {
  id: string;
  creator_id: string;
  visit_date: string | null;
  comp_items: CompItemSnapshot[];
};

async function bookedVisits(restaurantId: string) {
  const rows = unwrap(
    await supabase
      .from('collabs')
      .select('id, creator_id, visit_date, comp_items')
      .eq('restaurant_id', restaurantId)
      .eq('status', 'booked'),
  ) as BookedRow[];
  const names = rows.length ? await loadNames(rows.map((r) => r.creator_id)) : {};
  return rows.map((r) => ({
    row: r,
    visit: { id: r.id, creatorName: names[r.creator_id] ?? 'A creator', visitDate: r.visit_date },
  }));
}

/** Booked visits, from today on, on a day these hours are closed (case 6). */
export async function findClosedDayVisits(restaurantId: string, hours: WeeklyAvailability) {
  const today = todayIso();
  return (await bookedVisits(restaurantId))
    .filter(({ row }) => row.visit_date && row.visit_date >= today && !isOpenOn(hours, row.visit_date))
    .map(({ visit }) => visit);
}

/** Booked visits whose comp includes this dish (case 18). Older offers match by name. */
export async function findVisitsWithDish(restaurantId: string, dishId: string, dishName: string) {
  const name = dishName.trim().toLowerCase();
  return (await bookedVisits(restaurantId))
    .filter(({ row }) =>
      (row.comp_items ?? []).some((i) =>
        i.menu_item_id ? i.menu_item_id === dishId : i.name.trim().toLowerCase() === name,
      ),
    )
    .map(({ visit }) => visit);
}

type Choice = { label: string; primary?: boolean; open?: { end: string; note?: string } };

/**
 * One card per affected visit. A choice with `open` opens the collab with the ending card
 * on that reason (where the suggested fix is offered first); the others just mark it done.
 */
export function BookedVisitWarnings({
  visits,
  describe,
  choices,
  onDone,
}: {
  visits: BookedVisit[];
  describe: (visit: BookedVisit) => string;
  choices: Choice[];
  onDone: () => void;
}) {
  const theme = useTheme();
  const [handled, setHandled] = useState<string[]>([]);
  const left = visits.filter((v) => !handled.includes(v.id));
  const mark = (id: string) => setHandled((h) => [...h, id]);

  return (
    <View style={styles.list}>
      {left.map((visit) => (
        <Card key={visit.id} style={[styles.card, { borderColor: theme.danger }]}>
          <ThemedText type="smallBold">{describe(visit)}</ThemedText>
          {choices.map((choice) => (
            <Button
              key={choice.label}
              label={choice.label}
              variant={choice.primary ? 'primary' : 'secondary'}
              onPress={() => {
                mark(visit.id);
                if (choice.open) {
                  router.push({
                    pathname: '/collab/[id]',
                    params: { id: visit.id, ...choice.open },
                  });
                }
              }}
            />
          ))}
        </Card>
      ))}
      {left.length === 0 ? null : (
        <ThemedText type="small" themeColor="textSecondary">
          Your change is saved. Until you choose, each visit stays as booked.
        </ThemedText>
      )}
      <Button label={left.length ? 'Decide later' : 'Done'} variant="secondary" onPress={onDone} />
    </View>
  );
}

export function visitDay(visit: BookedVisit) {
  return visit.visitDate ? formatDate(visit.visitDate) : 'their booked day';
}

const styles = StyleSheet.create({
  list: {
    gap: Spacing.three,
  },
  card: {
    borderWidth: 2,
    gap: Spacing.two,
  },
});
