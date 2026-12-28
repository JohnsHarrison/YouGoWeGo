import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { BudgetBar } from '@/components/budget-bar';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { ChipSelect } from '@/components/chip-select';
import { ChoiceChips } from '@/components/choice-chips';
import { CompListView } from '@/components/comp-list-view';
import { DishPicture } from '@/components/dish-picture';
import { DietaryBadges } from '@/components/menu-item-details';
import { LoadView } from '@/components/load-view';
import { Message } from '@/components/message';
import { MoneyField } from '@/components/money-field';
import { Screen } from '@/components/screen';
import { Section } from '@/components/section';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { errorMessage, unwrap, useLoad } from '@/hooks/use-load';
import { useTheme } from '@/hooks/use-theme';
import { type Budget, listCost, loadBudget } from '@/lib/budget';
import { formatMoney, todayIso } from '@/lib/collab-status';
import { COMP_LIST_SELECT, type CompListWithCosts } from '@/lib/comp-lists';
import {
  allTags,
  describeCost,
  describePrice,
  describeUseBy,
  filterAndSort,
  MENU_ITEM_SELECT,
  MENU_SORTS,
  type MenuSort,
  urgencyColors,
  USE_BY_FILTERS,
  type UseByFilter,
  variantsOf,
} from '@/lib/menu';
import { goBack } from '@/lib/navigation';
import { supabase } from '@/lib/supabase';
import type { CompItemSnapshot, CompMenuItem, MenuItem, MenuItemVariant } from '@/lib/types';
import { useAuth } from '@/providers/auth-provider';

/** Same limit as the database (0035). */
const MAX_QUANTITY = 50;
const ON_CAMERA_CHIP = '📷 On camera';
const VIEWS = ['Manager', 'Creator'] as const;
type BuilderView = (typeof VIEWS)[number];

/** One dish on the comp list being built. */
type Line = {
  key: string;
  /** The dish on the Menu; null when the dish has since been deleted. */
  menuItemId: string | null;
  /**
   * The dish's chosen variant (0039). Required when the dish has variants; null until one
   * is picked (e.g. variants were added to the dish after the list was saved).
   */
  variantId: string | null;
  quantity: number;
  /** For an item whose dish was deleted: the copy saved on the comp list. */
  saved: CompMenuItem | null;
  /** The copy saved on the comp list, kept for its variant label. */
  savedVariantLabel: string | null;
};

/**
 * The dish (and variant, for a dish with variants) whose missing cost is being asked for,
 * and whether to add it afterwards.
 */
type CostPrompt = { dishId: string; variantId: string | null; thenAdd: boolean };

const costKey = (dishId: string, variantId: string | null) => `${dishId}:${variantId ?? ''}`;

let nextKey = 0;
const newKey = () => `line-${nextKey++}`;

/** Build (id = "new") or edit a comp list from the restaurant's Menu. */
export default function CompListScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const isNew = id === 'new';
  const { session, profile } = useAuth();
  const userId = session!.user.id;

  const { state } = useLoad(async () => {
    const [list, dishes, budget] = await Promise.all([
      isNew
        ? Promise.resolve(null)
        : supabase
            .from('comp_menus')
            .select(COMP_LIST_SELECT)
            .eq('id', id)
            .single()
            .then((result) => unwrap(result) as unknown as CompListWithCosts),
      supabase
        .from('menu_items')
        .select(MENU_ITEM_SELECT)
        .eq('restaurant_id', userId)
        .order('name')
        .then((result) => unwrap(result) as MenuItem[]),
      loadBudget(),
    ]);
    return { list, dishes, budget };
  }, [id, userId]);

  return (
    <Screen variant="stack">
      {profile?.role !== 'restaurant' ? (
        <Message>Only restaurant accounts can build comp lists.</Message>
      ) : (
        <LoadView state={state}>{(data) => <Builder {...data} />}</LoadView>
      )}
    </Screen>
  );
}

