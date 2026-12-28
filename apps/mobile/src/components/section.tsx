import { type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { DisplayFont, Spacing } from '@/constants/theme';
import { useDecor, useDisplayFont } from '@/hooks/use-theme';


/** A titled group of content on a screen. */
export function Section({ title, children }: { title: string; children?: ReactNode }) {
  // Underline colors come from the palette, picked from the title so each section keeps its color.
  const decor = useDecor();
  const displayFont = useDisplayFont();
  const underline = decor[[...title].reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % 5];
  return (
    <View style={styles.section}>
      <View style={styles.heading}>
        <ThemedText
          style={[
            styles.title,
            { fontFamily: displayFont, fontWeight: displayFont === DisplayFont ? 'normal' : 700 },
          ]}
          accessibilityRole="header">
          {title.toUpperCase()}
        </ThemedText>
        <View style={[styles.underline, { backgroundColor: underline }]} />
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: Spacing.two,
  },
  heading: {
    alignSelf: 'flex-start',
    gap: Spacing.half,
  },
  title: {
    fontFamily: DisplayFont,
    fontWeight: 'normal',
    fontSize: 15,
    lineHeight: 20,
    letterSpacing: 0.5,
  },
  underline: {
    height: 5,
    width: '60%',
    minWidth: 32,
    borderRadius: 3,
  },
});
