import { Image } from 'expo-image';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Switch, View } from 'react-native';

import {
  type BookedVisit,
  BookedVisitWarnings,
  findVisitsWithDish,
  visitDay,
} from '@/components/booked-visit-warnings';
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
  badgeChip,
  DIETARY_BADGES,
  describeProfit,
  describeUseBy,
  MAX_MENU_TAGS,
  MAX_VARIANTS,
  MENU_ITEM_SELECT,
  ON_CAMERA_TIP,
  sortBadges,
  SUGGESTED_MENU_TAGS,
  urgencyColors,
  variantsOf,
} from '@/lib/menu';
import { ALLERGENS, menuPhotoUrl, pickMenuPhoto, uploadMenuPhoto } from '@/lib/menu-photos';
import { goBack } from '@/lib/navigation';
import { cleanTags } from '@/lib/showcase';
import { supabase } from '@/lib/supabase';
import type { MenuItem, MenuItemVariant } from '@/lib/types';
import { useAuth } from '@/providers/auth-provider';

/** A variant on the form. `id` is set once it's saved. */
type VariantDraft = {
  key: string;
  id?: string;
  label: string;
  price: number | null;
  cost: number | null;
};

let nextVariantKey = 0;
const newVariantKey = () => `variant-${nextVariantKey++}`;

const VARIANT_PLACEHOLDERS = ['Small', 'Medium', 'Large', 'Extra large'];

/**
 * Brings the dish's saved variants in line with the form: deletes removed ones, updates the
 * rest and adds new ones, in the form's order. Comp list lines that used a deleted variant
 * keep their saved copy and must have a variant picked before the list is sent again.
 */
