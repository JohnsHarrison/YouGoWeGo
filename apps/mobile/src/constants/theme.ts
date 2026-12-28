/**
 * MeGoWeGo's look: 80s/90s Memphis design. Thick outlines, hard offset shadows with no blur,
 * confetti shapes and a chunky display font, in one of several color palettes the user picks
 * from the dropdown at the top right of each screen (components/palette-picker.tsx). The
 * choice is saved on the device by providers/palette-provider.tsx; screens read colors with
 * useTheme(). See components/memphis-confetti.tsx for the shapes and hardShadow() below for
 * the shadows.
 */

import '@/global.css';

import { Platform } from 'react-native';

/** Every color a screen can ask useTheme() for. */
export type ThemeColors = {
  text: string;
  background: string;
  /** Cards, inputs and secondary buttons. */
  backgroundElement: string;
  backgroundSelected: string;
  textSecondary: string;
  /** Outlines and hard shadows. */
  border: string;
  /** Primary buttons, and the text on them. */
  primary: string;
  onPrimary: string;
  /** Selected chips and tabs, and the text on them. */
  highlight: string;
  onHighlight: string;
  /** The hard shadow behind titles. */
  titleShadow: string;
  /** Selected dates in the calendar, links. */
  accent: string;
  /** The band between a selected start and end date. */
  accentSoft: string;
  /** Deadlines, e.g. the "Video due" day on a calendar. */
  danger: string;
  /** Low trust scores: 2.5–2.9. */
  caution: string;
  /** Low trust scores: 2.0–2.4. */
  warning: string;
  /** Finished, e.g. a completed collab's progress bar. */
  success: string;
};

export type Palette = {
  id: string;
  name: string;
  /** A few words under the name in the dropdown. */
  description: string;
  /**
   * Decoration colors, in confetti order: triangle, squiggle, half ring, dots, bar, ring.
   * Section underlines use the first five.
   */
  decor: readonly [string, string, string, string, string, string];
  /**
   * A plain, everyday-website look: soft shadows instead of hard offset ones, the system
   * font for titles and no confetti (see useShadow and useDisplayFont in hooks/use-theme).
   */
  plain?: boolean;
  /** Ignore the phone's light/dark setting and always use the dark colors. */
  alwaysDark?: boolean;
  light: ThemeColors;
  dark: ThemeColors;
};

/**
 * What an everyday website looks like: white and light gray, soft gray borders, a blue
 * primary button, soft shadows and the system font. The default.
 */
const BASIC: Palette = {
  id: 'basic',
  name: 'Basic',
  description: 'Clean white, gray & blue',
  plain: true,
  decor: ['#2563EB', '#60A5FA', '#93C5FD', '#3B82F6', '#1D4ED8', '#2563EB'],
  light: {
    text: '#111827',
    background: '#F9FAFB',
    backgroundElement: '#FFFFFF',
    backgroundSelected: '#F3F4F6',
    textSecondary: '#6B7280',
    border: '#D1D5DB',
    primary: '#2563EB',
    onPrimary: '#FFFFFF',
    highlight: '#DBEAFE',
    onHighlight: '#1E3A8A',
    titleShadow: 'transparent',
    accent: '#2563EB',
    accentSoft: '#DBEAFE',
    danger: '#DC2626',
    caution: '#A16207',
    warning: '#C2410C',
    success: '#16A34A',
  },
  dark: {
    text: '#F9FAFB',
    background: '#111827',
    backgroundElement: '#1F2937',
    backgroundSelected: '#374151',
    textSecondary: '#9CA3AF',
    border: '#374151',
    primary: '#3B82F6',
    onPrimary: '#FFFFFF',
    highlight: '#1E3A8A',
    onHighlight: '#DBEAFE',
    titleShadow: 'transparent',
    accent: '#60A5FA',
    accentSoft: '#1E3A8A',
    danger: '#F87171',
    caution: '#FACC15',
    warning: '#FB923C',
    success: '#4ADE80',
  },
};

