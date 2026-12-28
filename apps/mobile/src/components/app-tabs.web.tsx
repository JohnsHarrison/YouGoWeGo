import {
  Tabs,
  TabList,
  TabTrigger,
  TabSlot,
  TabTriggerSlotProps,
  TabListProps,
} from 'expo-router/ui';
import type { Href } from 'expo-router';
import type { ComponentProps } from 'react';
import { Pressable, View, StyleSheet } from 'react-native';

import { ThemedText } from './themed-text';
import { ThemedView } from './themed-view';

import { DisplayFont, MaxContentWidth, Spacing } from '@/constants/theme';
import { useDisplayFont, useShadow, useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/providers/auth-provider';

export default function AppTabs() {
  const { profile } = useAuth();

  return (
    <Tabs>
      <TabSlot style={{ height: '100%' }} />
      <TabList asChild>
        <CustomTabList>
          <TabTrigger name="index" href="/" asChild>
            <TabButton>{profile?.role === 'admin' ? 'Admin' : 'Home'}</TabButton>
          </TabTrigger>
          {profile?.role === 'restaurant' ? (
            <TabTrigger name="menus" href="/menus" asChild>
              <TabButton>Menu</TabButton>
            </TabTrigger>
          ) : null}
          {profile?.role === 'restaurant' ? (
            <TabTrigger name="offers" href={'/offers' as Href} asChild>
              <TabButton>Offer builder</TabButton>
            </TabTrigger>
          ) : null}
          {profile?.role === 'restaurant' ? (
            <TabTrigger name="showcase" href={'/showcase' as Href} asChild>
              <TabButton>Showcase</TabButton>
            </TabTrigger>
          ) : null}
          <TabTrigger name="profile" href="/profile" asChild>
            <TabButton>Profile</TabButton>
          </TabTrigger>
        </CustomTabList>
      </TabList>
    </Tabs>
  );
}

export function TabButton({ children, isFocused, ref, ...props }: TabTriggerSlotProps) {
  const theme = useTheme();
  const shadow = useShadow();
  return (
    <Pressable
      {...props}
      // expo-router types this ref as RefAttributes<View>, which no longer matches RN 0.88's element ref type.
      ref={ref as ComponentProps<typeof Pressable>['ref']}
      style={({ pressed }) => pressed && styles.pressed}>
      <View
        style={[
          styles.tabButtonView,
          isFocused
            ? [
                { backgroundColor: theme.highlight, borderColor: theme.border },
                shadow(2),
              ]
            : { borderColor: 'transparent' },
        ]}>
        <ThemedText
          type={isFocused ? 'smallBold' : 'small'}
          style={{ color: isFocused ? theme.onHighlight : theme.textSecondary }}>
          {children}
        </ThemedText>
      </View>
    </Pressable>
  );
}

export function CustomTabList(props: TabListProps) {
  const theme = useTheme();
  const shadow = useShadow();
  const displayFont = useDisplayFont();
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
});