async function saveVariants(dishId: string, before: MenuItemVariant[], drafts: VariantDraft[]) {
  const kept = new Set(drafts.flatMap((d) => (d.id ? [d.id] : [])));
  const removed = before.filter((v) => !kept.has(v.id)).map((v) => v.id);
  if (removed.length) {
    unwrap(await supabase.from('menu_item_variants').delete().in('id', removed));
  }
  const row = (d: VariantDraft, position: number) => ({
    label: d.label,
    price_cents: d.price!,
    cost_cents: d.cost,
    position,
  });
  for (const [position, d] of drafts.entries()) {
    if (d.id) {
      unwrap(await supabase.from('menu_item_variants').update(row(d, position)).eq('id', d.id));
    }
  }
  const added = drafts.flatMap((d, position) =>
    d.id ? [] : [{ ...row(d, position), menu_item_id: dishId }],
  );
  if (added.length) unwrap(await supabase.from('menu_item_variants').insert(added));
}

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
            .select(MENU_ITEM_SELECT)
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
  /** Variants being edited; empty for a dish with a single price. */
  const [variants, setVariants] = useState<VariantDraft[]>(() =>
    item
      ? variantsOf(item).map((v) => ({
          key: v.id,
          id: v.id,
          label: v.label,
          price: v.price_cents,
          cost: v.cost_cents,
        }))
      : [],
  );
  const hasVariants = variants.length > 0;

  function updateVariant(key: string, change: Partial<VariantDraft>) {
    setVariants((current) => current.map((v) => (v.key === key ? { ...v, ...change } : v)));
  }

  /** The first variant takes the dish's current price and cost; the second starts empty. */
  function startVariants() {
    setVariants([
      { key: newVariantKey(), label: '', price: cents, cost: costCents },
      { key: newVariantKey(), label: '', price: null, cost: null },
    ]);
  }

  /** Removing down to one variant goes back to a single price, using that variant's. */
  function removeVariant(key: string) {
    const rest = variants.filter((v) => v.key !== key);
    if (rest.length === 1) {
      setCents(rest[0].price);
      setCostCents(rest[0].cost);
      setVariants([]);
    } else {
      setVariants(rest);
    }
  }
  const [ingredients, setIngredients] = useState(item?.ingredients ?? '');
  const [allergens, setAllergens] = useState<string[]>(item?.allergens ?? []);
  const [allergyNotes, setAllergyNotes] = useState(item?.allergy_notes ?? '');
  const [badges, setBadges] = useState<string[]>(sortBadges(item?.badges));
  /** The saved photo, if any. */
  const [photoPath, setPhotoPath] = useState(item?.photo_path ?? null);
  const [tags, setTags] = useState<string[]>(item?.tags ?? []);
  const [onCamera, setOnCamera] = useState(item?.on_camera ?? false);
  const [showOnMenu, setShowOnMenu] = useState(item?.show_on_menu ?? true);
  /** YYYY-MM-DD, or null for no use-by date. */
  const [useBy, setUseBy] = useState<string | null>(item?.use_by ?? null);
  const [pickingUseBy, setPickingUseBy] = useState(false);
  const today = todayIso();
  /** A newly picked photo, uploaded on save. */
  const [newPhoto, setNewPhoto] = useState<{ uri: string; mimeType: string } | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  /** Booked visits that include this dish, after renaming or removing it (case 18). */
  const [affected, setAffected] = useState<{ visits: BookedVisit[]; dish: string } | null>(
    null,
  );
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
      const cleaned = variants.map((v) => ({ ...v, label: v.label.trim() }));
      if (hasVariants) {
        const seen = new Set<string>();
        for (const [i, v] of cleaned.entries()) {
          if (!v.label) throw new Error(`Name variant ${i + 1} of "${trimmed}", e.g. Small or 12 oz.`);
          if (seen.has(v.label.toLowerCase())) {
            throw new Error(`"${trimmed}" has two variants called "${v.label}".`);
          }
          seen.add(v.label.toLowerCase());
          if (v.price === null) throw new Error(`Enter a menu price for ${trimmed} (${v.label}).`);
        }
      } else if (cents === null) {
        throw new Error(`Enter a price for "${trimmed}".`);
      }
      if (!ingredients.trim()) {
        throw new Error(`Add the ingredients or a description for "${trimmed}".`);
      }
      // Upload first, so a failed upload doesn't save the item without its photo.
      const path = newPhoto ? await uploadMenuPhoto(restaurantId, newPhoto) : photoPath;
      const fields = {
        name: trimmed,
        // With variants, the dish keeps the lowest price (for sorting) and no cost of its own.
        price_cents: hasVariants ? Math.min(...cleaned.map((v) => v.price!)) : cents!,
        cost_cents: hasVariants ? null : costCents,
        ingredients: ingredients.trim(),
        allergens,
        allergy_notes: allergyNotes.trim() || null,
        badges: sortBadges(badges),
        photo_path: path,
        tags,
        on_camera: onCamera,
        show_on_menu: showOnMenu,
        use_by: useBy,
      };
      let dishId = item?.id;
      if (dishId) {
        unwrap(await supabase.from('menu_items').update(fields).eq('id', dishId));
      } else {
        const created = unwrap<{ id: string }>(
          await supabase
            .from('menu_items')
            .insert({ ...fields, restaurant_id: restaurantId })
            .select('id')
            .single(),
        );
        dishId = created.id;
      }
      await saveVariants(dishId, item ? variantsOf(item) : [], hasVariants ? cleaned : []);
      // Renaming the dish or dropping a variant may mean a booked visit can't get it as
      // agreed. (Allergy and ingredient edits reach booked visits on their own.)
      const keptVariants = new Set(cleaned.flatMap((v) => (v.id ? [v.id] : [])));
      const changed =
        !!item &&
        (item.name.trim() !== trimmed || variantsOf(item).some((v) => !keptVariants.has(v.id)));
      const visits = changed
        ? await findVisitsWithDish(restaurantId, item!.id, item!.name).catch(() => [])
        : [];
      if (visits.length) {
        setAffected({ visits, dish: item!.name });
        setBusy(false);
        return;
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
      const visits = await findVisitsWithDish(restaurantId, item!.id, item!.name).catch(() => []);
      // Photos stay in storage: comp lists and sent offers may still show the same file.
      unwrap(await supabase.from('menu_items').delete().eq('id', item!.id));
      if (visits.length) {
        setAffected({ visits, dish: item!.name });
        setBusy(false);
        return;
      }
      goBack('/menus');
    } catch (error) {
      setMessage(errorMessage(error));
      setBusy(false);
    }
  }

  return (
    <>
      {hasVariants ? (
        <TextField label="Item" placeholder="Iced latte" value={name} onChangeText={setName} />
      ) : (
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
        </>
      )}

      <View style={styles.section}>
        <ThemedText type="smallBold">Variants{hasVariants ? '' : ' (optional)'}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {hasVariants
            ? 'Each variant has its own menu price and cost to make. Offers must name one.'
            : 'Sell this in more than one version, like sizes or ounces? Add variants, each with its own price and cost.'}
        </ThemedText>
        {variants.map((v, i) => (
          <VariantCard
            key={v.key}
            index={i}
            draft={v}
            dishName={name.trim()}
            disabled={busy}
            onChange={(change) => updateVariant(v.key, change)}
            onRemove={() => removeVariant(v.key)}
          />
        ))}
        {variants.length < MAX_VARIANTS ? (
          <Button
            label={hasVariants ? 'Add another variant' : 'Add variants'}
            variant="secondary"
            disabled={busy}
            onPress={() =>
              hasVariants
                ? setVariants((current) => [
                    ...current,
                    { key: newVariantKey(), label: '', price: null, cost: null },
                  ])
                : startVariants()
            }
          />
        ) : null}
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
      <ChipSelect
        label="Dietary badges (shown on the dish)"
        options={DIETARY_BADGES.map(badgeChip)}
        selected={DIETARY_BADGES.filter((b) => badges.includes(b.code)).map(badgeChip)}
        onChange={(chips) =>
          setBadges(DIETARY_BADGES.filter((b) => chips.includes(badgeChip(b))).map((b) => b.code))
        }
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
          <ThemedText type="smallBold">Show on menu</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            Guests and diners see this dish on your public Menu, with its photo, price,
            description and allergy details. Turn it off for things you don&apos;t sell to
            the public. You can still use it in comp lists.
          </ThemedText>
        </View>
        <Switch
          value={showOnMenu}
          onValueChange={setShowOnMenu}
          disabled={busy}
          accessibilityLabel="Show on menu"
        />
      </View>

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
      {affected ? (
        <BookedVisitWarnings
          visits={affected.visits}
          describe={(v) => `${v.creatorName}'s visit on ${visitDay(v)} includes ${affected.dish}.`}
          choices={[
            { label: 'Swap comp items', primary: true, open: { end: 'cant_serve_comp' } },
            { label: "I'll still serve it for this visit" },
            {
              label: "I can't serve it: cancel the visit",
              open: { end: 'cant_serve_comp', note: `We changed ${affected.dish} on our menu.` },
            },
          ]}
          onDone={() => goBack('/menus')}
        />
      ) : null}
      {affected ? null : (
      <>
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
      )}
    </>
  );
}