/** The first look: cream paper, hot pink, teal and mustard, like a 90s diner. */
const MEMPHIS_DINER: Palette = {
  id: 'memphis-diner',
  name: 'Memphis Diner',
  description: 'Cream, hot pink, teal & mustard',
  decor: ['#F2668B', '#2A9D96', '#FFD23F', '#8A55D6', '#F29E4C', '#4E7CF5'],
  light: {
    text: '#1C1838',
    background: '#FFF4E0',
    backgroundElement: '#FFFFFF',
    backgroundSelected: '#F1E3C6',
    textSecondary: '#5A5478',
    border: '#1C1838',
    primary: '#F2668B',
    onPrimary: '#1C1838',
    highlight: '#FFD23F',
    onHighlight: '#1C1838',
    titleShadow: '#F2668B',
    accent: '#6B3FC4',
    accentSoft: '#ECE2FF',
    danger: '#D7263D',
    caution: '#A67C00',
    warning: '#D9640D',
    success: '#1E8E4E',
  },
  dark: {
    text: '#FFF4E0',
    background: '#1E1A4D',
    backgroundElement: '#2B2668',
    backgroundSelected: '#3A3480',
    textSecondary: '#C3BCE8',
    border: '#0E0B26',
    primary: '#FF77A0',
    onPrimary: '#1C1838',
    highlight: '#FFD23F',
    onHighlight: '#1C1838',
    titleShadow: '#F2668B',
    accent: '#B48CFF',
    accentSoft: '#3A2F70',
    danger: '#FF6B7F',
    caution: '#FFD23F',
    warning: '#FF9F45',
    success: '#5BE39A',
  },
};

/**
 * Sampled from the rainbow slinky in the design inspiration: soft butter, tan, dusty pink,
 * magenta, slate blue and lavender rings on deep indigo.
 */
const SLINKY: Palette = {
  id: 'slinky',
  name: 'Slinky',
  description: 'Slate blue, butter & dusty pink on lavender',
  decor: ['#DE6B9B', '#7090C2', '#E9DE72', '#AE55C6', '#DA9A5B', '#6A5BB0'],
  light: {
    text: '#221D52',
    // A lavender page, butter-white fields and slate-blue buttons, so it reads apart from
    // Memphis Diner (cream page, white fields, pink buttons).
    background: '#E6E0F7',
    backgroundElement: '#FFFCF0',
    backgroundSelected: '#D6CEF0',
    textSecondary: '#5B5591',
    border: '#221D52',
    primary: '#7090C2',
    onPrimary: '#221D52',
    highlight: '#E9DE72',
    onHighlight: '#221D52',
    titleShadow: '#DE6B9B',
    // A deeper magenta than the ring, so links read as text.
    accent: '#7C3AA0',
    accentSoft: '#EBDDF6',
    danger: '#D7263D',
    caution: '#9A7400',
    warning: '#C8590A',
    success: '#1E8E4E',
  },
  dark: {
    text: '#FFF8E8',
    // The slinky's own indigo.
    background: '#302A6F',
    backgroundElement: '#3C3585',
    backgroundSelected: '#4B4499',
    textSecondary: '#CBC5EE',
    border: '#18143F',
    primary: '#8FA9D8',
    onPrimary: '#221D52',
    highlight: '#E9DE72',
    onHighlight: '#221D52',
    titleShadow: '#DE6B9B',
    accent: '#CF96E8',
    accentSoft: '#4A3F8F',
    danger: '#FF6B7F',
    caution: '#E9DE72',
    warning: '#F0A868',
    success: '#5BE39A',
  },
};

/**
 * The Outrun colour palette from the design inspiration: neon pink, magenta, cyan and
 * sunset orange over midnight purple, with glowing cyan outlines. Always dark, like the
 * image, whatever the phone's light/dark setting.
 */
