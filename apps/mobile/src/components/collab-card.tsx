import { Link } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { Card } from '@/components/card';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import {
  closedAt,
  formatDate,
  formatMoney,
  isEnded,
  nextStepText,
  STATUS_LABELS,
} from '@/lib/collab-status';
import type { Collab, UserRole } from '@/lib/types';

type CollabCardProps = {
  collab: Collab;
  role: UserRole;
  /** The other side's name. */
  otherName: string;
  /** Show when the collab was initiated (offer sent) and closed. */
  showDates?: boolean;
};

export function CollabCard({ collab, role, otherName, showDates }: CollabCardProps) {
  return (
    <Link href={`/collab/${collab.id}`} asChild>
      <Pressable style={({ pressed }) => pressed && styles.pressed}>
        <Card>
          <View style={styles.row}>
            <ThemedText type="smallBold" style={styles.name}>
              {otherName}
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {STATUS_LABELS[collab.status]}
            </ThemedText>
          </View>
          <ThemedText type="small" themeColor="textSecondary">
            Tier {collab.tier} · {collab.comp_menu_name} · {formatMoney(collab.comp_total_cents)}
          </ThemedText>
          <ThemedText type="small">{nextStepText(collab, role)}</ThemedText>
          {showDates ? (
            <ThemedText type="small" themeColor="textSecondary">
              Initiated {formatDate(collab.offered_at)}
              {isEnded(collab.status) ? ` · Closed ${formatDate(closedAt(collab))}` : ''}
            </ThemedText>
          ) : null}
        </Card>
      </Pressable>
    </Link>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  name: {
    flexShrink: 1,
  },
  pressed: {
    opacity: 0.7,
  },
});
