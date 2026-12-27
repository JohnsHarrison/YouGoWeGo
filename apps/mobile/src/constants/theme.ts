/**
 * MeGoWeGo's look: 80s/90s Memphis design. Cream paper (or deep indigo at night), a hot
 * pink / teal / mustard / violet palette, thick ink outlines, hard offset shadows with no
 * blur, confetti shapes and a chunky display font. See components/memphis-confetti.tsx for
 * the shapes and hardShadow() below for the shadows.
 */

import '@/global.css';

import { Platform } from 'react-native';

/** The brand palette, for decorations (confetti, underlines). UI code uses Colors below. */
export const Memphis = {
  ink: '#1C1838',
  indigo: '#2D2766',
  cream: '#FFF4E0',
  pink: '#F2668B',
  teal: '#2A9D96',
  yellow: '#FFD23F',
  violet: '#8A55D6',
  orange: '#F29E4C',
  lime: '#9BE564',
  blue: '#4E7CF5',
} as const;

export const Colors = {
  light: {
    text: Memphis.ink,
    background: Memphis.cream,
    /** Cards, inputs and secondary buttons: white paper on the cream page. */
    backgroundElement: '#FFFFFF',
    backgroundSelected: '#F1E3C6',
    textSecondary: '#5A5478',
    /** Outlines and hard shadows. */
    border: Memphis.ink,
    /** Primary buttons. */
    primary: Memphis.pink,
    onPrimary: Memphis.ink,
    /** Selected chips and tabs. */
    highlight: Memphis.yellow,
    onHighlight: Memphis.ink,
    /** The hard shadow behind titles. */
    titleShadow: Memphis.pink,
    /** Selected dates in the calendar, links. */
    accent: '#6B3FC4',
    /** The band between a selected start and end date. */
    accentSoft: '#ECE2FF',
    /** Deadlines, e.g. the "Video due" day on a calendar. */
    danger: '#D7263D',
    /** Low trust scores: 2.5–2.9 (darkened so it reads on cream). */
    caution: '#A67C00',
    /** Low trust scores: 2.0–2.4. */
    warning: '#D9640D',
    /** Finished, e.g. a completed collab's progress bar. */
    success: '#1E8E4E',
  },
  dark: {
    text: Memphis.cream,
    background: '#1E1A4D',
    backgroundElement: '#2B2668',
    backgroundSelected: '#3A3480',
    textSecondary: '#C3BCE8',
    border: '#0E0B26',
    primary: '#FF77A0',
    onPrimary: Memphis.ink,
    highlight: Memphis.yellow,
    onHighlight: Memphis.ink,
    titleShadow: Memphis.pink,
    accent: '#B48CFF',
    accentSoft: '#3A2F70',
    danger: '#FF6B7F',
    caution: Memphis.yellow,
    warning: '#FF9F45',
    success: '#5BE39A',
  },
} as const;

/**
 * A Memphis-style hard shadow: offset down-right, no blur. React Native 0.76+ draws
 * boxShadow on iOS, Android and web.
 */
export function hardShadow(color: string, offset = 4) {
  return { boxShadow: `${offset}px ${offset}px 0px ${color}` } as const;
}

/** Chunky display font for titles and section headings (loaded in app/_layout.tsx). */
export const DisplayFont = 'Bungee_400Regular';

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display)',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
});

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;
