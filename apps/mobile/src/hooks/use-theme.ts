/**
 * The current palette's colors for light or dark mode. Learn more about light and dark modes:
 * https://docs.expo.dev/guides/color-schemes/
 */

import { DisplayFont, Fonts, hardShadow } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { usePalette } from '@/providers/palette-provider';

/** Light or dark: the phone's setting, unless the palette is always dark (Outrun). */
export function useColorMode(): 'light' | 'dark' {
  const scheme = useColorScheme();
  const { palette } = usePalette();
  return palette.alwaysDark || scheme === 'dark' ? 'dark' : 'light';
}

export function useTheme() {
  const mode = useColorMode();
  return usePalette().palette[mode];
}

/** The current palette's decoration colors (confetti, section underlines). */
export function useDecor() {
  return usePalette().palette.decor;
}

/** True for the plain, everyday-website palette (Basic): no Memphis shadows, font or confetti. */
export function usePlain() {
  return !!usePalette().palette.plain;
}

/**
 * The card and button shadow: a Memphis hard shadow (offset down-right, no blur) in the
 * outline color, or a soft website shadow for plain palettes.
 */
export function useShadow() {
  const plain = usePlain();
  const theme = useTheme();
  return (offset = 4) =>
    plain
      ? ({ boxShadow: `0px ${offset >= 4 ? 2 : 1}px ${offset >= 4 ? 6 : 3}px rgba(0, 0, 0, 0.12)` } as const)
      : hardShadow(theme.border, offset);
}

/** The title font: the chunky display font, or the system font for plain palettes. */
export function useDisplayFont() {
  return usePlain() ? Fonts.sans : DisplayFont;
}
