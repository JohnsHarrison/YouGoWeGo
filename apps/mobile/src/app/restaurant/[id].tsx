import { type Href, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Modal, ScrollView, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { LoadView } from '@/components/load-view';
import { PublicMenu } from '@/components/public-menu';
import { Message } from '@/components/message';
import { Screen } from '@/components/screen';
import { type ShowcaseEntry, ShowcaseLayout, TagList } from '@/components/showcase-layout';
import { CreatorCredit, InThisVideo } from '@/components/showcase-video-info';
import { ThemedText } from '@/components/themed-text';
import { LocalVideoPreview } from '@/components/video-preview';
import { Spacing } from '@/constants/theme';
import { useLoad } from '@/hooks/use-load';
import { useTheme } from '@/hooks/use-theme';
import type { BrowseRestaurant } from '@/lib/browse';
import { goBack } from '@/lib/navigation';
import { cleanTags } from '@/lib/showcase';
import { rpc, supabase } from '@/lib/supabase';
import type { CompItemSnapshot } from '@/lib/types';
import { VIDEO_BUCKET } from '@/lib/video-common';
import { useAuth } from '@/providers/auth-provider';

type PublicVideo = {
  collab_id: string;
  storage_path: string;
  comp_menu_name: string;
  item_tags: string[];
  custom_tags: string[];
  /** Featured items: name, photo, description and allergy details (no prices). */
  comp_items: CompItemSnapshot[];
  added_at: string;
  /** Null when the creator turned credits off (migration 0030). */
  creator_name: string | null;
  creator_avatar_path: string | null;
  creator_avatar_bg: number | null;
  creator_avatar_fg: number | null;
  creator_platforms: { platform: string; handle: string }[] | null;
};

/** A restaurant's Showcase as guests see it (migration 0029): watch only, no sign-in needed. */
export default function PublicRestaurantScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  // Diners see this page signed in (everyone else here is a guest).
  const { session } = useAuth();
  const signedIn = Boolean(session);

  const { state } = useLoad(async () => {
    const [restaurants, videos] = await Promise.all([
      rpc('public_restaurant', { restaurant: id }) as Promise<BrowseRestaurant[] | null>,
      rpc('public_showcase', { restaurant: id }) as Promise<PublicVideo[] | null>,
    ]);
    const rows = videos ?? [];
    const urls: Record<string, string> = {};
    if (rows.length) {
      const { data } = await supabase.storage.from(VIDEO_BUCKET).createSignedUrls(
        rows.map((r) => r.storage_path),
        60 * 60,
      );
      for (const s of data ?? []) if (s.path && s.signedUrl) urls[s.path] = s.signedUrl;
    }
    return { restaurant: restaurants?.[0] ?? null, videos: rows, urls };
  }, [id]);

  return (
    <Screen variant="plain">
      <View style={styles.topBar}>
        <Button
          label="← Back to search"
          variant="secondary"
          onPress={() => goBack('/welcome' as Href)}
        />
        {signedIn ? (
          <Button label="Your profile" variant="secondary" onPress={() => router.push('/me' as Href)} />
        ) : (
          <Button label="Log in / Create account" onPress={() => router.push('/sign-in')} />
        )}
      </View>
      <LoadView state={state}>
        {({ restaurant, videos, urls }) =>
          restaurant ? (
            <PublicShowcase restaurant={restaurant} videos={videos} urls={urls} />
          ) : (
            <Message>This restaurant isn&apos;t available.</Message>
          )
        }
      </LoadView>
    </Screen>
  );
}

function PublicShowcase({
  restaurant: r,
  videos,
  urls,
}: {
  restaurant: BrowseRestaurant;
  videos: PublicVideo[];
  urls: Record<string, string>;
}) {
  const [open, setOpen] = useState<PublicVideo | null>(null);
  const { session } = useAuth();

  const entries: ShowcaseEntry[] = videos.map((v) => ({
    id: v.collab_id,
    url: urls[v.storage_path] ?? null,
    label: v.comp_menu_name,
    tags: [...v.item_tags, ...v.custom_tags],
    items: v.comp_items ?? [],
  }));
  const tagCount = cleanTags(entries.flatMap((e) => e.tags)).length;

  return (
    <>
      <ShowcaseLayout
        name={r.name}
        avatar={r}
        stats={[
          { value: videos.length, label: videos.length === 1 ? 'video' : 'videos' },
          { value: tagCount, label: tagCount === 1 ? 'tag' : 'tags' },
        ]}
        details={
          <>
            {r.cuisines?.length ? (
              <ThemedText type="small">{r.cuisines.join(' · ')}</ThemedText>
            ) : null}
            {r.vibe_tags?.length ? (
              <ThemedText type="small" themeColor="textSecondary">
                ✨ {r.vibe_tags.join(' · ')}
              </ThemedText>
            ) : null}
            {r.city ? (
              <ThemedText type="small" themeColor="textSecondary">
                📍 {r.city}
              </ThemedText>
            ) : null}
          </>
        }
        entries={entries}
        empty={`${r.name} hasn't added any videos to its Showcase yet.`}
        onOpen={(entry) => setOpen(videos.find((v) => v.collab_id === entry.id) ?? null)}
      />

      <PublicMenu restaurantId={r.user_id} />

      {session ? null : (
      <Card>
        <ThemedText type="smallBold">Are you a creator?</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          Make videos like these with restaurants near you, and eat on the house.
        </ThemedText>
        <Button label="Create an account" onPress={() => router.push('/sign-up')} />
      </Card>
      )}

      {open ? (
        <GuestVideo
          video={open}
          url={urls[open.storage_path] ?? null}
          onClose={() => setOpen(null)}
        />
      ) : null}
    </>
  );
}

/** A showcased video, full size, watch only. */
function GuestVideo({
  video,
  url,
  onClose,
}: {
  video: PublicVideo;
  url: string | null;
  onClose: () => void;
}) {
  const theme = useTheme();
  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <ScrollView
        style={{ backgroundColor: theme.background }}
        contentContainerStyle={styles.details}>
        <Button label="Close" variant="secondary" onPress={onClose} />
        {url ? (
          <LocalVideoPreview uri={url} />
        ) : (
          <Message>This video isn&apos;t available.</Message>
        )}
        <ThemedText type="smallBold">{video.comp_menu_name}</ThemedText>
        <TagList tags={[...video.item_tags, ...video.custom_tags]} />
        {video.creator_name ? (
          <CreatorCredit
            credit={{
              name: video.creator_name,
              avatar:
                video.creator_avatar_bg !== null && video.creator_avatar_fg !== null
                  ? {
                      avatar_path: video.creator_avatar_path,
                      avatar_bg: video.creator_avatar_bg,
                      avatar_fg: video.creator_avatar_fg,
                    }
                  : null,
              platforms: video.creator_platforms ?? [],
            }}
          />
        ) : null}
        <InThisVideo items={video.comp_items ?? []} showPrices={false} />
      </ScrollView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  topBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  details: {
    padding: Spacing.four,
    paddingTop: Spacing.six,
    gap: Spacing.three,
  },
});