const OUTRUN_NIGHT: ThemeColors = {
  text: '#FFF1FB',
  background: '#241734',
  backgroundElement: '#2E2157',
  backgroundSelected: '#3E2C6E',
  textSecondary: '#D7B8F0',
  border: '#2DE2E6',
  primary: '#FF3864',
  onPrimary: '#0D0221',
  highlight: '#F9C80E',
  onHighlight: '#0D0221',
  titleShadow: '#F706CF',
  accent: '#2DE2E6',
  accentSoft: '#3B2266',
  danger: '#FF6B7F',
  caution: '#F9C80E',
  warning: '#FF6C11',
  success: '#5BE39A',
};

const OUTRUN: Palette = {
  id: 'outrun',
  name: 'Outrun',
  description: 'Neon pink & cyan at midnight',
  decor: ['#FF3864', '#2DE2E6', '#F9C80E', '#F706CF', '#FF6C11', '#791E94'],
  alwaysDark: true,
  light: OUTRUN_NIGHT,
  dark: OUTRUN_NIGHT,
};

// The five palettes from the "Retro Color Palettes" sheet in the design inspiration, with
// its names. The sheet was too small to read its hex codes, so the colors are matched by eye.

const SEVENTIES_SUNSET_RETRO: Palette = {
  id: '70s-sunset-retro',
  name: '70s Sunset Retro',
  description: 'Red, orange, mustard & olive',
  decor: ['#C8442B', '#6F8F4E', '#F3B63F', '#5A3426', '#E8792F', '#C8442B'],
  light: {
    text: '#3B2219',
    background: '#FBEBD3',
    backgroundElement: '#FFF8EC',
    backgroundSelected: '#F3D9B5',
    textSecondary: '#7A4E3A',
    border: '#3B2219',
    primary: '#E8792F',
    onPrimary: '#3B2219',
    highlight: '#F3B63F',
    onHighlight: '#3B2219',
    titleShadow: '#C8442B',
    accent: '#A8361F',
    accentSoft: '#F6D6C4',
    danger: '#B42318',
    caution: '#8A6100',
    warning: '#B8520A',
    success: '#2E7D32',
  },
  dark: {
    text: '#FBEBD3',
    background: '#3B2219',
    backgroundElement: '#4E2E22',
    backgroundSelected: '#62392A',
    textSecondary: '#E2C2A4',
    border: '#1E100B',
    primary: '#F08A45',
    onPrimary: '#2A160F',
    highlight: '#F3B63F',
    onHighlight: '#2A160F',
    titleShadow: '#C8442B',
    accent: '#F3B63F',
    accentSoft: '#5A3426',
    danger: '#FF7A6B',
    caution: '#F3B63F',
    warning: '#F08A45',
    success: '#8FCB7A',
  },
};

const VINTAGE_CAFE: Palette = {
  id: 'vintage-cafe',
  name: 'Vintage Café',
  description: 'Espresso, caramel, latte & sage',
  decor: ['#7B5136', '#6E7B5B', '#D8BC8C', '#3E2A20', '#B07D52', '#6E7B5B'],
  light: {
    text: '#2E1F17',
    background: '#F3E7D3',
    backgroundElement: '#FFFAF0',
    backgroundSelected: '#E6D3B5',
    textSecondary: '#6B5040',
    border: '#2E1F17',
    primary: '#B07D52',
    onPrimary: '#2E1F17',
    highlight: '#D8BC8C',
    onHighlight: '#2E1F17',
    titleShadow: '#B07D52',
    accent: '#7B4A2A',
    accentSoft: '#EAD8C0',
    danger: '#B42318',
    caution: '#8A6100',
    warning: '#A8520A',
    success: '#3F6B3A',
  },
  dark: {
    text: '#F3E7D3',
    background: '#2E1F17',
    backgroundElement: '#3E2A20',
    backgroundSelected: '#523829',
    textSecondary: '#D3BFA6',
    border: '#160E0A',
    primary: '#C99468',
    onPrimary: '#2E1F17',
    highlight: '#D8BC8C',
    onHighlight: '#2E1F17',
    titleShadow: '#7B5136',
    accent: '#D8BC8C',
    accentSoft: '#4A3326',
    danger: '#FF7A6B',
    caution: '#E0B85A',
    warning: '#E0965A',
    success: '#9CC48A',
  },
};

