// Where the tab bar sits, and which tabs each account type gets. One list, drawn as native
// tabs in the app, a bar across the top on wide web screens, and a bar along the bottom on
// phone-sized web screens.

import { Platform, useWindowDimensions } from 'react-native';

import type { UserRole } from '@/lib/types';

/** Web screens at least this wide get the top bar; narrower ones get the bottom bar. */
export const WIDE_WEB = 760;

/** Height of the web bottom bar, without the home-indicator inset. */
export const WEB_BOTTOM_BAR_HEIGHT = 64;

export type TabBarPlacement = 'native' | 'top' | 'bottom';

export function useTabBarPlacement(): TabBarPlacement {
  const { width } = useWindowDimensions();
  if (Platform.OS !== 'web') return 'native';
  return width >= WIDE_WEB ? 'top' : 'bottom';
}

export type TabName = 'index' | 'dashboard' | 'menus' | 'offers' | 'food-log' | 'more';

export type TabInfo = {
  name: TabName;
  href: string;
  label: string;
  /** Shorter label for the phone bottom bar. */
  shortLabel: string;
  /** Shown on the web bottom bar. */
  emoji: string;
  sf: string;
  md: string;
};

const EXPLORE: TabInfo = { name: 'index', href: '/', label: 'Explore', shortLabel: 'Explore', emoji: '🔍', sf: 'magnifyingglass', md: 'search' };
const MORE: TabInfo = { name: 'more', href: '/more', label: 'More', shortLabel: 'More', emoji: '☰', sf: 'line.3.horizontal', md: 'menu' };

function dashboard(role: UserRole | null | undefined): TabInfo {
  const label = role === 'admin' ? 'Admin' : 'Dashboard';
  return { name: 'dashboard', href: '/dashboard', label, shortLabel: label, emoji: '🏠', sf: 'house', md: 'home' };
}

/**
 * Each account type's tabs, at most 5 (Android's limit). Pages that don't fit live under
 * More: see morePages.
 */
export function tabsFor(role: UserRole | null | undefined): TabInfo[] {
  if (role === 'diner') {
    return [
      EXPLORE,
      { name: 'food-log', href: '/food-log', label: 'Food log', shortLabel: 'Food log', emoji: '📖', sf: 'book', md: 'menu_book' },
      MORE,
    ];
  }
  if (role === 'restaurant') {
    return [
      EXPLORE,
      dashboard(role),
      { name: 'menus', href: '/menus', label: 'Menu', shortLabel: 'Menu', emoji: '🍽️', sf: 'fork.knife', md: 'restaurant_menu' },
      { name: 'offers', href: '/offers', label: 'Offer builder', shortLabel: 'Offers', emoji: '📝', sf: 'list.bullet.clipboard', md: 'assignment' },
      MORE,
    ];
  }
  return [EXPLORE, dashboard(role), MORE];
}

export type MorePage = { href: string; label: string; emoji: string; hint: string };

/** The pages inside More. On wide web screens they also sit in the top bar. */
export function morePages(role: UserRole | null | undefined): MorePage[] {
  const pages: MorePage[] = [];
  if (role === 'restaurant') {
    pages.push({ href: '/more/showcase', label: 'Showcase', emoji: '🎬', hint: 'The videos guests see on your page' });
  }
  pages.push({
    href: '/more/profile',
    label: 'Profile',
    emoji: '👤',
    hint: role === 'diner' ? 'Your name, photo and account' : 'Your details, photo and account',
  });
  return pages;
}
