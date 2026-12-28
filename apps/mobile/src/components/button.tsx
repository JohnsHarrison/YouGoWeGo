import { Pressable, StyleSheet, type PressableProps } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useShadow, useTheme } from '@/hooks/use-theme';

type ButtonProps = Omit<PressableProps, 'style' | 'children'> & {
  label: string;
  variant?: 'primary' | 'secondary';
};

/** A chunky Memphis button: ink outline and a hard shadow it "presses into" when tapped. */
export function Button({ label, variant = 'primary', disabled, ...rest }: ButtonProps) {
  const theme = useTheme();
  const shadow = useShadow();
  const isPrimary = variant === 'primary';

  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: isPrimary ? theme.primary : theme.backgroundElement,
          borderColor: theme.border,
        },
        pressed && !disabled ? styles.pressed : shadow(disabled ? 2 : 4),
        disabled && styles.disabled,
      ]}
      {...rest}>
      <ThemedText
        type="smallBold"
        style={[styles.label, { color: isPrimary ? theme.onPrimary : theme.text }]}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    paddingVertical: Spacing.three - Spacing.half,
    paddingHorizontal: Spacing.four,
    borderRadius: Spacing.three,
    borderWidth: 2,
    alignItems: 'center',
  },
  label: {
    fontSize: 15,
    letterSpacing: 0.3,
  },
  // Slide into where the shadow was, so the button looks pushed down.
  pressed: {
    transform: [{ translateX: 3 }, { translateY: 3 }],
  },
  disabled: {
    opacity: 0.5,
  },
});