const RETRO_OCEAN: Palette = {
  id: 'retro-ocean',
  name: 'Retro Ocean',
  description: 'Deep teal, seafoam, sand & coral',
  decor: ['#E07A52', '#3A8FA3', '#F2D38A', '#1F5F74', '#8FC9C4', '#E07A52'],
  light: {
    text: '#12323D',
    background: '#EAF4F1',
    backgroundElement: '#FFF9EC',
    backgroundSelected: '#CFE6E2',
    textSecondary: '#3D5F68',
    border: '#12323D',
    primary: '#4FA3B5',
    onPrimary: '#0B2229',
    highlight: '#F2D38A',
    onHighlight: '#12323D',
    titleShadow: '#E07A52',
    accent: '#1F5F74',
    accentSoft: '#D4ECEA',
    danger: '#B42318',
    caution: '#8A6100',
    warning: '#B8520A',
    success: '#1E7A4E',
  },
  dark: {
    text: '#EAF4F1',
    background: '#123A47',
    backgroundElement: '#1A4A59',
    backgroundSelected: '#245C6D',
    textSecondary: '#A9CFCF',
    border: '#071C23',
    primary: '#5FB6C8',
    onPrimary: '#0B2229',
    highlight: '#F2D38A',
    onHighlight: '#12323D',
    titleShadow: '#E07A52',
    accent: '#8FC9C4',
    accentSoft: '#1F5468',
    danger: '#FF7A6B',
    caution: '#F2D38A',
    warning: '#F0A070',
    success: '#7FD8A8',
  },
};

const PSYCHEDELIC_POP: Palette = {
  id: 'psychedelic-pop',
  name: 'Psychedelic Pop',
  description: 'Hot pink, orange, lemon & purple',
  decor: ['#E8407A', '#3FA77A', '#F7D046', '#7B3FA0', '#F2913D', '#E8407A'],
  light: {
    text: '#2A1035',
    background: '#FFEAF3',
    backgroundElement: '#FFFFFF',
    backgroundSelected: '#FBD0E3',
    textSecondary: '#6A3A78',
    border: '#2A1035',
    primary: '#F0538A',
    onPrimary: '#2A1035',
    highlight: '#F7D046',
    onHighlight: '#2A1035',
    titleShadow: '#F2913D',
    accent: '#7B3FA0',
    accentSoft: '#EEDDF6',
    danger: '#B42318',
    caution: '#8A6100',
    warning: '#B8520A',
    success: '#1E7A4E',
  },
  dark: {
    text: '#FFEAF3',
    background: '#3A1450',
    backgroundElement: '#4B1D66',
    backgroundSelected: '#5E277E',
    textSecondary: '#E5C2EE',
    border: '#1C0828',
    primary: '#F0538A',
    onPrimary: '#2A1035',
    highlight: '#F7D046',
    onHighlight: '#2A1035',
    titleShadow: '#F2913D',
    accent: '#F7D046',
    accentSoft: '#552070',
    danger: '#FF7A8B',
    caution: '#F7D046',
    warning: '#F2913D',
    success: '#6FE0A0',
  },
};

