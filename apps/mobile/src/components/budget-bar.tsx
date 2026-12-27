import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { type Budget, budgetAfter } from '@/lib/budget';
import { formatMoney } from '@/lib/collab-status';

/**
 * The monthly budget as a bar: what's already used this month, then (optionally) what one
 * comp list would add, in red once it goes over. Private to the restaurant.
 */
export function BudgetBar({ budget, adding = 0 }: { budget: Budget; adding?: number }) {
  const theme = useTheme();
  const total = budget.budget_cents;
  if (total === null) return null;
  const after = budgetAfter(budget, adding)!;
  // Widths as shares of the budget (or of the spend, once it goes over).
  const scale = Math.max(total, budget.used_cents + adding, 1);
  const usedShare = (budget.used_cents / scale) * 100;
  const addingShare = (adding / scale) * 100;

  return (
    <View style={styles.wrap}>
      <View
        style={[styles.track, { backgroundColor: theme.backgroundSelected, borderColor: theme.border }]}
        accessibilityRole="progressbar"
        accessibilityLabel={
          after.over
            ? `Over your monthly budget by ${formatMoney(-after.left)}`
            : `${formatMoney(after.left)} of ${formatMoney(total)} left this month`
        }>
        <View style={[styles.fill, { width: `${usedShare}%`, backgroundColor: theme.textSecondary }]} />
        {adding > 0 ? (
          <View
            style={[
              styles.fill,
              {
                width: `${addingShare}%`,
                backgroundColor: after.over ? theme.danger : theme.accent,
              },
            ]}
          />
        ) : null}
      </View>
      <ThemedText
        type="small"
        themeColor={after.over ? undefined : 'textSecondary'}
        style={after.over ? [styles.over, { color: theme.danger }] : undefined}>
        {after.over
          ? `⚠ ${formatMoney(-after.left)} over your ${formatMoney(total)} monthly budget`
          : `${formatMoney(after.left)} of ${formatMoney(total)} left this month${adding > 0 ? ' after this offer' : ''}`}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: Spacing.one,
  },
  track: {
    height: 14,
    borderWidth: 2,
    borderRadius: 7,
    flexDirection: 'row',
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
  },
  over: {
    fontWeight: 600,
  },
});
