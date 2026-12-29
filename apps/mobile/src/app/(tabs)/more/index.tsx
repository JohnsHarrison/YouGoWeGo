import { type Href, router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { Avatar } from '@/components/avatar';
import { Button } from '@/components/button';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useLoad } from '@/hooks/use-load';
import { useShadow, useTheme } from '@/hooks/use-theme';
import type { AvatarInfo } from '@/lib/avatar';
import { supabase } from '@/lib/supabase';
import { type MorePage, morePages } from '@/lib/tab-bar';
import { useAuth } from '@/providers/auth-provider';

const ROLE_LABEL = { creator: 'Creator', restaurant: 'Restaurant', diner: 'Diner', admin: 'Admin' } as const;

/** More: who's signed in, then the pages that aren't tabs, then sign out. */
export default function MoreScreen() {
  const theme = useTheme();
  const { session, profile } = useAuth();
  const role = profile?.role ?? null;
  const userId = session?.user.id;

  const { state } = useLoad(async () => {
    if (!userId) return null;
    const { data } = await supabase
      .from('profiles')
      .select('avatar_path, avatar_bg, avatar_fg')
      .eq('id', userId)
      .maybeSingle();
    return (data as AvatarInfo | null) ?? null;
  }, [userId]);
  const avatar = state.status === 'ready' ? state.data : null;

  const pages: MorePage[] = [...morePages(role)];
  if (role === 'restaurant' && userId) {
    pages.splice(1, 0, {
      href: `/restaurant/${userId}`,
      label: 'View my public page',
      emoji: '👀',
      hint: 'Your page and menu, exactly as guests see them',
    });
  }

  return (
    <Screen title="More">
      <View style={[styles.header, { borderColor: theme.border }]}>
        {avatar && role !== 'admin' ? (
          <Avatar info={avatar} kind={role === 'restaurant' ? 'restaurant' : 'creator'} size={56} />
        ) : null}
        <View style={styles.flex}>
          <ThemedText type="smallBold">{profile?.display_name ?? 'Your account'}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {session?.user.email}
          </ThemedText>
          {role ? (
            <ThemedText type="small" themeColor="textSecondary">
              {ROLE_LABEL[role]}
            </ThemedText>
          ) : null}
        </View>
      </View>

      <View style={styles.list}>
        {pages.map((page) => (
          <PageRow key={page.href} page={page} />
        ))}
      </View>

      <Button label="Sign out" variant="secondary" onPress={() => supabase.auth.signOut()} />
    </Screen>
  );
}

function PageRow({ page }: { page: MorePage }) {
  const theme = useTheme();
  const shadow = useShadow();
  return (
    <Pressable
      accessibilityRole="link"
      onPress={() => router.push(page.href as Href)}
      style={({ pressed }) => [
        styles.row,
        { backgroundColor: theme.backgroundElement, borderColor: theme.border },
        pressed ? styles.pressed : shadow(),
      ]}>
      <ThemedText style={styles.emoji}>{page.emoji}</ThemedText>
      <View style={styles.flex}>
        <ThemedText type="smallBold">{page.label}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {page.hint}
        </ThemedText>
      </View>
      <ThemedText themeColor="textSecondary">›</ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingBottom: Spacing.three,
    borderBottomWidth: 1,
  },
  flex: {
    flex: 1,
  },
  list: {
    gap: Spacing.two,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    padding: Spacing.three,
    borderRadius: Spacing.three,
    borderWidth: 1,
  },
  emoji: {
    fontSize: 22,
    lineHeight: 28,
  },
  pressed: {
    opacity: 0.7,
  },
});