const CLASSIC_MID_CENTURY: Palette = {
  id: 'classic-mid-century',
  name: 'Classic Mid-Century',
  description: 'Burnt orange, mustard, avocado & teal',
  decor: ['#C65A2E', '#2F5D62', '#E0A23B', '#6B4A35', '#6E8B5A', '#C65A2E'],
  light: {
    text: '#2B2420',
    background: '#F4ECDD',
    backgroundElement: '#FFFDF7',
    backgroundSelected: '#E6DAC3',
    textSecondary: '#5E5248',
    border: '#2B2420',
    primary: '#E0A23B',
    onPrimary: '#2B2420',
    highlight: '#A9C08A',
    onHighlight: '#2B2420',
    titleShadow: '#C65A2E',
    accent: '#2F5D62',
    accentSoft: '#D9E6E0',
    danger: '#B42318',
    caution: '#8A6100',
    warning: '#B0501E',
    success: '#3F6B3A',
  },
  dark: {
    text: '#F4ECDD',
    background: '#2B2420',
    backgroundElement: '#3A312B',
    backgroundSelected: '#4B4038',
    textSecondary: '#D3C6B3',
    border: '#14100D',
    primary: '#E8B04F',
    onPrimary: '#2B2420',
    highlight: '#A9C08A',
    onHighlight: '#2B2420',
    titleShadow: '#C65A2E',
    accent: '#7FB3B5',
    accentSoft: '#2F4A4C',
    danger: '#FF7A6B',
    caution: '#E8B04F',
    warning: '#E08A5A',
    success: '#A9C08A',
  },
};

/**
 * The colors of a 90s Saturday-morning cartoon poster from the design inspiration: sky blue,
 * bun orange, red, yellow and green, with thick black cartoon outlines.
 */
const SATURDAY_CARTOON: Palette = {
  id: 'saturday-cartoon',
  name: 'Saturday Cartoon',
  description: 'Sky blue, bun orange, red & yellow',
  decor: ['#E8262A', '#1A7BE0', '#FFEB00', '#8DC63F', '#F7941D', '#7B4FA0'],
  light: {
    text: '#0B1F3A',
    background: '#D6F0FD',
    backgroundElement: '#FFFFFF',
    backgroundSelected: '#B5E2FA',
    textSecondary: '#2D4A6B',
    border: '#111111',
    primary: '#F7941D',
    onPrimary: '#111111',
    highlight: '#FFEB00',
    onHighlight: '#111111',
    titleShadow: '#E8262A',
    accent: '#0A5FC2',
    accentSoft: '#D2E6FB',
    danger: '#C8102E',
    caution: '#8A6100',
    warning: '#B8520A',
    success: '#3E7D1E',
  },
  dark: {
    text: '#FFFFFF',
    background: '#0A3F7A',
    backgroundElement: '#0F4E94',
    backgroundSelected: '#1A5FAD',
    textSecondary: '#BFE0FA',
    border: '#06213F',
    primary: '#F7941D',
    onPrimary: '#111111',
    highlight: '#FFEB00',
    onHighlight: '#111111',
    titleShadow: '#E8262A',
    accent: '#8DD3FA',
    accentSoft: '#1A4F8A',
    danger: '#FF6B6B',
    caution: '#FFEB00',
    warning: '#F7941D',
    success: '#A6DC5A',
  },
};

/**
 * The "1990s Color Palettes" sitcom-apartment sheet from the design inspiration: apartment
 * purple, curtain gold, teal cabinet, brick red, tile cream, warm wood and accent navy.
 * The sheet's hex codes are small, so these are close estimates.
 */
const NINETIES_APARTMENT: Palette = {
  id: '90s-apartment',
  name: '90s Apartment',
  description: 'Purple door, gold curtains & teal cabinets',
  decor: ['#7B6EC7', '#4FA7B3', '#E8C12B', '#A5564A', '#8B6A4E', '#7B6EC7'],
  light: {
    text: '#2E3A5C',
    background: '#F5E7D0',
    backgroundElement: '#FFF9EE',
    backgroundSelected: '#EAD6B6',
    textSecondary: '#5A5A73',
    border: '#2E3A5C',
    primary: '#4FA7B3',
    onPrimary: '#1C2540',
    highlight: '#E8C12B',
    onHighlight: '#2E3A5C',
    titleShadow: '#7B6EC7',
    accent: '#A5564A',
    accentSoft: '#E4E0F5',
    danger: '#B42318',
    caution: '#8A6100',
    warning: '#B0501E',
    success: '#3F6B3A',
  },
  dark: {
    text: '#F5E7D0',
    background: '#2E3A5C',
    backgroundElement: '#3A4870',
    backgroundSelected: '#4A5885',
    textSecondary: '#CFC6DE',
    border: '#161D33',
    primary: '#5FBAC6',
    onPrimary: '#1C2540',
    highlight: '#E8C12B',
    onHighlight: '#2E3A5C',
    titleShadow: '#7B6EC7',
    accent: '#B3AAE8',
    accentSoft: '#43407A',
    danger: '#FF7A6B',
    caution: '#E8C12B',
    warning: '#E09A5A',
    success: '#8FCB7A',
  },
};

