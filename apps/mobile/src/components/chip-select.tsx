import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useShadow, useTheme } from '@/hooks/use-theme';

type ChipSelectProps = {
  label?: string;
  options: readonly string[];
  selected: string[];
  onChange: (selected: string[]) => void;
};

/** Multi-select as a row of toggleable chips. Chips that are on turn yellow and lift. */
export function ChipSelect({ label, options, selected, onChange }: ChipSelectProps) {
  const theme = useTheme();
  const shadow = useShadow();

  function toggle(option: string) {
    onChange(
      selected.includes(option) ? selected.filter((o) => o !== option) : [...selected, option],
    );
  }

  return (
    <View style={styles.wrapper}>
      {label ? <ThemedText type="smallBold">{label}</ThemedText> : null}
      <View style={styles.row}>
        {options.map((option) => {
          const on = selected.includes(option);
          return (
            <Pressable
              key={option}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
              onPress={() => toggle(option)}
              style={[
                styles.chip,
                {
                  backgroundColor: on ? theme.highlight : theme.backgroundElement,
                  borderColor: theme.border,
                },
                on && shadow(2),
              ]}>
              <ThemedText
                type={on ? 'smallBold' : 'small'}
                style={{ color: on ? theme.onHighlight : theme.text }}>
                {option}
              </ThemedText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: Spacing.two,
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  chip: {
    paddingVertical: Spacing.one,
    paddingHorizontal: Spacing.three,
    borderRadius: Spacing.five,
    borderWidth: 2,
  },
});
