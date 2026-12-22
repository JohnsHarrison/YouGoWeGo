import { Image } from 'expo-image';
import { type ReactNode, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Avatar } from '@/components/avatar';
import { HorizontalScroll } from '@/components/horizontal-scroll';
import { Message } from '@/components/message';
import { ThemedText } from '@/components/themed-text';
import { VideoTile } from '@/components/video-tile';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { AvatarInfo } from '@/lib/avatar';
import { menuPhotoUrl } from '@/lib/menu-photos';
import { cleanTags } from '@/lib/showcase';

/** One video in a showcase, however it was loaded (the restaurant's own or the public one). */
export type ShowcaseEntry = {
  id: string;
  /** A playable link, or null if the video isn't available. */
  url: string | null;
  /** For screen readers, e.g. the comp menu name. */
  label: string;
  tags: string[];
  /** The collab's comp items, so item tags can show their photo. */
  items: { name: string; photo_path?: string | null }[];
};

/** A tag bubble: the tag, how many videos have it, and a picture if one fits. */
type Bubble = { tag: string; count: number; photo: string | null };

/** Circle colors for tags without a photo. */
const BUBBLE_COLORS = ['#C2410C', '#1D4ED8', '#047857', '#6D28D9', '#B91C1C', '#0F766E'];

/**
 * A showcase laid out like a profile: the restaurant at the top, tag bubbles to filter by,
 * then a 3-column grid of videos. Used for the restaurant's own Showcase tab and the public
 * preview guests see.
 */
export function ShowcaseLayout({
  name,
  avatar,
  details,
  stats,
  entries,
  empty,
  onOpen,
}: {
  name: string;
  avatar: AvatarInfo | undefined;
  /** Lines under the header: cuisines, city, hours... */
  details: ReactNode;
  stats: { value: number; label: string }[];
  entries: ShowcaseEntry[];
  /** Shown when there are no videos. */
  empty: string;
  onOpen: (entry: ShowcaseEntry) => void;
}) {
  const theme = useTheme();
  const [filter, setFilter] = useState<string | null>(null);

  const bubbles = makeBubbles(entries);
  const shown = filter
    ? entries.filter((e) => e.tags.some((t) => t.toLowerCase() === filter.toLowerCase()))
    : entries;

  return (
    <>
      {/* Who they are */}
      <View style={styles.header}>
        <Avatar info={avatar} kind="restaurant" size={84} name={name} />
        <View style={styles.headerText}>
          <ThemedText type="subtitle">{name}</ThemedText>
          <View style={styles.stats}>
            {stats.map((s) => (
              <View key={s.label} style={styles.stat}>
                <ThemedText type="smallBold">{s.value}</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  {s.label}
                </ThemedText>
              </View>
            ))}
          </View>
        </View>
      </View>
      <View style={styles.about}>{details}</View>

      {/* Tags */}
      {bubbles.length ? (
        <HorizontalScroll contentContainerStyle={styles.bubbles}>
          <TagBubble
            label="All"
            count={entries.length}
            photo={null}
            color={theme.text}
            selected={filter === null}
            onPress={() => setFilter(null)}
          />
          {bubbles.map((b, i) => (
            <TagBubble
              key={b.tag}
              label={b.tag}
              count={b.count}
              photo={b.photo}
              color={BUBBLE_COLORS[i % BUBBLE_COLORS.length]}
              selected={filter === b.tag}
              onPress={() => setFilter(filter === b.tag ? null : b.tag)}
            />
          ))}
        </HorizontalScroll>
      ) : null}

      {/* Videos */}
      {entries.length === 0 ? (
        <Message>{empty}</Message>
      ) : (
        <View style={[styles.grid, { borderTopColor: theme.backgroundSelected }]}>
          {shown.map((entry) => (
            <Pressable
              key={entry.id}
              accessibilityRole="button"
              accessibilityLabel={entry.label}
              onPress={() => onOpen(entry)}
              style={({ pressed }) => [styles.cell, pressed && styles.pressed]}>
              <View style={[styles.tile, { backgroundColor: theme.backgroundElement }]}>
                {entry.url ? (
                  <VideoTile url={entry.url} />
                ) : (
                  <ThemedText type="small" themeColor="textSecondary" style={styles.noVideo}>
                    Video unavailable
                  </ThemedText>
                )}
              </View>
            </Pressable>
          ))}
        </View>
      )}
    </>
  );
}