/**
 * The record-sleeve sheet from the design inspiration, using its hex codes: Ryza Dust
 * #F3620F, Mikado Yellow #FFC20A, Flat Green #67944B, Fanfare #078D8C, Lyons Blue #084973
 * and Piercing Red #DA0E1E, on vinyl black and sleeve paper.
 */
const VINYL_SHOP: Palette = {
  id: 'vinyl-shop',
  name: 'Vinyl Shop',
  description: 'Ryza orange, Mikado yellow & Fanfare teal',
  decor: ['#DA0E1E', '#078D8C', '#FFC20A', '#084973', '#F3620F', '#67944B'],
  light: {
    text: '#141414',
    background: '#FBF3E4',
    backgroundElement: '#FFFFFF',
    backgroundSelected: '#F2E2C4',
    textSecondary: '#4A4A4A',
    border: '#141414',
    primary: '#F3620F',
    onPrimary: '#141414',
    highlight: '#FFC20A',
    onHighlight: '#141414',
    titleShadow: '#078D8C',
    accent: '#084973',
    accentSoft: '#D6E6F0',
    danger: '#C8102E',
    caution: '#8A6100',
    warning: '#B8520A',
    success: '#3F6B2A',
  },
  dark: {
    text: '#FBF3E4',
    background: '#1B1B1F',
    backgroundElement: '#26262C',
    backgroundSelected: '#33333B',
    textSecondary: '#C9C2B4',
    border: '#000000',
    primary: '#F3620F',
    onPrimary: '#141414',
    highlight: '#FFC20A',
    onHighlight: '#141414',
    titleShadow: '#DA0E1E',
    accent: '#3FC1BF',
    accentSoft: '#123A44',
    danger: '#FF6B6B',
    caution: '#FFC20A',
    warning: '#F3620F',
    success: '#8DC26A',
  },
};

/**
 * The neon truck poster from the design inspiration: hot pink neon and cyan wireframe
 * mountains over a teal-navy night, with a peach sunset. Always dark, with pink outlines.
 */
const NEON_SKYLINE_NIGHT: ThemeColors = {
  text: '#FFEFF7',
  background: '#0F2A3A',
  backgroundElement: '#15394D',
  backgroundSelected: '#1E4A62',
  textSecondary: '#B9D9E6',
  border: '#FF2E88',
  primary: '#29C5F6',
  onPrimary: '#0A1A26',
  highlight: '#FFB38A',
  onHighlight: '#0A1A26',
  titleShadow: '#FF2E88',
  accent: '#FF7AB8',
  accentSoft: '#2A2A55',
  danger: '#FF6B7F',
  caution: '#FFD36B',
  warning: '#FFB38A',
  success: '#5BE39A',
};

const NEON_SKYLINE: Palette = {
  id: 'neon-skyline',
  name: 'Neon Skyline',
  description: 'Hot pink neon & cyan wireframe at night',
  decor: ['#FF2E88', '#29C5F6', '#FFB38A', '#8A4FD8', '#FF7AB8', '#29C5F6'],
  alwaysDark: true,
  light: NEON_SKYLINE_NIGHT,
  dark: NEON_SKYLINE_NIGHT,
};

/**
 * The wireframe canyon from the design inspiration: magenta and orange grid lines on black,
 * a purple starry sky, a red sun and a green and cyan neon road. Always dark, with orange
 * outlines.
 */
