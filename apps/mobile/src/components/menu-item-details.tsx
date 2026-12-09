import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatMoney } from '@/lib/collab-status';
import { menuPhotoUrl } from '@/lib/menu-photos';
import type { CompItemSnapshot } from '@/lib/types';

/** One comp menu item: photo, name, price, ingredients and an allergy warning. */
export function MenuItemDetails({ item }: { item: CompItemSnapshot }) {
  const theme = useTheme();
  const allergens = item.allergens ?? [];
  const hasWarning = allergens.length > 0 || !!item.allergy_notes;

  return (
    <View style={styles.item}>
      {item.photo_path ? (
        <Image
          source={{ uri: menuPhotoUrl(item.photo_path) }}
          style={styles.photo}
          contentFit="cover"
          transition={150}
          accessibilityLabel={`Photo of ${item.name}`}
        />
      ) : null}
      <View style={styles.row}>
        <ThemedText type="smallBold" style={styles.name}>
          {item.name}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {formatMoney(item.retail_value_cents)}
        </ThemedText>
      </View>
      {item.ingredients ? (
        <ThemedText type="small" themeColor="textSecondary">
          {item.ingredients}
        </ThemedText>
      ) : null}
      {hasWarning ? (
        <View style={[styles.warning, { borderColor: theme.danger }]}>
          {allergens.length ? (
            <ThemedText type="smallBold" style={{ color: theme.danger }}>
              ⚠ Contains: {allergens.join(', ')}
            </ThemedText>
          ) : (
            <ThemedText type="smallBold" style={{ color: theme.danger }}>
              ⚠ Allergy note
            </ThemedText>
          )}
          {item.allergy_notes ? (
            <ThemedText type="small">{item.allergy_notes}</ThemedText>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  item: {
    gap: Spacing.one,
    paddingVertical: Spacing.two,
  },
  photo: {
    width: '100%',
    aspectRatio: 4 / 3,
    borderRadius: Spacing.two,
    marginBottom: Spacing.one,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  name: {
    flex: 1,
  },
  warning: {
    borderWidth: 1,
    borderRadius: Spacing.two,
    padding: Spacing.two,
    gap: Spacing.half,
  },
});