/** Tag chips, e.g. in a video's details. */
export function TagList({ tags }: { tags: string[] }) {
  const theme = useTheme();
  if (!tags.length) {
    return (
      <ThemedText type="small" themeColor="textSecondary">
        No tags yet.
      </ThemedText>
    );
  }
  return (
    <View style={styles.tags}>
      {tags.map((t) => (
        <View key={t} style={[styles.tag, { backgroundColor: theme.backgroundSelected }]}>
          <ThemedText type="small">{t}</ThemedText>
        </View>
      ))}
    </View>
  );
}

/** Every tag across the showcase, most used first. Item tags borrow their menu photo. */
function makeBubbles(entries: ShowcaseEntry[]): Bubble[] {
  const byKey = new Map<string, Bubble>();
  for (const entry of entries) {
    for (const tag of cleanTags(entry.tags)) {
      const key = tag.toLowerCase();
      const bubble = byKey.get(key) ?? { tag, count: 0, photo: null };
      bubble.count += 1;
      if (!bubble.photo) {
        const item = entry.items.find((i) => i.name?.trim().toLowerCase() === key && i.photo_path);
        if (item?.photo_path) bubble.photo = menuPhotoUrl(item.photo_path);
      }
      byKey.set(key, bubble);
    }
  }
  return [...byKey.values()].sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
}

function TagBubble({
  label,
  count,
  photo,
  color,
  selected,
  onPress,
}: {
  label: string;
  count: number;
  photo: string | null;
  color: string;
  selected: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={`${label}, ${count} ${count === 1 ? 'video' : 'videos'}`}
      onPress={onPress}
      style={styles.bubble}>
      <View
        style={[styles.ring, { borderColor: selected ? theme.accent : theme.backgroundSelected }]}>
        {photo ? (
          <Image source={{ uri: photo }} style={styles.circle} contentFit="cover" />
        ) : (
          <View style={[styles.circle, styles.letterCircle, { backgroundColor: color }]}>
            <ThemedText type="smallBold" style={{ color: theme.background }}>
              {label === 'All' ? '★' : label.slice(0, 1).toUpperCase()}
            </ThemedText>
          </View>
        )}
      </View>
      <ThemedText type="small" numberOfLines={1} style={styles.bubbleLabel}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.four,
  },
  headerText: {
    flex: 1,
    gap: Spacing.two,
  },
  stats: {
    flexDirection: 'row',
    gap: Spacing.four,
  },
  stat: {
    alignItems: 'center',
  },
  about: {
    gap: Spacing.half,
  },
  bubbles: {
    gap: Spacing.three,
    paddingVertical: Spacing.one,
  },
  bubble: {
    alignItems: 'center',
    width: 72,
    gap: Spacing.one,
  },
  ring: {
    borderWidth: 2,
    borderRadius: 999,
    padding: 3,
  },
  circle: {
    width: 58,
    height: 58,
    borderRadius: 999,
  },
  letterCircle: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  bubbleLabel: {
    textAlign: 'center',
    maxWidth: 72,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    borderTopWidth: 1,
    paddingTop: 2,
    marginHorizontal: -1,
  },
  cell: {
    width: '33.333%',
    padding: 1,
  },
  tile: {
    width: '100%',
    aspectRatio: 1,
    overflow: 'hidden',
    justifyContent: 'center',
  },
  noVideo: {
    textAlign: 'center',
    padding: Spacing.one,
  },
  pressed: {
    opacity: 0.7,
  },
  tags: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.one,
  },
  tag: {
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.half,
    borderRadius: 999,
  },
});