const WIREFRAME_CANYON_NIGHT: ThemeColors = {
  text: '#FFF4E6',
  background: '#160C24',
  backgroundElement: '#241339',
  backgroundSelected: '#33194F',
  textSecondary: '#D9C2EC',
  border: '#FFA62B',
  primary: '#FF2BD6',
  onPrimary: '#160C24',
  highlight: '#39E639',
  onHighlight: '#0A1A0A',
  titleShadow: '#FF2BD6',
  accent: '#22D3EE',
  accentSoft: '#2C1B4A',
  danger: '#FF6B7F',
  caution: '#FFD36B',
  warning: '#FFA62B',
  success: '#39E639',
};

const WIREFRAME_CANYON: Palette = {
  id: 'wireframe-canyon',
  name: 'Wireframe Canyon',
  description: 'Magenta & orange grid, neon green road',
  decor: ['#FF2BD6', '#39E639', '#FFA62B', '#22D3EE', '#E2442B', '#6B4FD8'],
  alwaysDark: true,
  light: WIREFRAME_CANYON_NIGHT,
  dark: WIREFRAME_CANYON_NIGHT,
};

/**
 * The five-swatch card from the design inspiration, using its hex codes: plum #A6206A,
 * red #EC1C4B, orange #F16A43, yellow #F7D969 and teal #2F9395.
 */
const SUNSET_GRADIENT: Palette = {
  id: 'sunset-gradient',
  name: 'Sunset Gradient',
  description: 'Plum, red, orange, yellow & teal',
  decor: ['#EC1C4B', '#2F9395', '#F7D969', '#A6206A', '#F16A43', '#2F9395'],
  light: {
    text: '#2B0F22',
    background: '#E9F4F4',
    backgroundElement: '#FFFFFF',
    backgroundSelected: '#CBE6E6',
    textSecondary: '#5E3550',
    border: '#2B0F22',
    primary: '#F16A43',
    onPrimary: '#2B0F22',
    highlight: '#F7D969',
    onHighlight: '#2B0F22',
    titleShadow: '#EC1C4B',
    accent: '#A6206A',
    accentSoft: '#F5DCE8',
    danger: '#B42318',
    caution: '#8A6100',
    warning: '#B8520A',
    success: '#1E7A4E',
  },
  dark: {
    text: '#FFF3E8',
    background: '#3D0D29',
    backgroundElement: '#521238',
    backgroundSelected: '#6A1A49',
    textSecondary: '#E8C2D3',
    border: '#1E0514',
    primary: '#F16A43',
    onPrimary: '#2B0F22',
    highlight: '#F7D969',
    onHighlight: '#2B0F22',
    titleShadow: '#EC1C4B',
    accent: '#5CC3C5',
    accentSoft: '#5A1A40',
    danger: '#FF7A8B',
    caution: '#F7D969',
    warning: '#F16A43',
    success: '#6FD8A8',
  },
};

/**
 * The striped VHS-cover sunset from the design inspiration: sky-blue and navy stripes, a
 * yellow-to-pink sun and a pink-to-peach road over the sea.
 */
const VHS_SUNSET: Palette = {
  id: 'vhs-sunset',
  name: 'VHS Sunset',
  description: 'Striped blue sky, yellow-pink sun & peach',
  decor: ['#FF2D9B', '#1E88C9', '#FFE14D', '#1B2A4A', '#F4A07A', '#FF8A5B'],
  light: {
    text: '#13213A',
    background: '#DCEBF6',
    backgroundElement: '#FFFFFF',
    backgroundSelected: '#BFDBEE',
    textSecondary: '#34507A',
    border: '#13213A',
    primary: '#FF5AA8',
    onPrimary: '#13213A',
    highlight: '#FFE14D',
    onHighlight: '#13213A',
    titleShadow: '#1E88C9',
    accent: '#1B5E95',
    accentSoft: '#D6E6F3',
    danger: '#B42318',
    caution: '#8A6100',
    warning: '#B8520A',
    success: '#1E7A4E',
  },
  dark: {
    text: '#FFF6EC',
    background: '#1B3A5E',
    backgroundElement: '#22497A',
    backgroundSelected: '#2C5A92',
    textSecondary: '#BFD6EC',
    border: '#0D1B2E',
    primary: '#FF5AA8',
    onPrimary: '#13213A',
    highlight: '#FFE14D',
    onHighlight: '#13213A',
    titleShadow: '#FF2D9B',
    accent: '#7CC4F0',
    accentSoft: '#244E7E',
    danger: '#FF7A8B',
    caution: '#FFE14D',
    warning: '#F4A07A',
    success: '#6FD8A8',
  },
};

