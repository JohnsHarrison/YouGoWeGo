import { StyleSheet } from 'react-native';

import { ThemedView, type ThemedViewProps } from '@/components/themed-view';
import { hardShadow, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/** White paper with an ink outline and a hard shadow. */
export function Card({ style, ...rest }: ThemedViewProps) {
  const theme = useTheme();
  return (
    <ThemedView
      type="backgroundElement"
      style={[styles.card, { borderColor: theme.border }, hardShadow(theme.border), style]}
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
