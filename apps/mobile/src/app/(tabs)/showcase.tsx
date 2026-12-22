import { router } from 'expo-router';
import { useState } from 'react';
import { Modal, ScrollView, StyleSheet } from 'react-native';

import { Button } from '@/components/button';
import { LoadView } from '@/components/load-view';
import { Message } from '@/components/message';
import { Screen } from '@/components/screen';
import { type ShowcaseEntry, ShowcaseLayout, TagList } from '@/components/showcase-layout';
import { ShowcaseTagsEditor } from '@/components/showcase-tags-editor';
import { type Credit, CreatorCredit, InThisVideo } from '@/components/showcase-video-info';
import { ThemedText } from '@/components/themed-text';
import { LocalVideoPreview } from '@/components/video-preview';
import { Spacing } from '@/constants/theme';
import { errorMessage, unwrap, useLoad } from '@/hooks/use-load';
import { useTheme } from '@/hooks/use-theme';
import { describeAvailability } from '@/lib/availability';
import { type AvatarInfo, loadAvatars } from '@/lib/avatar';
import { closedAt, formatDate } from '@/lib/collab-status';
import { loadNames } from '@/lib/queries';
import { cleanTags, itemTagsFor, type ShowcaseItem } from '@/lib/showcase';
import { rpc, supabase } from '@/lib/supabase';
import type { Collab, RestaurantProfile } from '@/lib/types';
import { VIDEO_BUCKET } from '@/lib/video-common';
import { useAuth } from '@/providers/auth-provider';

type Row = ShowcaseItem & {
  collabs: Collab;
  videos: { storage_path: string; deleted_at: string | null } | null;
};

type Restaurant = Pick<RestaurantProfile, 'name' | 'address' | 'city' | 'cuisines' | 'hours'>;

/**
 * The restaurant's Showcase, laid out like a profile: who they are at the top, tag bubbles
 * to filter by, then a grid of videos. Tap a video to watch it and manage it.
 */
export default function ShowcaseScreen() {
  const { session } = useAuth();
  const userId = session!.user.id;

  const { state, reload } = useLoad(async () => {
    const [items, restaurant, avatars] = await Promise.all([
      supabase
        .from('showcase_items')
        .select('*, collabs(*), videos(storage_path, deleted_at)')
        .eq('restaurant_id', userId)
        .eq('shown', true)
        .order('created_at', { ascending: false }),
      supabase
        .from('restaurant_profiles')
        .select('name, address, city, cuisines, hours')
        .eq('user_id', userId)
        .maybeSingle(),
      loadAvatars([userId]),
    ]);
    const rows = unwrap(items) as Row[];
    const creatorIds = [...new Set(rows.map((r) => r.collabs.creator_id))];
    const [names, creatorAvatars, platforms, creatorProfiles] = await Promise.all([
      loadNames(creatorIds),
      loadAvatars(creatorIds),
      supabase
        .from('creator_platforms')
        .select('creator_id, platform, handle, follower_count')
        .in('creator_id', creatorIds),
      supabase.from('creator_profiles').select('user_id, show_credit').in('user_id', creatorIds),
    ]);
    // Each creator's credit: name, photo and handles (biggest audience first).
    const platformRows = (unwrap(platforms) ?? []) as {
      creator_id: string;
      platform: string;
      handle: string;
      follower_count: number | null;
    }[];
    const hidden = new Set(
      ((unwrap(creatorProfiles) ?? []) as { user_id: string; show_credit: boolean }[])
        .filter((c) => c.show_credit === false)
        .map((c) => c.user_id),
    );
    const credits: Record<string, Credit & { shownToGuests: boolean }> = {};
    for (const id of creatorIds) {
      credits[id] = {
        name: names[id] ?? 'Creator',
        avatar: creatorAvatars[id] ?? null,
        platforms: platformRows
          .filter((p) => p.creator_id === id)
          .sort((a, b) => (b.follower_count ?? 0) - (a.follower_count ?? 0)),
        shownToGuests: !hidden.has(id),
      };
    }

    // One request for every video's link (they last an hour).
    const paths = rows.flatMap((r) =>
      r.videos && !r.videos.deleted_at ? [r.videos.storage_path] : [],
    );
    const urls: Record<string, string> = {};
    if (paths.length) {
      const { data } = await supabase.storage.from(VIDEO_BUCKET).createSignedUrls(paths, 60 * 60);
      for (const s of data ?? []) if (s.path && s.signedUrl) urls[s.path] = s.signedUrl;
    }

    return {
      rows,
      names,
      credits,
      urls,
      restaurant: unwrap(restaurant) as Restaurant | null,
      avatar: avatars[userId],
    };
  }, [userId]);

  return (
    <Screen>
      <LoadView state={state}>
        {(data) => <ShowcaseProfile {...data} onChanged={reload} />}
      </LoadView>
    </Screen>
  );
}

