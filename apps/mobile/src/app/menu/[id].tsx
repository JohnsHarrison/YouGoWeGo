import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { BudgetBar } from '@/components/budget-bar';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { ChipSelect } from '@/components/chip-select';
import { ChoiceChips } from '@/components/choice-chips';
import { CompListView } from '@/components/comp-list-view';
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
  describeProfit,
  describeUseBy,
  filterAndSort,
  MENU_SORTS,
  type MenuSort,
  urgencyColors,
  USE_BY_FILTERS,
  type UseByFilter,
} from '@/lib/menu';
import { menuPhotoUrl } from '@/lib/menu-photos';
import { goBack } from '@/lib/navigation';
import { supabase } from '@/lib/supabase';
import type { CompItemSnapshot, CompMenuItem, MenuItem } from '@/lib/types';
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
  quantity: number;
  /** For an item whose dish was deleted: the copy saved on the comp list. */
  saved: CompMenuItem | null;
};

/** The dish whose missing cost is being asked for, and whether to add it afterwards. */
type CostPrompt = { dishId: string; thenAdd: boolean };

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
        .select('*')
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
        const linked = item.menu_item_id && initialDishes.some((d) => d.id === item.menu_item_id);
        return {
          key: newKey(),
          menuItemId: linked ? item.menu_item_id : null,
          quantity: item.quantity,
          saved: linked ? null : item,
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
      ? { ...dish, retail_value_cents: dish.price_cents }
      : line.saved!;
    return {
      name: source.name,
      retail_value_cents: source.retail_value_cents,
      quantity: line.quantity,
      ingredients: source.ingredients,
      allergens: source.allergens,
      allergy_notes: source.allergy_notes,
      photo_path: source.photo_path,
    };
  }

  // Totals: menu value (price × quantity) and cost to make, against the budget.
  const lineDish = (line: Line) => (line.menuItemId ? dishById.get(line.menuItemId) : undefined);
  const linePrice = (line: Line) => lineDish(line)?.price_cents ?? line.saved?.retail_value_cents ?? 0;
  const retail = lines.reduce((sum, l) => sum + linePrice(l) * l.quantity, 0);
  const { cost, missing } = listCost(
    lines.map((l) => ({ quantity: l.quantity, cost_cents: lineDish(l)?.cost_cents ?? null })),
  );

  const tagOptions = allTags(dishes);
  const activeTags = tags.filter((t) => tagOptions.some((o) => o.toLowerCase() === t.toLowerCase()));
  const shownDishes = filterAndSort(dishes, { tags: activeTags, useBy, onCamera, sort }, today);

  function addLine(dishId: string) {
    setLines((current) => {
      const existing = current.find((l) => l.menuItemId === dishId);
      if (existing) {
        return current.map((l) =>
          l === existing ? { ...l, quantity: Math.min(l.quantity + 1, MAX_QUANTITY) } : l,
        );
      }
      return [...current, { key: newKey(), menuItemId: dishId, quantity: 1, saved: null }];
    });
  }

  /** Adds a dish, first asking for its cost if it has none (the restaurant can skip that). */
  function addDish(dish: MenuItem) {
    if (dish.cost_cents === null && !skippedCost.has(dish.id)) {
      setPrompt({ dishId: dish.id, thenAdd: true });
      return;
    }
    addLine(dish.id);
  }

  function setQuantity(key: string, quantity: number) {
    setLines((current) =>
      current.map((l) =>
        l.key === key ? { ...l, quantity: Math.max(1, Math.min(quantity, MAX_QUANTITY)) } : l,
      ),
    );
  }

  /** Saves the cost on the dish itself, so the Menu and every comp list use it. */
  async function saveCost(dishId: string, cents: number, thenAdd: boolean) {
    unwrap(await supabase.from('menu_items').update({ cost_cents: cents }).eq('id', dishId));
    setDishes((current) => current.map((d) => (d.id === dishId ? { ...d, cost_cents: cents } : d)));
    if (thenAdd) addLine(dishId);
    setPrompt(null);
  }

  function skipCost(dishId: string, thenAdd: boolean) {
    setSkippedCost((current) => new Set(current).add(dishId));
    if (thenAdd) addLine(dishId);
    setPrompt(null);
  }

  async function save() {
    setBusy(true);
    setMessage(null);
    try {
      if (!name.trim()) throw new Error('Give the comp list a name.');
      if (lines.length === 0) throw new Error('Add at least one dish from your Menu.');
      const rows = lines.map((line, position) => {
        const dish = lineDish(line);
        // Name, price and details are copied from the dish (creators read this copy on
        // offers). The cost is never copied: it stays on the dish.
        if (dish) {
          return {
            menu_item_id: dish.id,
            quantity: line.quantity,
            position,
            name: dish.name,
            retail_value_cents: dish.price_cents,
            ingredients: dish.ingredients,
            allergens: dish.allergens,
            allergy_notes: dish.allergy_notes,
            photo_path: dish.photo_path,
          };
        }
        const saved = line.saved!;
        return {
          menu_item_id: null,
          quantity: line.quantity,
          position,
          name: saved.name,
          retail_value_cents: saved.retail_value_cents,
          ingredients: saved.ingredients,
          allergens: saved.allergens,
          allergy_notes: saved.allergy_notes,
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
            return (
              <Card key={line.key}>
                <View style={styles.lineTop}>
                  <View style={styles.flex}>
                    <ThemedText type="smallBold">{dish?.name ?? line.saved?.name}</ThemedText>
                    <ThemedText type="small" themeColor="textSecondary">
                      {formatMoney(linePrice(line))} each
                      {dish?.cost_cents != null ? ` · ${formatMoney(dish.cost_cents)} to make` : ''}
                    </ThemedText>
                    {!dish ? (
                      <ThemedText type="small" themeColor="textSecondary">
                        No longer on your Menu. Its saved copy stays on this list; no cost is
                        counted.
                      </ThemedText>
                    ) : dish.cost_cents === null ? (
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => setPrompt({ dishId: dish.id, thenAdd: false })}>
                        <ThemedText type="small" style={[styles.link, { color: theme.accent }]}>
                          No cost entered (counted as $0). Add cost
                        </ThemedText>
                      </Pressable>
                    ) : null}
                  </View>
                  <Stepper
                    label={dish?.name ?? line.saved?.name ?? 'dish'}
                    value={line.quantity}
                    onChange={(q) => setQuantity(line.key, q)}
                  />
                </View>
                {prompt && promptDish && !prompt.thenAdd && prompt.dishId === line.menuItemId ? (
                  <CostPromptCard
                    dish={promptDish}
                    thenAdd={false}
                    onSave={(cents) => saveCost(promptDish.id, cents, false)}
                    onSkip={() => skipCost(promptDish.id, false)}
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
                dish={promptDish}
                thenAdd
                onSave={(cents) => saveCost(promptDish.id, cents, true)}
                onSkip={() => skipCost(promptDish.id, true)}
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
                    inList={lines.find((l) => l.menuItemId === dish.id)?.quantity ?? 0}
                    onAdd={() => addDish(dish)}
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

/** A dish on the Menu, with what it costs and earns, and a button to add it. */
function DishRow({
  dish,
  today,
  inList,
  onAdd,
}: {
  dish: MenuItem;
  today: string;
  inList: number;
  onAdd: () => void;
}) {
  const useByLabel = dish.use_by ? describeUseBy(dish.use_by, today) : null;
  const colors = useByLabel ? urgencyColors(useByLabel.urgency) : null;
  const profit = dish.cost_cents === null ? null : describeProfit(dish.price_cents, dish.cost_cents);
  return (
    <Card>
      <View style={styles.dishRow}>
        {dish.photo_path ? (
          <Image
            source={{ uri: menuPhotoUrl(dish.photo_path) }}
            style={styles.thumb}
            contentFit="cover"
            accessibilityLabel={`Photo of ${dish.name}`}
          />
        ) : null}
        <View style={styles.flex}>
          <ThemedText type="smallBold">
            {dish.name}
            {dish.on_camera ? ' 📷' : ''}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {formatMoney(dish.price_cents)}
            {dish.cost_cents === null
              ? ' · no cost entered'
              : ` · ${formatMoney(dish.cost_cents)} to make · ${profit!.text}`}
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
        <Button
          label={inList ? `Add another (${inList})` : 'Add'}
          variant={inList ? 'secondary' : 'primary'}
          onPress={onAdd}
        />
      </View>
    </Card>
  );
}

/**
 * Asks for a dish's cost to make so the offer's cost and the budget tally are accurate.
 * Optional: the restaurant can add the dish without one.
 */
function CostPromptCard({
  dish,
  thenAdd,
  onSave,
  onSkip,
}: {
  dish: MenuItem;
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
      <ThemedText type="smallBold">What does {dish.name} cost to make?</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        Add it for an accurate offer cost and budget tally. It&apos;s saved on the dish, so you
        only enter it once. Optional: skip it if you don&apos;t know.
      </ThemedText>
      <MoneyField
        accessibilityLabel={`Cost to make ${dish.name}`}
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
  dishRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  thumb: {
    width: 48,
    height: 48,
    borderRadius: Spacing.two,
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
