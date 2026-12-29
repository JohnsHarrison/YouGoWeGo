import { NativeTabs } from 'expo-router/native-tabs';

import { useTheme } from '@/hooks/use-theme';
import { tabsFor } from '@/lib/tab-bar';
import { useAuth } from '@/providers/auth-provider';

/**
 * The app's tab bar. Each account type gets only its own tabs (never more than 5, Android's
 * limit); tabs it doesn't use are left out rather than hidden.
 */
export default function AppTabs() {
  const colors = useTheme();
  const { profile } = useAuth();

  return (
    <NativeTabs
      backgroundColor={colors.background}
      indicatorColor={colors.highlight}
      labelStyle={{ selected: { color: colors.text, fontWeight: 700 } }}
      tintColor={colors.text}>
      {tabsFor(profile?.role).map((tab) => (
        <NativeTabs.Trigger key={tab.name} name={tab.name}>
          <NativeTabs.Trigger.Label>{tab.label}</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf={tab.sf as never} md={tab.md as never} />
        </NativeTabs.Trigger>
      ))}
    </NativeTabs>
  );
}
