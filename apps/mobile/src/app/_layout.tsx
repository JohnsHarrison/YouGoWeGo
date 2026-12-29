import { Bungee_400Regular, useFonts } from '@expo-google-fonts/bungee';
import { DarkTheme, DefaultTheme, type Href, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { StatusBar } from 'expo-status-bar';

import { DisplayFont, type ThemeColors } from '@/constants/theme';
import { useColorMode } from '@/hooks/use-theme';
import { AuthProvider, useAuth } from '@/providers/auth-provider';
import { PaletteProvider, usePalette } from '@/providers/palette-provider';

SplashScreen.preventAutoHideAsync();

/** Stack headers and screen backgrounds in the current palette's colors (constants/theme.ts). */
function navigationTheme(scheme: 'light' | 'dark', c: ThemeColors, plain: boolean) {
  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
  return {
    ...base,
    colors: {
      ...base.colors,
      primary: c.accent,
      background: c.background,
      card: c.background,
      text: c.text,
      border: c.border,
    },
    fonts: {
      ...base.fonts,
      // Plain palettes (Basic) keep the default header font.
      ...(plain ? {} : { heavy: { fontFamily: DisplayFont, fontWeight: '400' as const } }),
    },
  };
}

export default function RootLayout() {
  return (
    <PaletteProvider>
      <ThemedRoot />
    </PaletteProvider>
  );
}

function ThemedRoot() {
  const scheme = useColorMode();
  const { palette, ready } = usePalette();
  // The display font; if it fails to load, titles fall back to the system font.
  const [fontsLoaded, fontError] = useFonts({ Bungee_400Regular });
  // Keep the splash up until the font and the saved palette are ready, so nothing flashes.
  if ((!fontsLoaded && !fontError) || !ready) return null;
  return (
    <ThemeProvider value={navigationTheme(scheme, palette[scheme], !!palette.plain)}>
      {/* Light text on dark palettes (Outrun is dark even when the phone is in light mode). */}
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <AuthProvider>
        <RootStack />
      </AuthProvider>
    </ThemeProvider>
  );
}

/**
 * Which screens exist depends on where the user is:
 * signed out → sign in; profile unfinished or rejected → onboarding;
 * waiting on admin → pending; suspended → suspended; approved (diners and admins too) →
 * the tabs, starting on Explore. Collab, offer, menu and account screens are for creators,
 * restaurants and admins only.
 */
function RootStack() {
  const { session, profile, loading } = useAuth();

  useEffect(() => {
    if (!loading) SplashScreen.hideAsync();
  }, [loading]);

  if (loading) return null;

  const isAdmin = profile?.role === 'admin';
  const approved = isAdmin || profile?.approval_status === 'approved';
  const pending = !isAdmin && profile?.approval_status === 'pending';
  const suspended = !isAdmin && profile?.approval_status === 'suspended';
  // Diners are approved straight away; they get Explore, Food log and More, nothing else.
  const diner = approved && profile?.role === 'diner';
  const signedIn = Boolean(session && profile);
  // Signed-out visitors who open a signed-in page land on the public home page. Signed-in
  // users keep the default: the first screen they're allowed to see.
  const toWelcome: Href | undefined = signedIn ? undefined : '/welcome';

  return (
    <Stack screenOptions={{ headerBackButtonDisplayMode: 'minimal' }}>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="welcome" options={{ headerShown: false }} />
        <Stack.Screen name="sign-in" options={{ headerShown: false }} />
        <Stack.Screen name="sign-up" options={{ headerShown: false }} />
      </Stack.Protected>

      <Stack.Protected guard={signedIn && !approved && !pending && !suspended} redirectTo={toWelcome}>
        <Stack.Screen name="onboarding" options={{ headerShown: false }} />
      </Stack.Protected>

      <Stack.Protected guard={signedIn && pending} redirectTo={toWelcome}>
        <Stack.Screen name="pending" options={{ headerShown: false }} />
      </Stack.Protected>

      <Stack.Protected guard={signedIn && suspended} redirectTo={toWelcome}>
        <Stack.Screen name="suspended" options={{ headerShown: false }} />
      </Stack.Protected>

      {/* Every approved account, diners included: Explore and the rest of the tabs. */}
      <Stack.Protected guard={signedIn && approved} redirectTo={toWelcome}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      </Stack.Protected>

      {/* Restaurants' public pages: guests and every approved account. */}
      <Stack.Protected guard={!signedIn || approved}>
        <Stack.Screen name="restaurant/[id]" options={{ headerShown: false }} />
      </Stack.Protected>

      <Stack.Protected guard={signedIn && approved && !diner} redirectTo={toWelcome}>
        <Stack.Screen name="collab/[id]" options={{ title: 'Collab' }} />
        <Stack.Screen name="offer/new" options={{ title: 'New offer' }} />
        <Stack.Screen name="offer/sent" options={{ title: 'Offer sent' }} />
        <Stack.Screen name="menu/[id]" options={{ title: 'Comp list' }} />
        <Stack.Screen name="menu-item/[id]" options={{ title: 'Menu item' }} />
        <Stack.Screen name="account/[id]" options={{ title: 'Profile' }} />
        <Stack.Screen name="creator-history/[id]" options={{ title: 'Collab history' }} />
      </Stack.Protected>
    </Stack>
  );
}
