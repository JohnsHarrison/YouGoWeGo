import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { MenuItemGrid } from '@/components/menu-item-details';
import { Message } from '@/components/message';
import { Section } from '@/components/section';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { errorMessage, useLoad } from '@/hooks/use-load';
import { useTheme } from '@/hooks/use-theme';
import {
  asCardItem,
  loadMyMarks,
  loadPublicMenu,
  lovesText,
  MIN_PUBLIC_LOVES,
  type PublicDish,
  publicPriceText,
} from '@/lib/dish-marks';
import { rpc } from '@/lib/supabase';
import { useAuth } from '@/providers/auth-provider';

type Mark = 'loved' | 'tried';

/**
 * A restaurant's public Menu, for guests and diners. Diners can mark each dish "Tried it"
 * or "Loved it"; everyone sees how many diners loved a dish, from 3 loves up.
 */
export function PublicMenu({ restaurantId }: { restaurantId: string }) {
  const { session, profile } = useAuth();
  const signedIn = Boolean(session);
  const isDiner = profile?.role === 'diner' && profile.approval_status === 'approved';

  const { state } = useLoad(async () => {
    const [dishes, marks] = await Promise.all([
      loadPublicMenu(restaurantId),
      isDiner ? loadMyMarks(restaurantId) : Promise.resolve({} as Record<string, Mark>),
    ]);
    return { dishes, marks };
  }, [restaurantId, isDiner]);

  if (state.status === 'error') return <Message>{state.message}</Message>;
  if (state.status !== 'ready' || !state.data.dishes.length) return null;

  return (
    <MenuBody restaurantId={restaurantId} initial={state.data} isDiner={isDiner} signedIn={signedIn} />
  );
}

function MenuBody({
  restaurantId,
  initial,
  isDiner,
  signedIn,
}: {
  restaurantId: string;
  signedIn: boolean;
  initial: { dishes: PublicDish[]; marks: Record<string, Mark> };
  isDiner: boolean;
}) {
  const [dishes, setDishes] = useState(initial.dishes);
  const [marks, setMarks] = useState(initial.marks);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function change(dish: PublicDish, next: Mark | null) {
    const before = marks[dish.id] ?? null;
    if (before === next) return;
    setBusy(dish.id);
    setMessage(null);
    try {
      if (next === 'loved') await rpc('mark_dish', { dish: dish.id, love: true });
      else if (next === 'tried' && before === 'loved') await rpc('unmark_dish', { dish: dish.id, what: 'love' });
      else if (next === 'tried') await rpc('mark_dish', { dish: dish.id, love: false });
      else await rpc('unmark_dish', { dish: dish.id, what: 'tried' });
      setMarks((m) => {
        const copy = { ...m };
        if (next) copy[dish.id] = next;
        else delete copy[dish.id];
        return copy;
      });
      // Refresh the public counts, so the diner sees their love land (or leave).
      if ((before === 'loved') !== (next === 'loved')) setDishes(await loadPublicMenu(restaurantId));
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setBusy(null);
    }
  }

  const byId = new Map(dishes.map((d) => [d.id, d]));

  return (
    <Section title="Menu">
      {isDiner ? (
        <ThemedText type="small" themeColor="textSecondary">
          Mark what you&apos;ve had. Only you see your marks; dishes show how many diners loved
          them once {MIN_PUBLIC_LOVES} have.
        </ThemedText>
      ) : signedIn ? null : (
        <Pressable onPress={() => router.push('/sign-up')}>
          <ThemedText type="small" themeColor="textSecondary">
            Love food? <ThemedText type="linkPrimary">Join as a diner</ThemedText> to keep a
            private log of the dishes you tried and loved.
          </ThemedText>
        </Pressable>
      )}
      {message ? <Message>{message}</Message> : null}
      <MenuItemGrid
        items={dishes.map(asCardItem)}
        keyOf={(item) => item.id}
        priceTextOf={(item) => publicPriceText(byId.get(item.id)!)}
        renderExtra={(item) => {
          const dish = byId.get(item.id)!;
          const loves = lovesText(dish.loves);
          return (
            <View style={styles.extra}>
              {dish.variants.length > 1 ? (
                <ThemedText type="small" themeColor="textSecondary">
                  {dish.variants.map((v) => v.label).join(' · ')}
                </ThemedText>
              ) : null}
              {loves ? <ThemedText type="smallBold">{loves}</ThemedText> : null}
              {isDiner ? (
                <MarkButtons
                  mark={marks[dish.id] ?? null}
                  busy={busy === dish.id}
                  onChange={(next) => change(dish, next)}
                />
              ) : null}
            </View>
          );
        }}
      />
    </Section>
  );
}

function MarkButtons({
  mark,
  busy,
  onChange,
}: {
  mark: Mark | null;
  busy: boolean;
  onChange: (next: Mark | null) => void;
}) {
  const tried = mark !== null;
  const loved = mark === 'loved';
  return (
    <View style={styles.marks}>
      <MarkChip
        label={tried ? '✓ Tried it' : 'Tried it'}
        on={tried}
        disabled={busy}
        // Untrying a loved dish takes the love back too.
        onPress={() => onChange(tried ? null : 'tried')}
      />
      <MarkChip
        label={loved ? '👍 Loved it' : '👍 Love it'}
        on={loved}
        disabled={busy}
        onPress={() => onChange(loved ? 'tried' : 'loved')}
      />
    </View>
  );
}

function MarkChip({
  label,
  on,
  disabled,
  onPress,
}: {
  label: string;
  on: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: on, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        {
          backgroundColor: on ? theme.accent : theme.background,
          borderColor: on ? theme.accent : theme.border,
          opacity: disabled ? 0.5 : pressed ? 0.8 : 1,
        },
      ]}>
      <ThemedText type="smallBold" style={{ color: on ? '#fff' : theme.text }}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  extra: {
    gap: Spacing.one,
    marginTop: Spacing.one,
  },
  marks: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  chip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.one,
  },
});
