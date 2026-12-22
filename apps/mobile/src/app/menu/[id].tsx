import { Image } from 'expo-image';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { ChipSelect } from '@/components/chip-select';
import { LoadView } from '@/components/load-view';
import { Message } from '@/components/message';
import { MoneyField } from '@/components/money-field';
import { PastMenuItems } from '@/components/past-menu-items';
import { Screen } from '@/components/screen';
import { Section } from '@/components/section';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { errorMessage, unwrap, useLoad } from '@/hooks/use-load';
import { formatMoney } from '@/lib/collab-status';
import { ALLERGENS, menuPhotoUrl, pickMenuPhoto, uploadMenuPhoto } from '@/lib/menu-photos';
import { goBack } from '@/lib/navigation';
import { supabase } from '@/lib/supabase';
import type { CompMenu, CompMenuItem } from '@/lib/types';
import { useAuth } from '@/providers/auth-provider';

type ItemDraft = {
  name: string;
  /** Retail price in cents; null until one is entered. */
  cents: number | null;
  ingredients: string;
  allergens: string[];
  allergyNotes: string;
  /** The saved photo, if any. */
  photoPath: string | null;
  /** A newly picked photo, uploaded when the menu is saved. */
  newPhoto: { uri: string; mimeType: string } | null;
  /** Links copies of this item on other menus (0027); null for a new, unlinked item. */
  itemKey: string | null;
};

const EMPTY_ITEM: ItemDraft = {
  name: '',
  cents: null,
  ingredients: '',
  allergens: [],
  allergyNotes: '',
  photoPath: null,
  newPhoto: null,
  itemKey: null,
};

/** For each linked item, the names of the menus it's on. */
type Usage = Record<string, { menuId: string; name: string }[]>;

async function loadUsage(restaurantId: string) {
  const rows = unwrap(
    await supabase
      .from('comp_menu_items')
      .select('item_key, menu_id, comp_menus!inner(name, restaurant_id)')
      .eq('comp_menus.restaurant_id', restaurantId),
  ) as unknown as { item_key: string; menu_id: string; comp_menus: { name: string } }[];
  const usage: Usage = {};
  for (const r of rows) {
    (usage[r.item_key] ??= []).push({ menuId: r.menu_id, name: r.comp_menus.name });
  }
  return usage;
}

/** Create (id = "new") or edit a comp menu. */
export default function MenuEditorScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const isNew = id === 'new';
  const { session } = useAuth();
  const userId = session!.user.id;

  const { state } = useLoad(async () => {
    const [menu, usage] = await Promise.all([
      isNew
        ? Promise.resolve(null)
        : supabase
            .from('comp_menus')
            .select('*, comp_menu_items(*)')
            .eq('id', id)
            .single()
            .then((result) => unwrap(result) as CompMenu),
      loadUsage(userId),
    ]);
    return { menu, usage };
  }, [id, userId]);

  return (
    <Screen variant="stack">
      <LoadView state={state}>
        {({ menu, usage }) => <Editor menu={menu} usage={usage} />}
      </LoadView>
    </Screen>
  );
}

