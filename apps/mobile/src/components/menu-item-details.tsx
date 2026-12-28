import { type ReactNode, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { DishPicture } from '@/components/dish-picture';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useShadow, useTheme } from '@/hooks/use-theme';
import { formatMoney } from '@/lib/collab-status';
import { badgeLabel, sortBadges } from '@/lib/menu';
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
  priceTextOf,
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
  /** Replaces the price line, e.g. a range across a dish's variants. */
  priceTextOf?: (item: T) => string;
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
          priceText={priceTextOf?.(item)}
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
  priceText,
}: {
  item: CompItemSnapshot;
  hidePrice?: boolean;
  /** When set, tapping the card calls this, and the description stays cut short. */
  onPress?: () => void;
  extra?: ReactNode;
  banner?: CardBanner | null;
  /** Shown in place of the item's own price. */
  priceText?: string;
}) {
  const theme = useTheme();
  const shadow = useShadow();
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
        onPress && pressed ? null : shadow(),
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
          {item.variant ? (
            <ThemedText type="smallBold" style={{ color: theme.accent }}>
              {item.variant}
            </ThemedText>
          ) : null}
          <DietaryBadges badges={item.badges} />
          {item.ingredients ? (
            <ThemedText
              type="small"
              themeColor="textSecondary"
              numberOfLines={expanded ? undefined : 2}>
              {item.ingredients}
            </ThemedText>
          ) : null}
          {!hidePrice && (priceText || typeof item.retail_value_cents === 'number') ? (
            <ThemedText style={styles.price}>
              {priceText ?? formatMoney(item.retail_value_cents)}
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
        <DishPicture
          name={item.name}
          photoPath={item.photo_path}
          width={PHOTO_SIZE}
          height={PHOTO_SIZE * 1.5}
          borderRadius={Spacing.two}
        />
      </View>
    </Pressable>
  );
}

/** A dish's dietary badges (GF, V, VG…) as small pills; nothing if it has none. */
export function DietaryBadges({ badges }: { badges: readonly string[] | null | undefined }) {
  const theme = useTheme();
  const codes = sortBadges(badges);
  if (codes.length === 0) return null;
  return (
    <View
      style={styles.badges}
      accessible
      accessibilityLabel={codes.map(badgeLabel).join(', ')}>
      {codes.map((code) => (
        <View
          key={code}
          style={[
            styles.badge,
            { backgroundColor: theme.highlight, borderColor: theme.border },
          ]}>
          <ThemedText type="small" style={[styles.badgeText, { color: theme.onHighlight }]}>
            {code}
          </ThemedText>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  badges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.one,
  },
  badge: {
    borderWidth: 1.5,
    borderRadius: Spacing.five,
    paddingHorizontal: Spacing.two,
    paddingVertical: 1,
  },
  badgeText: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: 800,
  },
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
});
