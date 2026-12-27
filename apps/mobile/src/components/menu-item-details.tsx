import { Image } from 'expo-image';
import { type ReactNode, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { hardShadow, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatMoney } from '@/lib/collab-status';
import { menuPhotoUrl } from '@/lib/menu-photos';
import type { CompItemSnapshot } from '@/lib/types';

const PHOTO_SIZE = 96;

/**
 * Comp list items (and menu dishes) as cards: name, a short description and the price on the left, a
 * square photo on the right. Two per row when there's room, one per row on phones.
 */
export function MenuItemGrid<T extends CompItemSnapshot>({
  items,
  hidePrice = false,
  onPress,
  keyOf,
  renderExtra,
  bannerOf,
}: {
  items: T[];
  /** For guests, who don't see comp prices. */
  hidePrice?: boolean;
  /** Makes each card a button (e.g. to edit the item) in place of expanding it. */
  onPress?: (item: T) => void;
  keyOf?: (item: T) => string;
  /** Extra lines under the allergy info, e.g. the restaurant's own tags. */
  renderExtra?: (item: T) => ReactNode;
  /** A colored strip across the top of a card, e.g. a use-by warning; null for none. */
  bannerOf?: (item: T) => CardBanner | null;
}) {
  return (
    <View style={styles.grid}>
      {items.map((item, i) => (
        <MenuItemCard
          key={keyOf ? keyOf(item) : i}
          item={item}
          hidePrice={hidePrice}
          onPress={onPress ? () => onPress(item) : undefined}
          extra={renderExtra?.(item)}
          banner={bannerOf?.(item) ?? null}
        />
      ))}
    </View>
  );
}

export type CardBanner = {
  text: string;
  /** The strip's color; the card's border takes it too. */
  color: string;
  textColor: string;
};

/** One item. Allergy info always shows; tap to see a long description in full. */
export function MenuItemCard({
  item,
  hidePrice = false,
  onPress,
  extra,
  banner = null,
}: {
  item: CompItemSnapshot;
  hidePrice?: boolean;
  /** When set, tapping the card calls this, and the description stays cut short. */
  onPress?: () => void;
  extra?: ReactNode;
  banner?: CardBanner | null;
}) {
  const theme = useTheme();
  const [expanded, setExpanded] = useState(false);
  const allergens = item.allergens ?? [];
  // Only long descriptions are cut short; allergy info always shows in full.
  const canExpand = !onPress && !!item.ingredients;

  return (
    <Pressable
      onPress={onPress ?? (canExpand ? () => setExpanded((e) => !e) : undefined)}
      accessibilityRole={onPress || canExpand ? 'button' : undefined}
      accessibilityLabel={
        onPress ? `Edit ${item.name}${banner ? `. ${banner.text}` : ''}` : undefined
      }
      accessibilityState={canExpand ? { expanded } : undefined}
      accessibilityHint={canExpand ? 'Shows the full description' : undefined}
      style={({ pressed }) => [
        styles.card,
        onPress && pressed ? styles.pressed : null,
        {
          backgroundColor: theme.backgroundElement,
          borderColor: theme.border,
        },
        onPress && pressed ? null : hardShadow(theme.border),
      ]}>
      {banner ? (
        <View style={[styles.banner, { backgroundColor: banner.color }]}>
          <ThemedText type="small" style={[styles.bannerText, { color: banner.textColor }]}>
            {banner.text}
          </ThemedText>
        </View>
      ) : null}
      <View style={styles.body}>
        <View style={styles.text}>
          <ThemedText style={styles.name} numberOfLines={expanded ? undefined : 2}>
            {(item.quantity ?? 1) > 1 ? `${item.quantity} × ` : ''}{item.name.toUpperCase()}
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
            <ThemedText style={styles.price}>
              {formatMoney(item.retail_value_cents)}
              {(item.quantity ?? 1) > 1 ? ' each' : ''}
            </ThemedText>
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
          {extra}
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
      </View>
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
    borderWidth: 2,
    borderRadius: Spacing.two,
    overflow: 'hidden',
  },
  banner: {
    paddingVertical: Spacing.one + Spacing.half,
    paddingHorizontal: Spacing.three,
  },
  bannerText: {
    fontWeight: 700,
  },
  body: {
    flex: 1,
    flexDirection: 'row',
    gap: Spacing.three,
    padding: Spacing.three,
  },
  pressed: {
    transform: [{ translateX: 3 }, { translateY: 3 }],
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
