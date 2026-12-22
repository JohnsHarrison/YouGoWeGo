import { StyleSheet, Text, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { openUserLink } from '@/lib/links';
import { type Inline, parseRichText } from '@/lib/rich-text';

/** Shows text written with the collab-terms format (see lib/rich-text.ts). */
export function RichText({ text }: { text: string }) {
  const blocks = parseRichText(text.trim());
  return (
    <View style={styles.wrap}>
      {blocks.map((b, i) => {
        switch (b.kind) {
          case 'space':
            return <View key={i} style={styles.space} />;
          case 'heading':
            return (
              <ThemedText
                key={i}
                type={b.level === 1 ? 'subtitle' : 'smallBold'}
                style={b.level === 1 ? styles.h1 : styles.h2}>
                <Spans spans={b.content} />
              </ThemedText>
            );
          case 'bullet':
            return (
              <View key={i} style={styles.listRow}>
                <ThemedText type="small" style={styles.marker}>
                  •
                </ThemedText>
                <ThemedText type="small" style={styles.listText}>
                  <Spans spans={b.content} />
                </ThemedText>
              </View>
            );
          default:
            return (
              <ThemedText key={i} type="small">
                <Spans spans={b.content} />
              </ThemedText>
            );
        }
      })}
    </View>
  );
}

function Spans({ spans }: { spans: Inline[] }) {
  const theme = useTheme();
  return (
    <>
      {spans.map((s, i) => {
        switch (s.kind) {
          case 'text':
            return s.text;
          case 'bold':
            return (
              <Text key={i} style={styles.bold}>
                <Spans spans={s.children} />
              </Text>
            );
          case 'italic':
            return (
              <Text key={i} style={styles.italic}>
                <Spans spans={s.children} />
              </Text>
            );
          case 'underline':
            return (
              <Text key={i} style={styles.underline}>
                <Spans spans={s.children} />
              </Text>
            );
          case 'highlight':
            return (
              <Text key={i} style={styles.highlight}>
                <Spans spans={s.children} />
              </Text>
            );
          case 'link':
            return (
              <Text
                key={i}
                accessibilityRole="link"
                style={[styles.underline, { color: theme.accent }]}
                onPress={() => openUserLink(s.url)}>
                <Spans spans={s.children} />
              </Text>
            );
        }
      })}
    </>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: Spacing.one,
  },
  space: {
    height: Spacing.one,
  },
  h1: {
    fontSize: 20,
    lineHeight: 26,
  },
  h2: {
    fontSize: 16,
  },
  listRow: {
    flexDirection: 'row',
    gap: Spacing.two,
    paddingLeft: Spacing.two,
  },
  marker: {
    minWidth: 16,
  },
  listText: {
    flex: 1,
  },
  // Nested pieces inherit size and color from the line they're in.
  bold: {
    fontWeight: '700',
  },
  italic: {
    fontStyle: 'italic',
  },
  underline: {
    textDecorationLine: 'underline',
  },
  highlight: {
    backgroundColor: '#FFE58A',
    color: '#1B1B1B',
  },
});