function Editor({ menu, usage }: { menu: CompMenu | null; usage: Usage }) {
  const { session } = useAuth();
  /** The other menus a linked item is also on. */
  const alsoOn = (key: string | null) =>
    key ? (usage[key] ?? []).filter((u) => u.menuId !== menu?.id) : [];
  const [name, setName] = useState(menu?.name ?? '');
  const [notes, setNotes] = useState(menu?.notes ?? '');
  const [items, setItems] = useState<ItemDraft[]>(() => {
    const saved = [...(menu?.comp_menu_items ?? [])]
      .sort((a, b) => a.position - b.position)
      .map(
        (i): ItemDraft => ({
          name: i.name,
          cents: i.retail_value_cents,
          ingredients: i.ingredients ?? '',
          allergens: i.allergens ?? [],
          allergyNotes: i.allergy_notes ?? '',
          photoPath: i.photo_path,
          newPhoto: null,
          itemKey: i.item_key,
        }),
      );
    return saved.length ? saved : [EMPTY_ITEM];
  });
  const [pickingPast, setPickingPast] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const filled = items.filter((i) => i.name.trim());
  const total = filled.reduce((sum, i) => sum + (i.cents ?? 0), 0);

  /** Copies items from other menus in, replacing the blank starter row if it's untouched. */
  function addPastItems(picked: CompMenuItem[]) {
    const copies = picked.map(
      (i): ItemDraft => ({
        name: i.name,
        cents: i.retail_value_cents,
        ingredients: i.ingredients ?? '',
        allergens: i.allergens ?? [],
        allergyNotes: i.allergy_notes ?? '',
        // Menu photos are never deleted, so the copy can share the same file.
        photoPath: i.photo_path,
        newPhoto: null,
        // Stays linked: editing it here updates the other menus it's on.
        itemKey: i.item_key,
      }),
    );
    setItems((list) => {
      const blank = (x: ItemDraft) =>
        !x.name.trim() && x.cents === null && !x.ingredients.trim() && !x.photoPath && !x.newPhoto;
      return [...list.filter((x) => !blank(x)), ...copies];
    });
    setPickingPast(false);
  }

  function updateItem(index: number, change: Partial<ItemDraft>) {
    setItems((list) => list.map((x, i) => (i === index ? { ...x, ...change } : x)));
  }

  async function choosePhoto(index: number) {
    try {
      const photo = await pickMenuPhoto();
      if (photo) updateItem(index, { newPhoto: photo });
    } catch (error) {
      setMessage(errorMessage(error));
    }
  }

  async function save() {
    setBusy(true);
    setMessage(null);
    try {
      if (!name.trim()) throw new Error('Give the menu a name.');
      if (filled.length === 0) throw new Error('Add at least one item.');
      for (const item of filled) {
        if (item.cents === null) throw new Error(`Enter a price for "${item.name.trim()}".`);
        if (!item.ingredients.trim()) {
          throw new Error(`Add the ingredients or a description for "${item.name.trim()}".`);
        }
      }
      // Upload newly picked photos first, so a failed upload doesn't leave a half-saved menu.
      const rows = [];
      for (const [position, item] of filled.entries()) {
        const photoPath = item.newPhoto
          ? await uploadMenuPhoto(session!.user.id, item.newPhoto)
          : item.photoPath;
        rows.push({
          name: item.name.trim(),
          retail_value_cents: item.cents!,
          position,
          ingredients: item.ingredients.trim() || null,
          allergens: item.allergens,
          allergy_notes: item.allergyNotes.trim() || null,
          photo_path: photoPath,
          // Unlinked (new) items get a fresh key from the database.
          ...(item.itemKey ? { item_key: item.itemKey } : {}),
        });
      }

      let menuId = menu?.id;
      if (menuId) {
        unwrap(
          await supabase
            .from('comp_menus')
            .update({ name: name.trim(), notes: notes.trim() || null })
            .eq('id', menuId),
        );
        // Offers keep their own copy of the items, so replacing them here is safe.
        unwrap(await supabase.from('comp_menu_items').delete().eq('menu_id', menuId));
      } else {
        const created = unwrap<{ id: string }>(
          await supabase
            .from('comp_menus')
            .insert({ restaurant_id: session!.user.id, name: name.trim(), notes: notes.trim() || null })
            .select('id')
            .single(),
        );
        menuId = created.id;
      }
      unwrap(
        await supabase.from('comp_menu_items').insert(
          rows.map((r) => ({ ...r, menu_id: menuId })),
          // New items leave item_key out: let the database give them a fresh one rather than
          // null, which happens when other rows in the same insert do have a key.
          { defaultToNull: false },
        ),
      );
      // Linked items: copy the changes to the same item on the restaurant's other menus.
      // (Position stays per menu.) Sent offers have their own copy and don't change.
      const linked = rows.filter((r) => r.item_key && alsoOn(r.item_key).length > 0);
      const results = await Promise.all(
        linked.map(({ position: _position, item_key, ...fields }) =>
          supabase
            .from('comp_menu_items')
            .update(fields)
            .eq('item_key', item_key!)
            .neq('menu_id', menuId!),
        ),
      );
      for (const result of results) unwrap(result);
      goBack('/menus');
    } catch (error) {
      setMessage(errorMessage(error));
      setBusy(false);
    }
  }

  async function archive() {
    try {
      unwrap(
        await supabase
          .from('comp_menus')
          .update({ archived_at: new Date().toISOString() })
          .eq('id', menu!.id),
      );
      goBack('/menus');
    } catch (error) {
      setMessage(errorMessage(error));
    }
  }

  return (
    <>
      <TextField label="Menu name" placeholder="Tasting for 1" value={name} onChangeText={setName} />

      <Section title="Items">
        {items.map((item, i) => (
          <Card key={i}>
            {alsoOn(item.itemKey).length ? (
              <View style={styles.linked}>
                <ThemedText type="small" themeColor="textSecondary" style={styles.linkedText}>
                  🔗 Also on {alsoOn(item.itemKey).map((u) => u.name).join(', ')}. Saving
                  updates it there too.
                </ThemedText>
                <Button
                  label="Change on this menu only"
                  variant="secondary"
                  onPress={() => updateItem(i, { itemKey: null })}
                />
              </View>
            ) : null}
            <View style={styles.row}>
              <View style={styles.itemName}>
                <TextField
                  placeholder="Item"
                  value={item.name}
                  onChangeText={(text) => updateItem(i, { name: text })}
                />
              </View>
              <View style={styles.itemValue}>
                <MoneyField
                  accessibilityLabel={`Retail price${item.name.trim() ? ` of ${item.name.trim()}` : ''}`}
                  value={item.cents}
                  onChange={(cents) => updateItem(i, { cents })}
                />
              </View>
            </View>
            <TextField
              label="Ingredients/description"
              placeholder="Served on bread with lettuce, tomato, onion, pickle & seasoned mayo"
              multiline
              value={item.ingredients}
              onChangeText={(text) => updateItem(i, { ingredients: text })}
            />
            <ChipSelect
              label="Contains"
              options={ALLERGENS}
              selected={item.allergens}
              onChange={(next) => updateItem(i, { allergens: next })}
            />
            <TextField
              placeholder="Other allergy notes (optional), e.g. fried in shared oil"
              value={item.allergyNotes}
              onChangeText={(text) => updateItem(i, { allergyNotes: text })}
            />
            {item.newPhoto || item.photoPath ? (
              <Image
                source={{ uri: item.newPhoto?.uri ?? menuPhotoUrl(item.photoPath!) }}
                style={styles.photo}
                contentFit="cover"
                accessibilityLabel={`Photo of ${item.name || 'this item'}`}
              />
            ) : null}
            <View style={styles.row}>
              <View style={styles.flex}>
                <Button
                  label={item.newPhoto || item.photoPath ? 'Change photo' : 'Add photo'}
                  variant="secondary"
                  disabled={busy}
                  onPress={() => choosePhoto(i)}
                />
              </View>
              {item.newPhoto || item.photoPath ? (
                <View style={styles.flex}>
                  <Button
                    label="Remove photo"
                    variant="secondary"
                    disabled={busy}
                    onPress={() => updateItem(i, { newPhoto: null, photoPath: null })}
                  />
                </View>
              ) : null}
            </View>
            {items.length > 1 ? (
              <Button
                label="Remove item"
                variant="secondary"
                onPress={() => setItems((list) => list.filter((_, j) => j !== i))}
              />
            ) : null}
          </Card>
        ))}
        <Button
          label="Add item"
          variant="secondary"
          onPress={() => setItems((list) => [...list, EMPTY_ITEM])}
        />
        {pickingPast ? (
          <PastMenuItems
            restaurantId={session!.user.id}
            excludeMenuId={menu?.id ?? null}
            excludeKeys={items.flatMap((x) => (x.itemKey ? [x.itemKey] : []))}
            onAdd={addPastItems}
            onClose={() => setPickingPast(false)}
          />
        ) : (
          <Button
            label="Add items from past menus"
            variant="secondary"
            onPress={() => setPickingPast(true)}
          />
        )}
        <ThemedText type="smallBold">Total retail value: {formatMoney(total)}</ThemedText>
      </Section>

      <TextField
        label="Notes for the creator (optional)"
        placeholder="e.g. Drink can be any cocktail under $15"
        multiline
        value={notes}
        onChangeText={setNotes}
      />

      {message ? <Message>{message}</Message> : null}
      <Button label={busy ? 'Saving…' : 'Save menu'} disabled={busy} onPress={save} />
      {menu ? <Button label="Archive menu" variant="secondary" onPress={archive} /> : null}
    </>
  );
}

const styles = StyleSheet.create({
  linked: {
    gap: Spacing.two,
  },
  linkedText: {
    flexShrink: 1,
  },
  row: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  itemName: {
    flex: 2,
  },
  itemValue: {
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  photo: {
    width: '100%',
    aspectRatio: 4 / 3,
    borderRadius: Spacing.two,
  },
});