function Builder({
  list,
  dishes: initialDishes,
  budget,
}: {
  list: CompListWithCosts | null;
  dishes: MenuItem[];
  budget: Budget;
}) {
  const { session } = useAuth();
  const theme = useTheme();
  const today = todayIso();
  // Kept in state so a cost entered from the prompt shows up straight away.
  const [dishes, setDishes] = useState(initialDishes);
  const dishById = new Map(dishes.map((d) => [d.id, d]));

  const [name, setName] = useState(list?.name ?? '');
  const [notes, setNotes] = useState(list?.notes ?? '');
  const [lines, setLines] = useState<Line[]>(() =>
    [...(list?.comp_menu_items ?? [])]
      .sort((a, b) => a.position - b.position)
      .map((item) => {
        const dish = item.menu_item_id
          ? initialDishes.find((d) => d.id === item.menu_item_id)
          : undefined;
        const variantStillThere =
          !!dish && !!item.variant_id && variantsOf(dish).some((v) => v.id === item.variant_id);
        return {
          key: newKey(),
          menuItemId: dish ? dish.id : null,
          variantId: variantStillThere ? item.variant_id : null,
          quantity: item.quantity,
          saved: dish ? null : item,
          savedVariantLabel: item.variant_label,
        };
      }),
  );

  const [picking, setPicking] = useState(!list);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [sort, setSort] = useState<MenuSort>('Name');
  const [useBy, setUseBy] = useState<UseByFilter>('Any');
  const [onCamera, setOnCamera] = useState(false);
  const [tags, setTags] = useState<string[]>([]);

  const [prompt, setPrompt] = useState<CostPrompt | null>(null);
  /** Dishes the restaurant chose to add without a cost: don't ask again this time. */
  const [skippedCost, setSkippedCost] = useState<Set<string>>(new Set());

  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [view, setView] = useState<BuilderView>('Manager');

  /**
   * The copy a creator gets of one dish: the same fields the database copies onto an offer
   * (snapshot_comp_items, 0035). No cost, use-by or on-camera.
   */
  function creatorCopy(line: Line): CompItemSnapshot {
    const dish = lineDish(line);
    const source = dish
      ? { ...dish, retail_value_cents: linePrice(line) }
      : line.saved!;
    return {
      name: source.name,
      variant: lineVariantLabel(line),
      retail_value_cents: source.retail_value_cents,
      quantity: line.quantity,
      ingredients: source.ingredients,
      allergens: source.allergens,
      allergy_notes: source.allergy_notes,
      badges: source.badges,
      photo_path: source.photo_path,
    };
  }

  // Totals: menu value (price × quantity) and cost to make, against the budget.
  const lineDish = (line: Line) => (line.menuItemId ? dishById.get(line.menuItemId) : undefined);
  function lineVariant(line: Line): MenuItemVariant | undefined {
    const dish = lineDish(line);
    return dish && line.variantId ? variantsOf(dish).find((v) => v.id === line.variantId) : undefined;
  }
  /** A line whose dish has variants but none picked yet: it can't be saved like this. */
  const needsVariant = (line: Line) => {
    const dish = lineDish(line);
    return !!dish && variantsOf(dish).length > 0 && !lineVariant(line);
  };
  function lineVariantLabel(line: Line) {
    if (lineDish(line)) return lineVariant(line)?.label ?? null;
    return line.savedVariantLabel;
  }
  function linePrice(line: Line) {
    return (
      lineVariant(line)?.price_cents ??
      lineDish(line)?.price_cents ??
      line.saved?.retail_value_cents ??
      0
    );
  }
  /** The chosen variant's cost, or the dish's; null when none is entered (or none picked). */
  function lineCost(line: Line) {
    const dish = lineDish(line);
    if (!dish) return null;
    if (variantsOf(dish).length) return lineVariant(line)?.cost_cents ?? null;
    return dish.cost_cents;
  }
  const lineName = (line: Line) => {
    const label = lineVariantLabel(line);
    const base = lineDish(line)?.name ?? line.saved?.name ?? 'dish';
    return label ? `${base} (${label})` : base;
  };
  const retail = lines.reduce((sum, l) => sum + linePrice(l) * l.quantity, 0);
  const { cost, missing } = listCost(
    lines.map((l) => ({ quantity: l.quantity, cost_cents: lineCost(l) })),
  );

  const tagOptions = allTags(dishes);
  const activeTags = tags.filter((t) => tagOptions.some((o) => o.toLowerCase() === t.toLowerCase()));
  const shownDishes = filterAndSort(dishes, { tags: activeTags, useBy, onCamera, sort }, today);

  /** Adds one of a dish (in one variant): a new line, or one more on its existing line. */
  function addLine(dishId: string, variantId: string | null) {
    setLines((current) => {
      const existing = current.find((l) => l.menuItemId === dishId && l.variantId === variantId);
      if (existing) {
        return current.map((l) =>
          l === existing ? { ...l, quantity: Math.min(l.quantity + 1, MAX_QUANTITY) } : l,
        );
      }
      return [
        ...current,
        {
          key: newKey(),
          menuItemId: dishId,
          variantId,
          quantity: 1,
          saved: null,
          savedVariantLabel: null,
        },
      ];
    });
  }

  /**
   * Adds a dish (a dish with variants is always added as one of them), first asking for its
   * cost if it has none. The restaurant can skip that.
   */
  function addDish(dish: MenuItem, variant: MenuItemVariant | null) {
    const missingCost = variant ? variant.cost_cents === null : dish.cost_cents === null;
    const variantId = variant?.id ?? null;
    if (missingCost && !skippedCost.has(costKey(dish.id, variantId))) {
      setPrompt({ dishId: dish.id, variantId, thenAdd: true });
      return;
    }
    addLine(dish.id, variantId);
  }

  function setLineVariant(key: string, variantId: string) {
    setLines((current) => current.map((l) => (l.key === key ? { ...l, variantId } : l)));
  }

  function setQuantity(key: string, quantity: number) {
    setLines((current) =>
      current.map((l) =>
        l.key === key ? { ...l, quantity: Math.max(1, Math.min(quantity, MAX_QUANTITY)) } : l,
      ),
    );
  }

  /**
   * Saves the cost on the dish (or the variant) itself, so the Menu and every comp list use
   * it.
   */
  async function saveCost({ dishId, variantId, thenAdd }: CostPrompt, cents: number) {
    if (variantId) {
      unwrap(
        await supabase.from('menu_item_variants').update({ cost_cents: cents }).eq('id', variantId),
      );
      setDishes((current) =>
        current.map((d) =>
          d.id === dishId
            ? {
                ...d,
                menu_item_variants: (d.menu_item_variants ?? []).map((v) =>
                  v.id === variantId ? { ...v, cost_cents: cents } : v,
                ),
              }
            : d,
        ),
      );
    } else {
      unwrap(await supabase.from('menu_items').update({ cost_cents: cents }).eq('id', dishId));
      setDishes((current) =>
        current.map((d) => (d.id === dishId ? { ...d, cost_cents: cents } : d)),
      );
    }
    if (thenAdd) addLine(dishId, variantId);
    setPrompt(null);
  }

  function skipCost({ dishId, variantId, thenAdd }: CostPrompt) {
    setSkippedCost((current) => new Set(current).add(costKey(dishId, variantId)));
    if (thenAdd) addLine(dishId, variantId);
    setPrompt(null);
  }

  async function save() {
    setBusy(true);
    setMessage(null);
    try {
      if (!name.trim()) throw new Error('Give the comp list a name.');
      if (lines.length === 0) throw new Error('Add at least one dish from your Menu.');
      const unpicked = lines.find(needsVariant);
      if (unpicked) throw new Error(`Pick a variant of ${lineDish(unpicked)!.name}.`);
      const rows = lines.map((line, position) => {
        const dish = lineDish(line);
        // Name, price and details are copied from the dish and its variant (creators read
        // this copy on offers). The cost is never copied: it stays on the dish or variant.
        if (dish) {
          const variant = lineVariant(line);
          return {
            menu_item_id: dish.id,
            variant_id: variant?.id ?? null,
            variant_label: variant?.label ?? null,
            quantity: line.quantity,
            position,
            name: dish.name,
            retail_value_cents: linePrice(line),
            ingredients: dish.ingredients,
            allergens: dish.allergens,
            allergy_notes: dish.allergy_notes,
            badges: dish.badges,
            photo_path: dish.photo_path,
          };
        }
        const saved = line.saved!;
        return {
          menu_item_id: null,
          variant_id: null,
          variant_label: saved.variant_label,
          quantity: line.quantity,
          position,
          name: saved.name,
          retail_value_cents: saved.retail_value_cents,
          ingredients: saved.ingredients,
          allergens: saved.allergens,
          allergy_notes: saved.allergy_notes,
          badges: saved.badges,
          photo_path: saved.photo_path,
        };
      });

      let listId = list?.id;
      if (listId) {
        unwrap(
          await supabase
            .from('comp_menus')
            .update({ name: name.trim(), notes: notes.trim() || null })
            .eq('id', listId),
        );
        // Offers already sent keep their own copy of the items, so replacing them is safe.
        unwrap(await supabase.from('comp_menu_items').delete().eq('menu_id', listId));
      } else {
        const created = unwrap<{ id: string }>(
          await supabase
            .from('comp_menus')
            .insert({
              restaurant_id: session!.user.id,
              name: name.trim(),
              notes: notes.trim() || null,
            })
            .select('id')
            .single(),
        );
        listId = created.id;
      }
      unwrap(
        await supabase
          .from('comp_menu_items')
          .insert(rows.map((r) => ({ ...r, menu_id: listId })), { defaultToNull: false }),
      );
      goBack('/offers');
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
          .eq('id', list!.id),
      );
      goBack('/offers');
    } catch (error) {
      setMessage(errorMessage(error));
    }
  }

  const promptDish = prompt ? dishById.get(prompt.dishId) : undefined;
  const promptVariant =
    prompt && promptDish && prompt.variantId
      ? variantsOf(promptDish).find((v) => v.id === prompt.variantId)
      : undefined;
  const promptName = promptDish
    ? promptVariant
      ? `${promptDish.name} (${promptVariant.label})`
      : promptDish.name
    : '';

  return (
    <>
      <ThemedText type="small" themeColor="textSecondary">
        🔒 Private to your restaurant. Creators see the dishes, quantities and prices, never
        costs or your budget.
      </ThemedText>

      <ChoiceChips label="View as" options={VIEWS} value={view} onChange={setView} />

      {view === 'Creator' ? (
        <>
          <ThemedText type="small" themeColor="textSecondary">
            This is exactly what a creator sees on your offer, including unsaved changes. Costs,
            your budget, use-by dates and on-camera tags never appear.
          </ThemedText>
          {lines.length ? (
            <CompListView
              name={name.trim() || 'Untitled comp list'}
              items={lines.map(creatorCopy)}
              totalCents={retail}
              notes={notes.trim() || null}
            />
          ) : (
            <Message>Add dishes to see the creator&apos;s view.</Message>
          )}
        </>
      ) : (
        <>
      <TextField label="Comp list name" placeholder="Date night for 2" value={name} onChangeText={setName} />

      <Section title="Dishes in this comp list">
        {lines.length === 0 ? (
          <Message>No dishes yet. Add them from your Menu below.</Message>
        ) : (
          lines.map((line) => {
            const dish = lineDish(line);
            const variants = dish ? variantsOf(dish) : [];
            const unpicked = needsVariant(line);
            const lineCostCents = lineCost(line);
            return (
              <Card
                key={line.key}
                style={unpicked ? [styles.prompt, { borderColor: theme.danger }] : undefined}>
                <View style={styles.lineTop}>
                  <View style={styles.flex}>
                    <ThemedText type="smallBold">{lineName(line)}</ThemedText>
                    {unpicked ? (
                      <ThemedText type="small" style={[styles.link, { color: theme.danger }]}>
                        Pick a variant below.
                      </ThemedText>
                    ) : (
                      <ThemedText type="small" themeColor="textSecondary">
                        {formatMoney(linePrice(line))} each
                        {lineCostCents !== null ? ` · ${formatMoney(lineCostCents)} to make` : ''}
                      </ThemedText>
                    )}
                    {!dish ? (
                      <ThemedText type="small" themeColor="textSecondary">
                        No longer on your Menu. Its saved copy stays on this list; no cost is
                        counted.
                      </ThemedText>
                    ) : !unpicked && lineCostCents === null ? (
                      <Pressable
                        accessibilityRole="button"
                        onPress={() =>
                          setPrompt({ dishId: dish.id, variantId: line.variantId, thenAdd: false })
                        }>
                        <ThemedText type="small" style={[styles.link, { color: theme.accent }]}>
                          No cost entered (counted as $0). Add cost
                        </ThemedText>
                      </Pressable>
                    ) : null}
                  </View>
                  <Stepper
                    label={lineName(line)}
                    value={line.quantity}
                    onChange={(q) => setQuantity(line.key, q)}
                  />
                </View>
                {variants.length ? (
                  <ChipSelect
                    label="Variant"
                    options={variants.map(variantChip)}
                    selected={variants.filter((v) => v.id === line.variantId).map(variantChip)}
                    onChange={(chips) => {
                      const current = variants.find((v) => v.id === line.variantId);
                      const picked = variants.find(
                        (v) => v !== current && chips.includes(variantChip(v)),
                      );
                      if (picked) setLineVariant(line.key, picked.id);
                    }}
                  />
                ) : null}
                {prompt &&
                promptDish &&
                !prompt.thenAdd &&
                prompt.dishId === line.menuItemId &&
                prompt.variantId === line.variantId ? (
                  <CostPromptCard
                    name={lineName(line)}
                    thenAdd={false}
                    onSave={(cents) => saveCost(prompt, cents)}
                    onSkip={() => skipCost(prompt)}
                  />
                ) : null}
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setLines((current) => current.filter((l) => l.key !== line.key))}>
                  <ThemedText type="small" themeColor="textSecondary" style={styles.link}>
                    Remove
                  </ThemedText>
                </Pressable>
              </Card>
            );
          })
        )}
      </Section>

      <Card>
        <View style={styles.totalRow}>
          <ThemedText type="smallBold">Menu value</ThemedText>
          <ThemedText type="smallBold">{formatMoney(retail)}</ThemedText>
        </View>
        <View style={styles.totalRow}>
          <ThemedText type="smallBold">Cost to make</ThemedText>
          <ThemedText type="smallBold">{formatMoney(cost)}</ThemedText>
        </View>
        {lines.length ? (
          <ThemedText type="small" themeColor="textSecondary">
            {formatMoney(retail)} of food for {formatMoney(cost)} in cost
            {missing
              ? `. ${missing === 1 ? '1 dish has' : `${missing} dishes have`} no cost entered, so the real cost may be higher.`
              : '.'}
          </ThemedText>
        ) : null}
        <View style={styles.budget}>
          {budget.budget_cents === null ? (
            <ThemedText type="small" themeColor="textSecondary">
              Set a monthly budget in your profile to see how this offer fits.
            </ThemedText>
          ) : (
            <BudgetBar budget={budget} adding={cost} />
          )}
          <ThemedText type="small" themeColor="textSecondary">
            Saving doesn&apos;t use your budget. Each offer counts once it&apos;s sent.
          </ThemedText>
        </View>
      </Card>

      <Section title="Add from your Menu">
        {dishes.length === 0 ? (
          <>
            <Message>Your Menu is empty. Add the dishes you sell first.</Message>
            <Button
              label="Add a dish"
              variant="secondary"
              onPress={() => router.push({ pathname: '/menu-item/[id]', params: { id: 'new' } })}
            />
          </>
        ) : (
          <>
            {prompt && promptDish && prompt.thenAdd ? (
              <CostPromptCard
                name={promptName}
                thenAdd
                onSave={(cents) => saveCost(prompt, cents)}
                onSkip={() => skipCost(prompt)}
              />
            ) : null}
            <View style={styles.row}>
              <View style={styles.flex}>
                <Button
                  label={picking ? 'Hide dishes' : 'Show dishes'}
                  variant="secondary"
                  onPress={() => setPicking((p) => !p)}
                />
              </View>
              {picking ? (
                <View style={styles.flex}>
                  <Button
                    label={filtersOpen ? 'Hide sort & filter' : 'Sort & filter'}
                    variant="secondary"
                    onPress={() => setFiltersOpen((f) => !f)}
                  />
                </View>
              ) : null}
            </View>
            {picking && filtersOpen ? (
              <View style={styles.filters}>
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
              </View>
            ) : null}
            {picking ? (
              shownDishes.length === 0 ? (
                <Message>No dishes match these filters.</Message>
              ) : (
                shownDishes.map((dish) => (
                  <DishRow
                    key={dish.id}
                    dish={dish}
                    today={today}
                    inList={(variantId) =>
                      lines.find((l) => l.menuItemId === dish.id && l.variantId === variantId)
                        ?.quantity ?? 0
                    }
                    onAdd={(variant) => addDish(dish, variant)}
                  />
                ))
              )
            ) : null}
          </>
        )}
      </Section>

      <TextField
        label="Notes for the creator (optional)"
        placeholder="e.g. Drink can be any cocktail under $15"
        multiline
        value={notes}
        onChangeText={setNotes}
      />
        </>
      )}

      {message ? <Message>{message}</Message> : null}
      <Button label={busy ? 'Saving…' : 'Save comp list'} disabled={busy} onPress={save} />
      {list ? <Button label="Archive comp list" variant="secondary" onPress={archive} /> : null}
    </>
  );
}

