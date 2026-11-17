import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { useColorScheme } from 'react-native';

import { AuthProvider, useAuth } from '@/providers/auth-provider';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const colorScheme = useColorScheme();
  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <AuthProvider>
        <RootStack />
      </AuthProvider>
    </ThemeProvider>
  );
}

/**
 * Which screens exist depends on where the user is:
 * signed out → sign in; profile unfinished or rejected → onboarding;
 * waiting on admin → pending; approved (or admin) → the app.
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
  const signedIn = Boolean(session && profile);

  return (
    <Stack screenOptions={{ headerBackButtonDisplayMode: 'minimal' }}>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="sign-in" options={{ headerShown: false }} />
      </Stack.Protected>

      <Stack.Protected guard={signedIn && !approved && !pending}>
        <Stack.Screen name="onboarding" options={{ headerShown: false }} />
      </Stack.Protected>

      <Stack.Protected guard={signedIn && pending}>
        <Stack.Screen name="pending" options={{ headerShown: false }} />
      </Stack.Protected>

      <Stack.Protected guard={signedIn && approved}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="collab/[id]" options={{ title: 'Collab' }} />
        <Stack.Screen name="offer/new" options={{ title: 'New offer' }} />
        <Stack.Screen name="menu/[id]" options={{ title: 'Comp menu' }} />
        <Stack.Screen name="account/[id]" options={{ title: 'Profile' }} />
      </Stack.Protected>
    </Stack>
  );
}
