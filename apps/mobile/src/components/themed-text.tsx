import { Platform, StyleSheet, Text, type TextProps } from 'react-native';

import { DisplayFont, Fonts, ThemeColor } from '@/constants/theme';
import { useDisplayFont, useTheme } from '@/hooks/use-theme';

export type ThemedTextProps = TextProps & {
  type?: 'default' | 'title' | 'small' | 'smallBold' | 'subtitle' | 'link' | 'linkPrimary' | 'code';
  themeColor?: ThemeColor;
};

export function ThemedText({ style, type = 'default', themeColor, ...rest }: ThemedTextProps) {
  const theme = useTheme();
  const display = type === 'title' || type === 'subtitle';
  const displayFont = useDisplayFont();

  return (
    <Text
      style={[
        { color: theme[themeColor ?? 'text'] },
        type === 'default' && styles.default,
        type === 'title' && styles.title,
        type === 'small' && styles.small,
        type === 'smallBold' && styles.smallBold,
        type === 'subtitle' && styles.subtitle,
        type === 'link' && styles.link,
        type === 'linkPrimary' && [styles.linkPrimary, { color: theme.accent }],
        type === 'code' && styles.code,
        // Memphis titles: a hard, unblurred shadow offset down-right.
        // The font comes from the palette: plain palettes (Basic) use the system font, bold.
        display && {
          textShadowColor: theme.titleShadow,
          fontFamily: displayFont,
          fontWeight: displayFont === DisplayFont ? 'normal' : 700,
        },
        style,
      ]}
      {...rest}
    />
  );
}

const displayShadow = {
  fontFamily: DisplayFont,
  // The display font has one weight; asking for bold makes Android fall back to the system font.
  fontWeight: 'normal',
  textShadowOffset: { width: 2, height: 2 },
  textShadowRadius: 0.01,
} as const;

const styles = StyleSheet.create({
  small: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: 500,
  },
  smallBold: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: 700,
  },
  default: {
    fontSize: 16,
    lineHeight: 24,
    fontWeight: 500,
  },
  title: {
    ...displayShadow,
    fontSize: 40,
    lineHeight: 48,
    textShadowOffset: { width: 3, height: 3 },
  },
  subtitle: {
    ...displayShadow,
    fontSize: 28,
    lineHeight: 38,
  },
  link: {
    lineHeight: 30,
    fontSize: 14,
  },
  linkPrimary: {
    lineHeight: 30,
    fontSize: 14,
    fontWeight: 700,
    textDecorationLine: 'underline',
  },
  code: {
    fontFamily: Fonts.mono,
    fontWeight: Platform.select({ android: 700 }) ?? 500,
    fontSize: 12,
  },
});