/** One variant: its name, menu price and cost to make, with the margin once both are in. */
function VariantCard({
  index,
  draft,
  dishName,
  disabled,
  onChange,
  onRemove,
}: {
  index: number;
  draft: VariantDraft;
  dishName: string;
  disabled: boolean;
  onChange: (change: Partial<VariantDraft>) => void;
  onRemove: () => void;
}) {
  const theme = useTheme();
  const which = `${dishName || 'item'} (${draft.label.trim() || `variant ${index + 1}`})`;
  return (
    <View style={[styles.variant, { borderColor: theme.border, backgroundColor: theme.backgroundSelected }]}>
      <View style={styles.variantTop}>
        <ThemedText type="smallBold" style={styles.flex}>
          Variant {index + 1}
        </ThemedText>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Remove ${which}`}
          disabled={disabled}
          onPress={onRemove}>
          <ThemedText type="small" style={[styles.remove, { color: theme.accent }]}>
            Remove
          </ThemedText>
        </Pressable>
      </View>
      <TextField
        label="Name"
        placeholder={`${VARIANT_PLACEHOLDERS[index] ?? 'Family size'}, 12 oz, half order…`}
        value={draft.label}
        maxLength={40}
        onChangeText={(label) => onChange({ label })}
      />
      <View style={styles.row}>
        <View style={styles.flex}>
          <ThemedText type="smallBold">Menu price</ThemedText>
          <MoneyField
            accessibilityLabel={`Menu price of ${which}`}
            value={draft.price}
            onChange={(price) => onChange({ price })}
          />
        </View>
        <View style={styles.flex}>
          <ThemedText type="smallBold">Cost to make</ThemedText>
          <MoneyField
            accessibilityLabel={`Cost to make ${which}`}
            value={draft.cost}
            onChange={(cost) => onChange({ cost })}
          />
        </View>
      </View>
      <MarginNote priceCents={draft.price} costCents={draft.cost} />
    </View>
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
  variant: {
    borderWidth: 2,
    borderRadius: Spacing.two,
    padding: Spacing.three,
    gap: Spacing.two,
  },
  variantTop: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  remove: {
    fontWeight: 600,
    paddingVertical: Spacing.one,
  },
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
