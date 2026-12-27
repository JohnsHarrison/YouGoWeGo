import { Image } from 'expo-image';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Switch, View } from 'react-native';

import { Button } from '@/components/button';
import { ChipSelect } from '@/components/chip-select';
import { DatePicker } from '@/components/date-range-picker';
import { LoadView } from '@/components/load-view';
import { Message } from '@/components/message';
import { MoneyField } from '@/components/money-field';
import { Screen } from '@/components/screen';
import { TagPicker } from '@/components/tag-picker';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { errorMessage, unwrap, useLoad } from '@/hooks/use-load';
import { useTheme } from '@/hooks/use-theme';
import { todayIso } from '@/lib/collab-status';
import {
  describeProfit,
  describeUseBy,
  MAX_MENU_TAGS,
  ON_CAMERA_TIP,
  SUGGESTED_MENU_TAGS,
  urgencyColors,
} from '@/lib/menu';
import { ALLERGENS, menuPhotoUrl, pickMenuPhoto, uploadMenuPhoto } from '@/lib/menu-photos';
import { goBack } from '@/lib/navigation';
import { cleanTags } from '@/lib/showcase';
import { supabase } from '@/lib/supabase';
import type { MenuItem } from '@/lib/types';
import { useAuth } from '@/providers/auth-provider';

/** Add (id = "new") or edit one dish on the restaurant's menu. */
export default function MenuItemScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const isNew = id === 'new';

  const { session } = useAuth();
  const userId = session!.user.id;

  const { state } = useLoad(async () => {
    const [item, tagRows] = await Promise.all([
      isNew
        ? Promise.resolve(null)
        : supabase
            .from('menu_items')
            .select('*')
            .eq('id', id)
            .single()
            .then((result) => unwrap(result) as MenuItem),
      // Tags already used on the menu, offered as chips so they stay consistent.
      supabase
        .from('menu_items')
        .select('tags')
        .eq('restaurant_id', userId)
        .then((result) => unwrap(result) as Pick<MenuItem, 'tags'>[]),
    ]);
    const usedTags = cleanTags(tagRows.flatMap((r) => r.tags)).sort((a, b) => a.localeCompare(b));
    return { item, tagOptions: cleanTags([...usedTags, ...SUGGESTED_MENU_TAGS]) };
  }, [id, userId]);

  return (
    <Screen variant="stack">
      <LoadView state={state}>
        {({ item, tagOptions }) => <ItemForm item={item} tagOptions={tagOptions} />}
      </LoadView>
    </Screen>
  );
}

