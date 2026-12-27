import { type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { DisplayFont, Memphis, Spacing } from '@/constants/theme';

/** Underline colors, picked from the title so each section keeps its color. */
const UNDERLINES = [Memphis.pink, Memphis.teal, Memphis.yellow, Memphis.violet, Memphis.orange];

/** A titled group of content on a screen. */
export function Section({ title, children }: { title: string; children?: ReactNode }) {
  const underline = UNDERLINES[[...title].reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % UNDERLINES.length];
  return (
    <View style={styles.section}>
      <View style={styles.heading}>
        <ThemedText style={styles.title} accessibilityRole="header">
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
