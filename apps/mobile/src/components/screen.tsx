import { type ReactNode } from 'react';
import { Platform, ScrollView, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { BottomTabInset, MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type ScreenProps = {
  title?: string;
  subtitle?: string;
  /**
   * tab: inside the tab bar. stack: under a stack header. plain: no header or tabs.
   */
  variant?: 'tab' | 'stack' | 'plain';
  children?: ReactNode;
};

/** Shared shell for screens: scrolling, safe areas, and an optional title block. */
export function Screen({ title, subtitle, variant = 'tab', children }: ScreenProps) {
  const insets = useSafeAreaInsets();
  const theme = useTheme();

  let paddingTop = insets.top + Spacing.four;
  let paddingBottom = insets.bottom + Spacing.four;
  if (variant === 'stack') paddingTop = Spacing.four;
  if (variant === 'tab') {
    // On web the tab bar floats over the top of the page instead of sitting at the bottom.
    if (Platform.OS === 'web') paddingTop = Spacing.six + Spacing.four;
    paddingBottom = insets.bottom + BottomTabInset + Spacing.three;
  }

  return (
    <ScrollView
      style={[styles.scrollView, { backgroundColor: theme.background }]}
      contentContainerStyle={{ paddingTop, paddingBottom }}
      keyboardShouldPersistTaps="handled">
      <ThemedView style={styles.content}>
        {title || subtitle ? (
          <ThemedView style={styles.header}>
            {title ? <ThemedText type="subtitle">{title}</ThemedText> : null}
            {subtitle ? <ThemedText themeColor="textSecondary">{subtitle}</ThemedText> : null}
          </ThemedView>
        ) : null}
        {children}
      </ThemedView>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scrollView: {
    flex: 1,
  },
  content: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: Spacing.four,
    gap: Spacing.four,
  },
  header: {
    gap: Spacing.one,
  },
});
