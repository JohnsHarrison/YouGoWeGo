import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { ChipSelect } from '@/components/chip-select';
import { ChoiceChips } from '@/components/choice-chips';
import { LoadView } from '@/components/load-view';
import { MenuItemGrid } from '@/components/menu-item-details';
import { Message } from '@/components/message';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { unwrap, useLoad } from '@/hooks/use-load';
import { useTheme } from '@/hooks/use-theme';
import { todayIso } from '@/lib/collab-status';
import {
  allTags,
  filterAndSort,
  describeCost,
  describePrice,
  MENU_ITEM_SELECT,
  variantsOf,
  MENU_SORTS,
  type MenuSort,
  USE_BY_FILTERS,
  type UseByFilter,
  describeUseBy,
  urgencyColors,
} from '@/lib/menu';
import { supabase } from '@/lib/supabase';
import type { MenuItem } from '@/lib/types';
import { useAuth } from '@/providers/auth-provider';

const ON_CAMERA_CHIP = '📷 On camera';

/** The restaurant's menu (0031): everything it sells. Tap a dish to edit it. */
export default function MenuScreen() {
  const { session } = useAuth();
  const userId = session!.user.id;

  const { state } = useLoad(async () => {
    const result = await supabase
      .from('menu_items')
      .select(MENU_ITEM_SELECT)
      .eq('restaurant_id', userId)
      .order('name');
    return unwrap(result) as MenuItem[];
  }, [userId]);

  return (
    <Screen
      title="Menu"
      subtitle="Everything you sell. Only your restaurant can see this list.">
      <Button label="Add item" onPress={() => router.push({ pathname: '/menu-item/[id]', params: { id: 'new' } })} />
      <LoadView state={state}>
        {(items) =>
          items.length === 0 ? (
            <Message>No dishes yet. Add each item you sell, with a photo if you have one.</Message>
          ) : (
            <MenuList items={items} />
          )
        }
      </LoadView>
    </Screen>
  );
}

function MenuList({ items }: { items: MenuItem[] }) {
  const theme = useTheme();
  const [sort, setSort] = useState<MenuSort>('Name');
  const [useBy, setUseBy] = useState<UseByFilter>('Any');
  const [tags, setTags] = useState<string[]>([]);
  const [onCamera, setOnCamera] = useState(false);

  const today = todayIso();
  const tagOptions = allTags(items);
  // Drop picked tags that no item has any more (e.g. after an edit).
  const activeTags = tags.filter((t) => tagOptions.some((o) => o.toLowerCase() === t.toLowerCase()));
  const shown = filterAndSort(items, { tags: activeTags, useBy, onCamera, sort }, today);
  const filtering = activeTags.length > 0 || useBy !== 'Any' || onCamera;

  return (
    <>
      <View style={styles.controls}>
        <ChoiceChips label="Sort by" options={MENU_SORTS} value={sort} onChange={setSort} />
        <ChoiceChips label="Use by" options={USE_BY_FILTERS} value={useBy} onChange={setUseBy} />
        <ChipSelect
          label="Show only"
          options={[ON_CAMERA_CHIP]}
          selected={onCamera ? [ON_CAMERA_CHIP] : []}
          onChange={(next) => setOnCamera(next.includes(ON_CAMERA_CHIP))}
        />
        {tagOptions.length ? (
          <ChipSelect label="Tags" options={tagOptions} selected={activeTags} onChange={setTags} />
        ) : null}
        <View style={styles.countRow}>
          <ThemedText type="small" themeColor="textSecondary" style={styles.flex}>
            {filtering ? `Showing ${shown.length} of ${items.length}` : `${items.length} items`}
          </ThemedText>
          {filtering ? (
            <Button
              label="Clear filters"
              variant="secondary"
              onPress={() => {
                setTags([]);
                setUseBy('Any');
                setOnCamera(false);
              }}
            />
          ) : null}
        </View>
      </View>

      {shown.length === 0 ? (
        <Message>No items match these filters.</Message>
      ) : (
        <MenuItemGrid
          // The grid shows comp list items; a dish's price is its retail value.
          items={shown.map((item) => ({ ...item, retail_value_cents: item.price_cents }))}
          keyOf={(item) => item.id}
          priceTextOf={describePrice}
          onPress={(item) => router.push({ pathname: '/menu-item/[id]', params: { id: item.id } })}
          // Expired, within 3 days and within 7 days get a colored strip across the top.
          bannerOf={(item) => {
            const label = item.use_by ? describeUseBy(item.use_by, today) : null;
            const colors = label ? urgencyColors(label.urgency) : null;
            return label && colors ? { text: `⏱ ${label.text}`, ...colors } : null;
          }}
          renderExtra={(item) => {
            const label = item.use_by ? describeUseBy(item.use_by, today) : null;
            const profit = describeCost(item);
            const variants = variantsOf(item);
            return (
              <View style={styles.extra}>
                {variants.length ? (
                  <ThemedText type="small" style={styles.onCamera}>
                    {variants.length} variants: {variants.map((v) => v.label).join(', ')}
                  </ThemedText>
                ) : null}
                {profit ? (
                  <ThemedText
                    type="small"
                    themeColor={profit.losing ? undefined : 'textSecondary'}
                    style={profit.losing ? { color: theme.danger } : undefined}>
                    {profit.text}
                  </ThemedText>
                ) : (
                  <ThemedText type="small" themeColor="textSecondary">
                    No cost entered
                  </ThemedText>
                )}
                {item.on_camera ? (
                  <ThemedText type="small" style={styles.onCamera}>
                    📷 Looks good on camera
                  </ThemedText>
                ) : null}
                {/* Dates further out than a week have no banner, just this line. */}
                {label?.urgency === 'later' ? (
                  <ThemedText type="small" themeColor="textSecondary">
                    ⏱ {label.text}
                  </ThemedText>
                ) : null}
                {item.tags.length ? (
                  <View style={styles.tags}>
                    {item.tags.map((tag) => (
                      <View
                        key={tag}
                        style={[styles.tag, { backgroundColor: theme.backgroundElement }]}>
                        <ThemedText type="small">{tag}</ThemedText>
                      </View>
                    ))}
                  </View>
                ) : null}
              </View>
            );
          }}
        />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  controls: {
    gap: Spacing.three,
  },
  countRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  flex: {
    flex: 1,
  },
  onCamera: {
    fontWeight: 600,
  },
  extra: {
    gap: Spacing.two,
  },
  tags: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.one,
  },
  tag: {
    paddingVertical: Spacing.half,
    paddingHorizontal: Spacing.two,
    borderRadius: Spacing.five,
  },
});
