import { type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { WeeklyAvailability } from '@/lib/availability';

/** A creator has "hours set" once they've picked at least one day they're free. */
export function hasHours(weekly: WeeklyAvailability | null | undefined) {
  return !!weekly && Object.keys(weekly).length > 0;
}

/** Can this creator get offers? They need availability set and offers switched on. */
export function canGetOffers(creator: {
  weekly_availability: WeeklyAvailability | null | undefined;
  accepting_offers: boolean | null | undefined;
}) {
  return hasHours(creator.weekly_availability) && creator.accepting_offers !== false;
}

function Notice({ title, body, children }: { title: string; body: string; children?: ReactNode }) {
  const theme = useTheme();
  return (
    <View
      accessibilityRole="alert"
      style={[styles.box, { borderColor: theme.warning, backgroundColor: theme.backgroundElement }]}>
      <ThemedText type="smallBold" style={{ color: theme.warning }}>
        ⚠ {title}
      </ThemedText>
      <ThemedText type="small">{body}</ThemedText>
      {children}
    </View>
  );
}

/**
 * Tells a creator that without the days they're free, restaurants can't send them offers
 * (migration 0023). Extra content (e.g. a button) goes underneath.
 */
export function NoHoursWarning({ children }: { children?: ReactNode }) {
  return (
    <Notice
      title="Hours not set"
      body="You won’t receive offers until your availability is set. Pick the days and times you’re normally free; you can change them any time. If you can’t take offers right now, turn off Accepting offers in your profile instead.">
      {children}
    </Notice>
  );
}

/** Tells a creator their offers are paused (migration 0024). */
export function OffersPausedWarning({ children }: { children?: ReactNode }) {
  return (
    <Notice
      title="Not accepting offers"
      body="Restaurants can’t send you offers while Accepting offers is off. Your availability is saved; turn it back on in your profile when you’re ready.">
      {children}
    </Notice>
  );
}

const styles = StyleSheet.create({
  box: {
    borderWidth: 1,
    borderRadius: Spacing.three,
    padding: Spacing.three,
    gap: Spacing.two,
  },
});
