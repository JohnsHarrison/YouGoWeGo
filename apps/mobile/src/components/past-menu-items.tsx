import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { LoadView } from '@/components/load-view';
import { Message } from '@/components/message';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { unwrap, useLoad } from '@/hooks/use-load';
import { useTheme } from '@/hooks/use-theme';
import { formatMoney } from '@/lib/collab-status';
import { supabase } from '@/lib/supabase';
import type { CompMenu, CompMenuItem } from '@/lib/types';

type MenuWithItems = Pick<CompMenu, 'id' | 'name' | 'archived_at'> & {
  comp_menu_items: CompMenuItem[];
};

/**
 * Lists the items on the restaurant's other comp menus (archived ones too) to copy into the
 * menu being edited. Tap items to select them, then add them all at once.
 */
export function PastMenuItems({
  restaurantId,
  excludeMenuId,
  excludeKeys,
  onAdd,
  onClose,
}: {
  restaurantId: string;
  /** The menu being edited, so its own items aren't offered. */
  excludeMenuId: string | null;
  /** Linked items already on the menu being edited. */
  excludeKeys: string[];
  onAdd: (items: CompMenuItem[]) => void;
  onClose: () => void;
}) {
  const { state } = useLoad(async () => {
    const menus = unwrap(
      await supabase
        .from('comp_menus')
        .select('id, name, archived_at, comp_menu_items(*)')
        .eq('restaurant_id', restaurantId)
        .order('created_at', { ascending: false }),
    ) as MenuWithItems[];
    // Each linked item is listed once (under its newest menu), and not if it's already here.
    const seen = new Set(excludeKeys);
    return menus
      .filter((m) => m.id !== excludeMenuId)
      .map((m) => ({
        ...m,
        comp_menu_items: m.comp_menu_items.filter((i) => {
          if (seen.has(i.item_key)) return false;
          seen.add(i.item_key);
          return true;
        }),
      }))
      .filter((m) => m.comp_menu_items.length > 0);
  }, [restaurantId, excludeMenuId, excludeKeys.join(',')]);

  return (
    <Card>
      <ThemedText type="smallBold">Add items from past menus</ThemedText>
      <LoadView state={state}>
        {(menus) => <Picker menus={menus} onAdd={onAdd} onClose={onClose} />}
      </LoadView>
    </Card>
  );
}

function Picker({
  menus,
  onAdd,
  onClose,
}: {
  menus: MenuWithItems[];
  onAdd: (items: CompMenuItem[]) => void;
  onClose: () => void;
}) {
  const theme = useTheme();
  const [picked, setPicked] = useState<Set<string>>(new Set());

  if (menus.length === 0) {
    return (
      <>
        <Message>No other items to add. Items already on this menu aren&apos;t listed.</Message>
        <Button label="Close" variant="secondary" onPress={onClose} />
      </>
    );
  }

  function toggle(id: string) {
    setPicked((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const allItems = menus.flatMap((m) => m.comp_menu_items);

  return (
    <>
      <ThemedText type="small" themeColor="textSecondary">
        Tap the items you want. They come with their price, description, allergens and photo, and
        stay linked: editing one later updates it on every menu it&apos;s on.
      </ThemedText>
      {menus.map((menu) => (
        <View key={menu.id} style={styles.group}>
          <ThemedText type="smallBold">
            {menu.name}
            {menu.archived_at ? ' (archived)' : ''}
          </ThemedText>
          {[...menu.comp_menu_items]
            .sort((a, b) => a.position - b.position)
            .map((item) => {
              const on = picked.has(item.id);
              return (
                <Pressable
                  key={item.id}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                  onPress={() => toggle(item.id)}
                  style={[
                    styles.item,
                    {
                      backgroundColor: on ? theme.backgroundSelected : theme.backgroundElement,
                      borderColor: on ? theme.accent : 'transparent',
                    },
                  ]}>
                  <ThemedText type="small" style={styles.check}>
                    {on ? '☑' : '☐'}
                  </ThemedText>
                  <ThemedText type="small" style={styles.itemName}>
                    {item.name}
                  </ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">
                    {formatMoney(item.retail_value_cents)}
                  </ThemedText>
                </Pressable>
              );
            })}
        </View>
      ))}
      <Button
        label={
          picked.size
            ? `Add ${picked.size} ${picked.size === 1 ? 'item' : 'items'}`
            : 'Pick items to add'
        }
        disabled={picked.size === 0}
        onPress={() => onAdd(allItems.filter((i) => picked.has(i.id)))}
      />
      <Button label="Cancel" variant="secondary" onPress={onClose} />
    </>
  );
}

const styles = StyleSheet.create({
  group: {
    gap: Spacing.one,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.three,
    borderRadius: Spacing.two,
    borderWidth: 1,
  },
  check: {
    fontSize: 18,
  },
  itemName: {
    flex: 1,
  },
});