function ItemForm({ item, tagOptions }: { item: MenuItem | null; tagOptions: string[] }) {
  const { session } = useAuth();
  const restaurantId = session!.user.id;
  const [name, setName] = useState(item?.name ?? '');
  const [cents, setCents] = useState<number | null>(item?.price_cents ?? null);
  const [costCents, setCostCents] = useState<number | null>(item?.cost_cents ?? null);
  const [ingredients, setIngredients] = useState(item?.ingredients ?? '');
  const [allergens, setAllergens] = useState<string[]>(item?.allergens ?? []);
  const [allergyNotes, setAllergyNotes] = useState(item?.allergy_notes ?? '');
  /** The saved photo, if any. */
  const [photoPath, setPhotoPath] = useState(item?.photo_path ?? null);
  const [tags, setTags] = useState<string[]>(item?.tags ?? []);
  const [onCamera, setOnCamera] = useState(item?.on_camera ?? false);
  /** YYYY-MM-DD, or null for no use-by date. */
  const [useBy, setUseBy] = useState<string | null>(item?.use_by ?? null);
  const [pickingUseBy, setPickingUseBy] = useState(false);
  const today = todayIso();
  /** A newly picked photo, uploaded on save. */
  const [newPhoto, setNewPhoto] = useState<{ uri: string; mimeType: string } | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const hasPhoto = !!(newPhoto || photoPath);

  async function choosePhoto() {
    try {
      const photo = await pickMenuPhoto();
      if (photo) setNewPhoto(photo);
    } catch (error) {
      setMessage(errorMessage(error));
    }
  }

  async function save() {
    setBusy(true);
    setMessage(null);
    try {
      const trimmed = name.trim();
      if (!trimmed) throw new Error('Give the item a name.');
      if (cents === null) throw new Error(`Enter a price for "${trimmed}".`);
      if (!ingredients.trim()) {
        throw new Error(`Add the ingredients or a description for "${trimmed}".`);
      }
      // Upload first, so a failed upload doesn't save the item without its photo.
      const path = newPhoto ? await uploadMenuPhoto(restaurantId, newPhoto) : photoPath;
      const fields = {
        name: trimmed,
        price_cents: cents,
        cost_cents: costCents,
        ingredients: ingredients.trim(),
        allergens,
        allergy_notes: allergyNotes.trim() || null,
        photo_path: path,
        tags,
        on_camera: onCamera,
        use_by: useBy,
      };
      if (item) {
        unwrap(await supabase.from('menu_items').update(fields).eq('id', item.id));
      } else {
        unwrap(
          await supabase.from('menu_items').insert({ ...fields, restaurant_id: restaurantId }),
        );
      }
      goBack('/menus');
    } catch (error) {
      setMessage(errorMessage(error));
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    setMessage(null);
    try {
      // Photos stay in storage: comp lists and sent offers may still show the same file.
      unwrap(await supabase.from('menu_items').delete().eq('id', item!.id));
      goBack('/menus');
    } catch (error) {
      setMessage(errorMessage(error));
      setBusy(false);
    }
  }

  return (
    <>
      <View style={styles.row}>
        <View style={styles.itemName}>
          <TextField label="Item" placeholder="Smash burger" value={name} onChangeText={setName} />
        </View>
        <View style={styles.itemValue}>
          <ThemedText type="smallBold">Menu price</ThemedText>
          <MoneyField
            accessibilityLabel={`Menu price${name.trim() ? ` of ${name.trim()}` : ''}`}
            value={cents}
            onChange={setCents}
          />
        </View>
      </View>

      <View style={styles.section}>
        <ThemedText type="smallBold">Cost to make (optional)</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          What one serving costs you in ingredients. Adding it shows your margin and markup. Only you see this.
        </ThemedText>
        <View style={styles.row}>
          <View style={styles.itemValue}>
            <MoneyField
              accessibilityLabel={`Cost to make${name.trim() ? ` ${name.trim()}` : ''}`}
              value={costCents}
              onChange={setCostCents}
            />
          </View>
          {/* Keeps the field the same width as the menu price above. */}
          <View style={styles.itemName} />
        </View>
        <MarginNote priceCents={cents} costCents={costCents} />
      </View>
      <TextField
        label="Ingredients/description"
        placeholder="Served on bread with lettuce, tomato, onion, pickle & seasoned mayo"
        multiline
        value={ingredients}
        onChangeText={setIngredients}
      />
      <ChipSelect label="Contains" options={ALLERGENS} selected={allergens} onChange={setAllergens} />
      <TextField
        placeholder="Other allergy notes (optional), e.g. fried in shared oil"
        value={allergyNotes}
        onChangeText={setAllergyNotes}
      />

      <TagPicker
        label="Tags (only you see these)"
        options={tagOptions}
        selected={tags}
        onChange={setTags}
        max={MAX_MENU_TAGS}
      />

      <View style={styles.switchRow}>
        <View style={styles.flex}>
          <ThemedText type="smallBold">📷 Looks good on camera</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {ON_CAMERA_TIP} Only you see this.
          </ThemedText>
        </View>
        <Switch
          value={onCamera}
          onValueChange={setOnCamera}
          disabled={busy}
          accessibilityLabel="Looks good on camera"
        />
      </View>

      <View style={styles.section}>
        <ThemedText type="smallBold">Use by (optional)</ThemedText>
        {useBy ? (
          <UseByStatus useBy={useBy} today={today} />
        ) : (
          <ThemedText type="small" themeColor="textSecondary">
            Set a date if the ingredients need to be used up. Only you see this.
          </ThemedText>
        )}
        {pickingUseBy ? (
          <DatePicker
            value={useBy}
            // A date already in the past stays pickable, so editing doesn't force a change.
            minDate={useBy && useBy < today ? useBy : today}
            onChange={(day) => {
              setUseBy(day);
              setPickingUseBy(false);
            }}
          />
        ) : null}
        <View style={styles.row}>
          <View style={styles.flex}>
            <Button
              label={pickingUseBy ? 'Close calendar' : useBy ? 'Change date' : 'Pick a date'}
              variant="secondary"
              disabled={busy}
              onPress={() => setPickingUseBy((p) => !p)}
            />
          </View>
          {useBy ? (
            <View style={styles.flex}>
              <Button
                label="No use-by date"
                variant="secondary"
                disabled={busy}
                onPress={() => {
                  setUseBy(null);
                  setPickingUseBy(false);
                }}
              />
            </View>
          ) : null}
        </View>
      </View>

      {hasPhoto ? (
        <Image
          source={{ uri: newPhoto?.uri ?? menuPhotoUrl(photoPath!) }}
          style={styles.photo}
          contentFit="cover"
          accessibilityLabel={`Photo of ${name || 'this item'}`}
        />
      ) : null}
      <View style={styles.row}>
        <View style={styles.flex}>
          <Button
            label={hasPhoto ? 'Change photo' : 'Add photo'}
            variant="secondary"
            disabled={busy}
            onPress={choosePhoto}
          />
        </View>
        {hasPhoto ? (
          <View style={styles.flex}>
            <Button
              label="Remove photo"
              variant="secondary"
              disabled={busy}
              onPress={() => {
                setNewPhoto(null);
                setPhotoPath(null);
              }}
            />
          </View>
        ) : null}
      </View>

      {message ? <Message>{message}</Message> : null}
      <Button
        label={busy ? 'Saving…' : item ? 'Save changes' : 'Add to menu'}
        disabled={busy}
        onPress={save}
      />
      {item ? (
        confirmingDelete ? (
          <View style={styles.confirm}>
            <ThemedText type="small" themeColor="textSecondary">
              Delete {item.name} from your menu? Comp lists and offers already sent keep their
              own copy.
            </ThemedText>
            <View style={styles.row}>
              <View style={styles.flex}>
                <Button
                  label="Keep it"
                  variant="secondary"
                  disabled={busy}
                  onPress={() => setConfirmingDelete(false)}
                />
              </View>
              <View style={styles.flex}>
                <Button label="Delete" disabled={busy} onPress={remove} />
              </View>
            </View>
          </View>
        ) : (
          <Button
            label="Delete item"
            variant="secondary"
            disabled={busy}
            onPress={() => setConfirmingDelete(true)}
          />
        )
      ) : null}
    </>
  );
}

/**
 * Profit, margin (share of the price) and markup (share of the cost) once both numbers are
 * in; a warning if it costs more than it sells for.
 */
function MarginNote({ priceCents, costCents }: { priceCents: number | null; costCents: number | null }) {
  const theme = useTheme();
  if (priceCents === null || costCents === null) return null;
  const profit = describeProfit(priceCents, costCents);
  return (
    <ThemedText
      type="smallBold"
      style={profit.losing ? { color: theme.danger } : undefined}>
      {profit.text}
    </ThemedText>
  );
}

/** The use-by date as the Menu shows it: a colored pill within a week, plain text after. */
function UseByStatus({ useBy, today }: { useBy: string; today: string }) {
  const label = describeUseBy(useBy, today);
  const colors = urgencyColors(label.urgency);
  return (
    <View style={styles.useByRow}>
      {colors ? (
        <View style={[styles.pill, { backgroundColor: colors.color }]}>
          <ThemedText type="small" style={[styles.useByLabel, { color: colors.textColor }]}>
            ⏱ {label.text}
          </ThemedText>
        </View>
      ) : (
        <ThemedText type="small" style={styles.useByLabel}>
          ⏱ {label.text}
        </ThemedText>
      )}
      <ThemedText type="small" themeColor="textSecondary">
        Only you see this.
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  useByRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: Spacing.two,
  },
  pill: {
    paddingVertical: Spacing.half,
    paddingHorizontal: Spacing.two,
    borderRadius: Spacing.five,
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
    gap: Spacing.one,
  },
  flex: {
    flex: 1,
  },
  confirm: {
    gap: Spacing.two,
  },
  useByLabel: {
    fontWeight: 600,
  },
  section: {
    gap: Spacing.two,
  },
  photo: {
    width: '100%',
    aspectRatio: 4 / 3,
    borderRadius: Spacing.two,
  },
});
