import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatMoney } from '@/lib/collab-status';
import { menuPhotoUrl } from '@/lib/menu-photos';
import type { CompItemSnapshot } from '@/lib/types';

const PHOTO_SIZE = 96;

/**
 * Comp menu items as cards: name, a short description and the price on the left, a
 * square photo on the right. Two per row when there's room, one per row on phones.
 */
export function MenuItemGrid({
  items,
  hidePrice = false,
}: {
  items: CompItemSnapshot[];
  /** For guests, who don't see comp prices. */
  hidePrice?: boolean;
}) {
  return (
    <View style={styles.grid}>
      {items.map((item, i) => (
        <MenuItemCard key={i} item={item} hidePrice={hidePrice} />
      ))}
    </View>
  );
}

/** One item. Allergy info always shows; tap to see a long description in full. */
export function MenuItemCard({
  item,
  hidePrice = false,
}: {
  item: CompItemSnapshot;
  hidePrice?: boolean;
}) {
  const theme = useTheme();
  const [expanded, setExpanded] = useState(false);
  const allergens = item.allergens ?? [];
  // Only long descriptions are cut short; allergy info always shows in full.
  const canExpand = !!item.ingredients;

  return (
    <Pressable
      onPress={canExpand ? () => setExpanded((e) => !e) : undefined}
      accessibilityRole={canExpand ? 'button' : undefined}
      accessibilityState={canExpand ? { expanded } : undefined}
      accessibilityHint={canExpand ? 'Shows the full description' : undefined}
      style={[
        styles.card,
        { backgroundColor: theme.background, borderColor: theme.backgroundSelected },
      ]}>
      <View style={styles.text}>
        <ThemedText style={styles.name} numberOfLines={expanded ? undefined : 2}>
          {item.name.toUpperCase()}
        </ThemedText>
        {item.ingredients ? (
          <ThemedText
            type="small"
            themeColor="textSecondary"
            numberOfLines={expanded ? undefined : 2}>
            {item.ingredients}
          </ThemedText>
        ) : null}
        {!hidePrice && typeof item.retail_value_cents === 'number' ? (
          <ThemedText style={styles.price}>{formatMoney(item.retail_value_cents)}</ThemedText>
        ) : null}
        {allergens.length ? (
          <ThemedText type="small" style={[styles.allergy, { color: theme.danger }]}>
            ⚠ Contains {allergens.join(', ')}
          </ThemedText>
        ) : null}
        {item.allergy_notes ? (
          <ThemedText type="small" style={{ color: theme.danger }}>
            <ThemedText type="small" style={[styles.allergy, { color: theme.danger }]}>
              Allergy Note:
            </ThemedText>{' '}
            {item.allergy_notes}
          </ThemedText>
        ) : null}
      </View>
      {item.photo_path ? (
        <Image
          source={{ uri: menuPhotoUrl(item.photo_path) }}
          style={styles.photo}
          contentFit="cover"
          transition={150}
          accessibilityLabel={`Photo of ${item.name}`}
        />
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.three,
  },
  card: {
    // Two columns once each card can be at least 300 wide; otherwise one full-width column.
    flexGrow: 1,
    flexBasis: 300,
    flexDirection: 'row',
    gap: Spacing.three,
    padding: Spacing.three,
    borderWidth: 1,
    borderRadius: Spacing.two,
  },
  text: {
    flex: 1,
    gap: Spacing.two,
  },
  name: {
    fontSize: 18,
    lineHeight: 22,
    fontWeight: 800,
  },
  price: {
    fontSize: 15,
    fontWeight: 700,
  },
  allergy: {
    fontWeight: 600,
  },
  photo: {
    width: PHOTO_SIZE,
    height: PHOTO_SIZE * 1.5,
    borderRadius: Spacing.two,
  },
});
