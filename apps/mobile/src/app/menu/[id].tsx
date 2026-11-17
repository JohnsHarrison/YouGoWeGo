import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { LoadView } from '@/components/load-view';
import { Message } from '@/components/message';
import { Screen } from '@/components/screen';
import { Section } from '@/components/section';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { errorMessage, unwrap, useLoad } from '@/hooks/use-load';
import { formatMoney, parseMoney } from '@/lib/collab-status';
import { supabase } from '@/lib/supabase';
import type { CompMenu } from '@/lib/types';
import { useAuth } from '@/providers/auth-provider';

type ItemDraft = { name: string; value: string };

/** Create (id = "new") or edit a comp menu. */
export default function MenuEditorScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const isNew = id === 'new';

  const { state } = useLoad(async () => {
    if (isNew) return null;
    const result = await supabase
      .from('comp_menus')
      .select('*, comp_menu_items(*)')
      .eq('id', id)
      .single();
    return unwrap(result) as CompMenu;
  }, [id]);

  return (
    <Screen variant="stack">
      <LoadView state={state}>{(menu) => <Editor menu={menu} />}</LoadView>
    </Screen>
  );
}

function Editor({ menu }: { menu: CompMenu | null }) {
  const { session } = useAuth();
  const [name, setName] = useState(menu?.name ?? '');
  const [notes, setNotes] = useState(menu?.notes ?? '');
  const [items, setItems] = useState<ItemDraft[]>(() => {
    const saved = [...(menu?.comp_menu_items ?? [])]
      .sort((a, b) => a.position - b.position)
      .map((i) => ({ name: i.name, value: (i.retail_value_cents / 100).toString() }));
    return saved.length ? saved : [{ name: '', value: '' }];
  });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const filled = items.filter((i) => i.name.trim());
  const total = filled.reduce((sum, i) => sum + (parseMoney(i.value) ?? 0), 0);

  function updateItem(index: number, change: Partial<ItemDraft>) {
    setItems((list) => list.map((x, i) => (i === index ? { ...x, ...change } : x)));
  }

  async function save() {
    setBusy(true);
    setMessage(null);
    try {
      if (!name.trim()) throw new Error('Give the menu a name.');
      if (filled.length === 0) throw new Error('Add at least one item.');
      const rows = filled.map((item, position) => {
        const cents = parseMoney(item.value);
        if (cents === null) throw new Error(`Check the price for "${item.name}".`);
        return { name: item.name.trim(), retail_value_cents: cents, position };
      });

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
        await supabase.from('comp_menu_items').insert(rows.map((r) => ({ ...r, menu_id: menuId }))),
      );
      router.back();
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
      router.back();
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
            <View style={styles.row}>
              <View style={styles.itemName}>
                <TextField
                  placeholder="Item"
                  value={item.name}
                  onChangeText={(text) => updateItem(i, { name: text })}
                />
              </View>
              <View style={styles.itemValue}>
                <TextField
                  placeholder="$ retail"
                  keyboardType="decimal-pad"
                  value={item.value}
                  onChangeText={(text) => updateItem(i, { value: text })}
                />
              </View>
            </View>
            {items.length > 1 ? (
              <Button
                label="Remove"
                variant="secondary"
                onPress={() => setItems((list) => list.filter((_, j) => j !== i))}
              />
            ) : null}
          </Card>
        ))}
        <Button
          label="Add item"
          variant="secondary"
          onPress={() => setItems((list) => [...list, { name: '', value: '' }])}
        />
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
});
