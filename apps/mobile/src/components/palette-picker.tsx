import { useState } from 'react';
import {
  Pressable,
  ScrollView,
  type StyleProp,
  StyleSheet,
  useWindowDimensions,
  View,
  type ViewStyle,
} from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { type Palette, PALETTES, Spacing } from '@/constants/theme';
import { useShadow, useTheme } from '@/hooks/use-theme';
import { usePalette } from '@/providers/palette-provider';

/** Wide enough to show the palette's name on the button, not just its colors. */
const SHOW_NAME_WIDTH = 500;

/**
 * The dropdown at the top right of each screen for switching the app's color palette.
 * The choice is saved on this device (providers/palette-provider.tsx).
 */
export function PalettePicker({ style }: { style?: StyleProp<ViewStyle> }) {
  const theme = useTheme();
  const shadow = useShadow();
  const { palette, setPalette } = usePalette();
  const { width } = useWindowDimensions();
  const [open, setOpen] = useState(false);

  return (
    <View style={[styles.wrap, style]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Color palette: ${palette.name}`}
        accessibilityHint="Opens the list of color palettes"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen((o) => !o)}
        style={({ pressed }) => [
          styles.button,
          { backgroundColor: theme.backgroundElement, borderColor: theme.border },
          pressed ? styles.pressed : shadow(2),
        ]}>
        <Swatches palette={palette} />
        {width >= SHOW_NAME_WIDTH ? <ThemedText type="smallBold">{palette.name}</ThemedText> : null}
        <ThemedText type="smallBold">{open ? '▴' : '▾'}</ThemedText>
      </Pressable>

      {open ? (
        <View
          accessibilityRole="radiogroup"
          accessibilityLabel="Color palettes"
          style={[
            styles.menu,
            { backgroundColor: theme.backgroundElement, borderColor: theme.border },
            shadow(),
          ]}>
          <ThemedText type="small" themeColor="textSecondary" style={styles.menuTitle}>
            COLOR PALETTE
          </ThemedText>
          {/* Scrolls inside the menu once the list is taller than it. */}
          <ScrollView style={styles.list} contentContainerStyle={styles.listContent} nestedScrollEnabled>
            {PALETTES.map((p) => {
              const on = p.id === palette.id;
              return (
                <Pressable
                  key={p.id}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  accessibilityLabel={`${p.name}: ${p.description}`}
                  onPress={() => {
                    setPalette(p.id);
                    setOpen(false);
                  }}
                  style={({ pressed }) => [
                    styles.option,
                    on && { backgroundColor: theme.highlight },
                    pressed && !on && { backgroundColor: theme.backgroundSelected },
                  ]}>
                  <Swatches palette={p} large />
                  <View style={styles.optionText}>
                    <ThemedText
                      type="smallBold"
                      style={on ? { color: theme.onHighlight } : undefined}>
                      {p.name}
                    </ThemedText>
                    <ThemedText
                      type="small"
                      themeColor={on ? undefined : 'textSecondary'}
                      style={on ? { color: theme.onHighlight } : undefined}>
                      {p.description}
                    </ThemedText>
                  </View>
                  {on ? (
                    <ThemedText type="smallBold" style={{ color: theme.onHighlight }}>
                      ✓
                    </ThemedText>
                  ) : null}
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      ) : null}
    </View>
  );
}

/** A palette's look at a glance: its night background with its decoration colors on top. */
function Swatches({ palette, large }: { palette: Palette; large?: boolean }) {
  const size = large ? 12 : 9;
  return (
    <View
      style={[
        styles.swatches,
        { backgroundColor: palette.dark.background, borderColor: palette.light.border },
      ]}>
      {palette.decor.slice(0, large ? 5 : 3).map((color, i) => (
        <View
          key={i}
          style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color }}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    zIndex: 20,
    alignSelf: 'flex-start',
  },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.one,
    paddingHorizontal: Spacing.two,
    borderRadius: Spacing.five,
    borderWidth: 2,
  },
  pressed: {
    transform: [{ translateX: 2 }, { translateY: 2 }],
  },
  menu: {
    position: 'absolute',
    top: '100%',
    right: 0,
    marginTop: Spacing.two,
    width: 270,
    padding: Spacing.two,
    gap: Spacing.one,
    borderRadius: Spacing.three,
    borderWidth: 2,
  },
  listContent: {
    gap: Spacing.one,
  },
  list: {
    maxHeight: 360,
  },
  menuTitle: {
    fontWeight: 700,
    letterSpacing: 0.5,
    paddingHorizontal: Spacing.two,
    paddingTop: Spacing.one,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    padding: Spacing.two,
    borderRadius: Spacing.two,
  },
  optionText: {
    flex: 1,
  },
  swatches: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingVertical: 4,
    paddingHorizontal: 5,
    borderRadius: Spacing.three,
    borderWidth: 1.5,
  },
});
