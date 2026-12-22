import { Pressable, StyleSheet, View } from 'react-native';

import { Avatar } from '@/components/avatar';
import { MenuItemGrid } from '@/components/menu-item-details';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { AvatarInfo } from '@/lib/avatar';
import { formatHandle } from '@/lib/collab-status';
import { openUserLink } from '@/lib/links';
import { profileUrl } from '@/lib/socials';
import type { CompItemSnapshot } from '@/lib/types';

export type Credit = {
  name: string;
  avatar: AvatarInfo | null;
  platforms: { platform: string; handle: string }[];
};

/** "Made with <creator>", with links to follow them on their platforms. */
export function CreatorCredit({ credit }: { credit: Credit }) {
  const theme = useTheme();
  const links = credit.platforms.flatMap((p) => {
    const url = profileUrl(p.platform, p.handle);
    return url ? [{ ...p, url }] : [];
  });
  return (
    <View style={[styles.credit, { backgroundColor: theme.backgroundElement }]}>
      <View style={styles.creditTop}>
        <Avatar info={credit.avatar} kind="creator" size={40} name={credit.name} />
        <View style={styles.flex}>
          <ThemedText type="small" themeColor="textSecondary">
            Made in collaboration with
          </ThemedText>
          <ThemedText type="smallBold">{credit.name}</ThemedText>
        </View>
      </View>
      {links.length ? (
        <View style={styles.links}>
          {links.map((l) => (
            <Pressable
              key={l.platform}
              accessibilityRole="link"
              accessibilityLabel={`Follow ${credit.name} on ${l.platform}`}
              onPress={() => openUserLink(l.url)}
              style={({ pressed }) => [
                styles.link,
                { borderColor: theme.accent },
                pressed && styles.pressed,
              ]}>
              <ThemedText type="small" style={{ color: theme.accent }}>
                Follow on {l.platform} · {formatHandle(l.handle)}
              </ThemedText>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

/**
 * "In this video": each featured item with its photo, description and allergy details.
 * Guests don't see prices.
 */
export function InThisVideo({
  items,
  showPrices,
}: {
  items: CompItemSnapshot[];
  showPrices: boolean;
}) {
  if (!items.length) return null;
  return (
    <View style={styles.section}>
      <ThemedText type="smallBold">In this video</ThemedText>
      <MenuItemGrid items={items} hidePrice={!showPrices} />
      <ThemedText type="small" themeColor="textSecondary">
        Ask staff about allergies before ordering. Recipes may have changed since this video was
        made.
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  pressed: {
    opacity: 0.7,
  },
  credit: {
    borderRadius: Spacing.three,
    padding: Spacing.three,
    gap: Spacing.two,
  },
  creditTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  links: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  link: {
    borderWidth: 1,
    borderRadius: 999,
    paddingVertical: Spacing.one,
    paddingHorizontal: Spacing.three,
  },
  section: {
    gap: Spacing.two,
  },
});