function ShowcaseProfile({
  rows,
  names,
  credits,
  urls,
  restaurant,
  avatar,
  onChanged,
}: {
  rows: Row[];
  names: Record<string, string>;
  credits: Record<string, Credit & { shownToGuests: boolean }>;
  urls: Record<string, string>;
  restaurant: Restaurant | null;
  avatar: AvatarInfo | undefined;
  onChanged: () => void;
}) {
  const [open, setOpen] = useState<Row | null>(null);

  const urlOf = (r: Row) =>
    r.videos && !r.videos.deleted_at ? (urls[r.videos.storage_path] ?? null) : null;
  const entries: ShowcaseEntry[] = rows.map((r) => ({
    id: r.collab_id,
    url: urlOf(r),
    label: `${r.collabs.comp_menu_name} with ${names[r.collabs.creator_id] ?? 'creator'}`,
    tags: [...r.item_tags, ...r.custom_tags],
    items: r.collabs.comp_items ?? [],
  }));
  const creators = new Set(rows.map((r) => r.collabs.creator_id)).size;
  const tagCount = cleanTags(entries.flatMap((e) => e.tags)).length;
  const hours = describeAvailability(restaurant?.hours);

  return (
    <>
      <ShowcaseLayout
        name={restaurant?.name ?? 'Your restaurant'}
        avatar={avatar}
        stats={[
          { value: rows.length, label: rows.length === 1 ? 'video' : 'videos' },
          { value: creators, label: creators === 1 ? 'creator' : 'creators' },
          { value: tagCount, label: tagCount === 1 ? 'tag' : 'tags' },
        ]}
        details={
          <>
            {restaurant?.cuisines.length ? (
              <ThemedText type="small">{restaurant.cuisines.join(' · ')}</ThemedText>
            ) : null}
            {restaurant?.address || restaurant?.city ? (
              <ThemedText type="small" themeColor="textSecondary">
                📍 {[restaurant.address, restaurant.city].filter(Boolean).join(', ')}
              </ThemedText>
            ) : null}
            {hours.length ? (
              <ThemedText type="small" themeColor="textSecondary">
                🕒 {hours.join(' · ')}
              </ThemedText>
            ) : null}
          </>
        }
        entries={entries}
        empty="Nothing in your Showcase yet. When a collab is approved, you'll be asked whether to add its video here."
        onOpen={(entry) => setOpen(rows.find((r) => r.collab_id === entry.id) ?? null)}
      />

      {open ? (
        <VideoDetails
          row={open}
          url={urlOf(open)}
          creatorName={names[open.collabs.creator_id] ?? 'Creator'}
          credit={credits[open.collabs.creator_id] ?? null}
          onClose={() => setOpen(null)}
          onChanged={() => {
            setOpen(null);
            onChanged();
          }}
        />
      ) : null}
    </>
  );
}

/** Full-size video with its details, tags and actions. */
function VideoDetails({
  row,
  url,
  creatorName,
  credit,
  onClose,
  onChanged,
}: {
  row: Row;
  url: string | null;
  creatorName: string;
  credit: (Credit & { shownToGuests: boolean }) | null;
  onClose: () => void;
  onChanged: () => void;
}) {
  const theme = useTheme();
  const [editing, setEditing] = useState(false);
  const [items, setItems] = useState(row.item_tags);
  const [custom, setCustom] = useState(row.custom_tags);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function save(show: boolean) {
    setBusy(true);
    setMessage(null);
    try {
      await rpc('set_showcase', {
        collab: row.collab_id,
        show,
        item_tags: show ? items : [],
        custom_tags: show ? custom : [],
      });
      onChanged();
    } catch (error) {
      setMessage(errorMessage(error));
      setBusy(false);
    }
  }

  const tags = [...row.item_tags, ...row.custom_tags];

  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <ScrollView
        style={{ backgroundColor: theme.background }}
        contentContainerStyle={styles.details}>
        <Button label="Close" variant="secondary" onPress={onClose} />
        {url ? (
          <LocalVideoPreview uri={url} />
        ) : (
          <Message>This video is no longer available.</Message>
        )}
        <ThemedText type="smallBold">
          {row.collabs.comp_menu_name} · with {creatorName}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          Approved {formatDate(closedAt(row.collabs))}
        </ThemedText>

        {editing ? (
          <>
            <ShowcaseTagsEditor
              itemOptions={cleanTags([...itemTagsFor(row.collabs), ...row.item_tags])}
              items={items}
              onItemsChange={setItems}
              custom={custom}
              onCustomChange={setCustom}
            />
            <Button
              label={busy ? 'Saving…' : 'Save tags'}
              disabled={busy}
              onPress={() => save(true)}
            />
            <Button
              label="Cancel"
              variant="secondary"
              onPress={() => {
                setItems(row.item_tags);
                setCustom(row.custom_tags);
                setEditing(false);
              }}
            />
          </>
        ) : (
          <>
            <TagList tags={tags} />
            {credit ? (
              <>
                <CreatorCredit credit={credit} />
                {!credit.shownToGuests ? (
                  <ThemedText type="small" themeColor="textSecondary">
                    {creatorName} turned off credits, so guests don&apos;t see this.
                  </ThemedText>
                ) : null}
              </>
            ) : null}
            <InThisVideo items={row.collabs.comp_items ?? []} showPrices />
            <Button label="Edit tags" variant="secondary" onPress={() => setEditing(true)} />
            <Button
              label="Open collab"
              variant="secondary"
              onPress={() => {
                onClose();
                router.push(`/collab/${row.collab_id}`);
              }}
            />
            {confirming ? (
              <>
                <ThemedText type="small" themeColor="textSecondary">
                  Remove this video from your Showcase? It will be deleted in 30 days unless you add
                  it back.
                </ThemedText>
                <Button label="Yes, remove" disabled={busy} onPress={() => save(false)} />
                <Button label="Keep it" variant="secondary" onPress={() => setConfirming(false)} />
              </>
            ) : (
              <Button
                label="Remove from Showcase"
                variant="secondary"
                onPress={() => setConfirming(true)}
              />
            )}
          </>
        )}
        {message ? <Message>{message}</Message> : null}
      </ScrollView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  details: {
    padding: Spacing.four,
    paddingTop: Spacing.six,
    gap: Spacing.three,
  },
});