/** − quantity + */
function Stepper({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (next: number) => void;
}) {
  const theme = useTheme();
  const step = (delta: number, text: string, disabled: boolean) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${delta > 0 ? 'One more' : 'One fewer'} ${label}`}
      disabled={disabled}
      onPress={() => onChange(value + delta)}
      style={({ pressed }) => [
        styles.stepButton,
        { backgroundColor: theme.backgroundSelected },
        (pressed || disabled) && styles.dimmed,
      ]}>
      <ThemedText type="smallBold">{text}</ThemedText>
    </Pressable>
  );
  return (
    <View style={styles.stepper}>
      {step(-1, '−', value <= 1)}
      <ThemedText type="smallBold" style={styles.quantity} accessibilityLabel={`${value} ${label}`}>
        {value}
      </ThemedText>
      {step(1, '+', value >= MAX_QUANTITY)}
    </View>
  );
}

/** "Large · $6.00", as a variant's chip and add button read. */
const variantChip = (v: MenuItemVariant) => `${v.label} · ${formatMoney(v.price_cents)}`;

/**
 * A dish on the Menu, with what it costs and earns, and a button to add it. A dish with
 * variants has one add button per variant instead: offers must name one.
 */
function DishRow({
  dish,
  today,
  inList,
  onAdd,
}: {
  dish: MenuItem;
  today: string;
  /** How many of the dish (in this variant) are already on the list. */
  inList: (variantId: string | null) => number;
  onAdd: (variant: MenuItemVariant | null) => void;
}) {
  const useByLabel = dish.use_by ? describeUseBy(dish.use_by, today) : null;
  const colors = useByLabel ? urgencyColors(useByLabel.urgency) : null;
  const variants = variantsOf(dish);
  const profit = describeCost(dish);
  const count = inList(null);
  return (
    <Card>
      <View style={styles.dishRow}>
        <DishPicture
          name={dish.name}
          photoPath={dish.photo_path}
          width={48}
          borderRadius={Spacing.two}
        />
        <View style={styles.flex}>
          <ThemedText type="smallBold">
            {dish.name}
            {dish.on_camera ? ' 📷' : ''}
          </ThemedText>
          <DietaryBadges badges={dish.badges} />
          <ThemedText type="small" themeColor="textSecondary">
            {describePrice(dish)} · {profit ? profit.text : 'no cost entered'}
          </ThemedText>
          {useByLabel ? (
            colors ? (
              <View style={[styles.pill, { backgroundColor: colors.color }]}>
                <ThemedText type="small" style={[styles.pillText, { color: colors.textColor }]}>
                  ⏱ {useByLabel.text}
                </ThemedText>
              </View>
            ) : (
              <ThemedText type="small" themeColor="textSecondary">
                ⏱ {useByLabel.text}
              </ThemedText>
            )
          ) : null}
        </View>
        {variants.length ? null : (
          <Button
            label={count ? `Add another (${count})` : 'Add'}
            variant={count ? 'secondary' : 'primary'}
            onPress={() => onAdd(null)}
          />
        )}
      </View>
      {variants.length ? (
        <View style={styles.variantButtons}>
          {variants.map((v) => {
            const n = inList(v.id);
            return (
              <Button
                key={v.id}
                label={`+ ${variantChip(v)}${n ? ` (${n})` : ''}`}
                accessibilityLabel={`Add ${dish.name} (${v.label})${n ? `, ${n} on the list` : ''}`}
                variant={n ? 'secondary' : 'primary'}
                onPress={() => onAdd(v)}
              />
            );
          })}
        </View>
      ) : null}
    </Card>
  );
}

/**
 * Asks for a dish's cost to make so the offer's cost and the budget tally are accurate.
 * Optional: the restaurant can add the dish without one.
 */
function CostPromptCard({
  name,
  thenAdd,
  onSave,
  onSkip,
}: {
  /** The dish, with its variant in brackets. */
  name: string;
  thenAdd: boolean;
  onSave: (cents: number) => Promise<void>;
  onSkip: () => void;
}) {
  const theme = useTheme();
  const [cents, setCents] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function save() {
    if (cents === null) return;
    setBusy(true);
    setMessage(null);
    try {
      await onSave(cents);
    } catch (error) {
      setMessage(errorMessage(error));
      setBusy(false);
    }
  }

  return (
    <Card style={[styles.prompt, { borderColor: theme.accent }]}>
      <ThemedText type="smallBold">What does {name} cost to make?</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        Add it for an accurate offer cost and budget tally. It&apos;s saved on the dish, so you
        only enter it once. Optional: skip it if you don&apos;t know.
      </ThemedText>
      <MoneyField
        accessibilityLabel={`Cost to make ${name}`}
        value={cents}
        onChange={setCents}
      />
      {message ? <Message>{message}</Message> : null}
      <View style={styles.row}>
        <View style={styles.flex}>
          <Button
            label={busy ? 'Saving…' : thenAdd ? 'Save cost and add' : 'Save cost'}
            disabled={busy || cents === null}
            onPress={save}
          />
        </View>
        <View style={styles.flex}>
          <Button
            label={thenAdd ? 'Add without cost' : 'Not now'}
            variant="secondary"
            disabled={busy}
            onPress={onSkip}
          />
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  row: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  lineTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  link: {
    fontWeight: 600,
    paddingVertical: Spacing.one,
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  budget: {
    marginTop: Spacing.two,
    gap: Spacing.two,
  },
  filters: {
    gap: Spacing.three,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  stepButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dimmed: {
    opacity: 0.4,
  },
  quantity: {
    minWidth: 24,
    textAlign: 'center',
  },
  variantButtons: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
    marginTop: Spacing.three,
  },
  dishRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  pill: {
    alignSelf: 'flex-start',
    paddingVertical: Spacing.half,
    paddingHorizontal: Spacing.two,
    borderRadius: Spacing.five,
  },
  pillText: {
    fontWeight: 600,
  },
  prompt: {
    borderWidth: 1,
    gap: Spacing.two,
  },
});
