import { StyleSheet, View } from 'react-native';

import { Card } from '@/components/card';
import { MenuItemGrid } from '@/components/menu-item-details';
import { Section } from '@/components/section';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { formatMoney } from '@/lib/collab-status';
import type { CompItemSnapshot } from '@/lib/types';

/**
 * A comp list exactly as the creator sees it on an offer: the dishes (with quantities and
 * prices), the total menu value and the restaurant's notes. Never costs, budgets, use-by
 * dates or on-camera tags. The collab screen and the builder's creator preview both use
 * this, so the preview can't drift from the real thing.
 */
export function CompListView({
  name,
  items,
  totalCents,
  notes,
}: {
  name: string;
  items: CompItemSnapshot[];
  totalCents: number;
  notes: string | null;
}) {
  return (
    <Section title={`Comp list: ${name}`}>
      <MenuItemGrid items={items} />
      <Card>
        <View style={styles.itemRow}>
          <ThemedText type="smallBold">Total retail value</ThemedText>
          <ThemedText type="smallBold">{formatMoney(totalCents)}</ThemedText>
        </View>
        {notes ? (
          <ThemedText type="small" themeColor="textSecondary">
            {notes}
          </ThemedText>
        ) : null}
      </Card>
    </Section>
  );
}

const styles = StyleSheet.create({
  itemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
});
