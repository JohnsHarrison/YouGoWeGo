import { StyleSheet } from 'react-native';

import { ThemedView, type ThemedViewProps } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useShadow, useTheme } from '@/hooks/use-theme';

/** White paper with an ink outline and a hard shadow. */
export function Card({ style, ...rest }: ThemedViewProps) {
  const theme = useTheme();
  const shadow = useShadow();
  return (
    <ThemedView
      type="backgroundElement"
      style={[styles.card, { borderColor: theme.border }, shadow(), style]}
      {...rest}
    />
  );
}

const styles = StyleSheet.create({
  card: {
    padding: Spacing.three,
    borderRadius: Spacing.three,
    borderWidth: 2,
    gap: Spacing.one,
  },
});