/**
 * A faded comic-book scan of the same cartoon poster as Saturday Cartoon: flatter lime,
 * red, yellow, purple and denim on periwinkle, with newsprint cards and black outlines.
 */
const COMIC_BOOK: Palette = {
  id: 'comic-book',
  name: 'Comic Book',
  description: 'Faded lime, red & denim on periwinkle',
  decor: ['#D7372F', '#4F7FC0', '#F5DC3A', '#7E5BA6', '#8DC63F', '#D7372F'],
  light: {
    text: '#1A1A1A',
    background: '#DCE6F7',
    backgroundElement: '#FFFEF5',
    backgroundSelected: '#C4D4F0',
    textSecondary: '#3E4A63',
    border: '#1A1A1A',
    primary: '#8DC63F',
    onPrimary: '#1A1A1A',
    highlight: '#F5DC3A',
    onHighlight: '#1A1A1A',
    titleShadow: '#D7372F',
    accent: '#2F5FA8',
    accentSoft: '#D6E2F5',
    danger: '#B42318',
    caution: '#8A6100',
    warning: '#B8520A',
    success: '#3E7D1E',
  },
  dark: {
    text: '#FFFEF5',
    background: '#2B3F66',
    backgroundElement: '#34507E',
    backgroundSelected: '#405F92',
    textSecondary: '#C9D6EE',
    border: '#121B2E',
    primary: '#9FD455',
    onPrimary: '#1A1A1A',
    highlight: '#F5DC3A',
    onHighlight: '#1A1A1A',
    titleShadow: '#D7372F',
    accent: '#A9C2EA',
    accentSoft: '#3A5585',
    danger: '#FF7A6B',
    caution: '#F5DC3A',
    warning: '#F0A868',
    success: '#A6DC5A',
  },
};

/** The palettes in the dropdown, in order. */
export const PALETTES: readonly Palette[] = [
  BASIC,
  SLINKY,
  MEMPHIS_DINER,
  OUTRUN,
  SEVENTIES_SUNSET_RETRO,
  VINTAGE_CAFE,
  RETRO_OCEAN,
  PSYCHEDELIC_POP,
  CLASSIC_MID_CENTURY,
  SATURDAY_CARTOON,
  NINETIES_APARTMENT,
  VINYL_SHOP,
  NEON_SKYLINE,
  WIREFRAME_CANYON,
  SUNSET_GRADIENT,
  VHS_SUNSET,
  COMIC_BOOK,
];

/** Used until the saved choice loads, and when nothing has been picked. */
export const DEFAULT_PALETTE = BASIC;

/** The default palette's colors, for code outside React (e.g. types). Screens use useTheme(). */
export const Colors = { light: DEFAULT_PALETTE.light, dark: DEFAULT_PALETTE.dark };

/**
 * A Memphis-style hard shadow: offset down-right, no blur. React Native 0.76+ draws
 * boxShadow on iOS, Android and web.
 */
export function hardShadow(color: string, offset = 4) {
  return { boxShadow: `${offset}px ${offset}px 0px ${color}` } as const;
}

/** Chunky display font for titles and section headings (loaded in app/_layout.tsx). */
export const DisplayFont = 'Bungee_400Regular';

export type ThemeColor = keyof ThemeColors;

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
