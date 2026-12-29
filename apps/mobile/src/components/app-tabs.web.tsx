import {
  Tabs,
  TabList,
  TabTrigger,
  TabSlot,
  TabTriggerSlotProps,
  TabListProps,
} from 'expo-router/ui';
import { type Href, router, usePathname } from 'expo-router';
import type { ComponentProps, ReactNode } from 'react';
import { Pressable, View, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from './themed-text';
import { ThemedView } from './themed-view';

import { DisplayFont, MaxContentWidth, Spacing } from '@/constants/theme';
import { useDisplayFont, useShadow, useTheme } from '@/hooks/use-theme';
import {
  morePages,
  type TabBarPlacement,
  tabsFor,
  useTabBarPlacement,
  WEB_BOTTOM_BAR_HEIGHT,
} from '@/lib/tab-bar';
import { useAuth } from '@/providers/auth-provider';

/**
 * The website's tab bar: across the top on wide screens, with every page; along the bottom
 * on phone-sized screens, with the main tabs and More for the rest.
 */
export default function AppTabs() {
  const { profile } = useAuth();
  const placement = useTabBarPlacement();
  const pathname = usePathname();
  const tabs = tabsFor(profile?.role);
  const extras = morePages(profile?.role);
  const top = placement !== 'bottom';

  return (
    <Tabs>
      <TabSlot style={{ height: '100%' }} />
      <TabList asChild>
        <CustomTabList placement={placement}>
          {tabs.map((tab) => (
            <TabTrigger key={tab.name} name={tab.name} href={tab.href as Href} asChild>
              <TabButton
                placement={placement}
                emoji={tab.emoji}
                // On wide screens More's pages sit in the bar itself, so More isn't needed.
                hide={top && tab.name === 'more'}
                // Inside More, the page's own button is the one lit up, not More.
                notFocused={top && tab.name === 'more'}>
                {top ? tab.label : tab.shortLabel}
              </TabButton>
            </TabTrigger>
          ))}
          {top
            ? extras.map((page) => (
                <PageButton
                  key={page.href}
                  focused={pathname === page.href}
                  onPress={() => router.push(page.href as Href)}>
                  {page.label}
                </PageButton>
              ))
            : null}
        </CustomTabList>
      </TabList>
    </Tabs>
  );
}

type TabButtonProps = TabTriggerSlotProps & {
  placement: TabBarPlacement;
  emoji: string;
  hide?: boolean;
  notFocused?: boolean;
};

export function TabButton({
  children,
  isFocused,
  ref,
  placement,
  emoji,
  hide,
  notFocused,
  ...props
}: TabButtonProps) {
  const theme = useTheme();
  if (hide) return null;
  const focused = Boolean(isFocused) && !notFocused;
  const pressable = {
    ...props,
    // expo-router types this ref as RefAttributes<View>, which no longer matches RN 0.88's element ref type.
    ref: ref as ComponentProps<typeof Pressable>['ref'],
  };

  if (placement === 'bottom') {
    return (
      <Pressable
        {...pressable}
        accessibilityRole="tab"
        accessibilityState={{ selected: focused }}
        style={({ pressed }) => [styles.bottomButton, pressed && styles.pressed]}>
        <View
          style={[
            styles.bottomIcon,
            focused ? { backgroundColor: theme.highlight } : null,
          ]}>
          <ThemedText style={styles.emoji}>{emoji}</ThemedText>
        </View>
        <ThemedText
          type={focused ? 'smallBold' : 'small'}
          numberOfLines={1}
          style={[styles.bottomLabel, { color: focused ? theme.text : theme.textSecondary }]}>
          {children}
        </ThemedText>
      </Pressable>
    );
  }

  return <TopButton focused={focused} pressable={pressable}>{children}</TopButton>;
}

/** A page that isn't a tab (inside More), shown in the top bar on wide screens. */
function PageButton({
  focused,
  onPress,
  children,
}: {
  focused: boolean;
  onPress: () => void;
  children: ReactNode;
}) {
  return (
    <TopButton focused={focused} pressable={{ onPress, accessibilityRole: 'link' }}>
      {children}
    </TopButton>
  );
}

function TopButton({
  focused,
  pressable,
  children,
}: {
  focused: boolean;
  pressable: ComponentProps<typeof Pressable>;
  children: ReactNode;
}) {
  const theme = useTheme();
  const shadow = useShadow();
  return (
    <Pressable {...pressable} style={({ pressed }) => pressed && styles.pressed}>
      <View
        style={[
          styles.tabButtonView,
          focused
            ? [{ backgroundColor: theme.highlight, borderColor: theme.border }, shadow(2)]
            : { borderColor: 'transparent' },
        ]}>
        <ThemedText
          type={focused ? 'smallBold' : 'small'}
          style={{ color: focused ? theme.onHighlight : theme.textSecondary }}>
          {children}
        </ThemedText>
      </View>
    </Pressable>
  );
}

export function CustomTabList({ placement, ...props }: TabListProps & { placement: TabBarPlacement }) {
  const theme = useTheme();
  const shadow = useShadow();
  const displayFont = useDisplayFont();
  const insets = useSafeAreaInsets();

  if (placement === 'bottom') {
    return (
      <View
        {...props}
        style={[
          styles.bottomBar,
          {
            backgroundColor: theme.backgroundElement,
            borderColor: theme.border,
            paddingBottom: insets.bottom,
            height: WEB_BOTTOM_BAR_HEIGHT + insets.bottom,
          },
        ]}>
        {props.children}
      </View>
    );
  }

  return (
    <View {...props} style={styles.tabListContainer}>
      <ThemedView
        type="backgroundElement"
        style={[styles.innerContainer, { borderColor: theme.border }, shadow()]}>
        <ThemedText
          style={[
            styles.brandText,
            {
              textShadowColor: theme.titleShadow,
              fontFamily: displayFont,
              fontWeight: displayFont === DisplayFont ? 'normal' : 700,
            },
          ]}>
          MeGoWeGo
        </ThemedText>

        {props.children}
      </ThemedView>
    </View>
  );
}

const styles = StyleSheet.create({
  tabListContainer: {
    position: 'absolute',
    width: '100%',
    padding: Spacing.three,
    justifyContent: 'center',
    alignItems: 'center',
    flexDirection: 'row',
  },
  innerContainer: {
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.four,
    borderRadius: Spacing.five,
    borderWidth: 2,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    flexGrow: 1,
    gap: Spacing.two,
    maxWidth: MaxContentWidth,
  },
  brandText: {
    marginRight: 'auto',
    fontFamily: DisplayFont,
    fontWeight: 'normal',
    fontSize: 18,
    textShadowOffset: { width: 2, height: 2 },
    textShadowRadius: 0.01,
  },
  pressed: {
    opacity: 0.7,
  },
  tabButtonView: {
    paddingVertical: Spacing.one,
    paddingHorizontal: Spacing.three,
    borderRadius: Spacing.three,
    borderWidth: 2,
  },
  bottomBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    borderTopWidth: 1,
    zIndex: 20,
  },
  bottomButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  bottomIcon: {
    paddingHorizontal: Spacing.three,
    paddingVertical: 2,
    borderRadius: 999,
  },
  emoji: {
    fontSize: 18,
    lineHeight: 24,
  },
  bottomLabel: {
    fontSize: 11,
    lineHeight: 14,
  },
});
