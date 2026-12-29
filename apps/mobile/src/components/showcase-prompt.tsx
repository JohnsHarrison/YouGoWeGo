import { type Href, router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { LoadView } from '@/components/load-view';
import { Message } from '@/components/message';
import { Section } from '@/components/section';
import { ShowcaseTagsEditor } from '@/components/showcase-tags-editor';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { errorMessage, unwrap, useLoad } from '@/hooks/use-load';
import { itemTagsFor, type ShowcaseItem } from '@/lib/showcase';
import { rpc, supabase } from '@/lib/supabase';
import type { Collab, UserRole } from '@/lib/types';

/**
 * On an approved collab, asks the restaurant whether to add it to its Showcase, then lets
 * it pick tags. Afterwards shows whether it's in the showcase, with a way to change that.
 */
export function ShowcasePrompt({
  collab,
  role,
  hasVideo,
}: {
  collab: Collab;
  role: UserRole;
  /** False once the video file has been deleted (30 days after delivery). */
  hasVideo: boolean;
}) {
  const relevant = role === 'restaurant' && collab.status === 'approved';
  const { state, reload } = useLoad(async () => {
    if (!relevant) return null;
    return unwrap(
      await supabase.from('showcase_items').select('*').eq('collab_id', collab.id).maybeSingle(),
    ) as ShowcaseItem | null;
  }, [collab.id, relevant]);

  if (!relevant) return null;

  return (
    <LoadView state={state}>
      {(item) => <Body collab={collab} item={item} hasVideo={hasVideo} onChanged={reload} />}
    </LoadView>
  );
}

function Body({
  collab,
  item,
  hasVideo,
  onChanged,
}: {
  collab: Collab;
  item: ShowcaseItem | null;
  hasVideo: boolean;
  onChanged: () => void;
}) {
  const itemOptions = itemTagsFor(collab);
  const [editing, setEditing] = useState(false);
  const [items, setItems] = useState<string[]>(item?.shown ? item.item_tags : itemOptions);
  const [custom, setCustom] = useState<string[]>(item?.shown ? item.custom_tags : []);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function save(show: boolean) {
    setBusy(true);
    setMessage(null);
    try {
      await rpc('set_showcase', {
        collab: collab.id,
        show,
        item_tags: show ? items : [],
        custom_tags: show ? custom : [],
      });
      setEditing(false);
      onChanged();
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  let content;
  if (editing) {
    content = (
      <>
        <ThemedText type="smallBold">Tag this video</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          Tags help people find it in your Showcase. The items from this collab are already on.
        </ThemedText>
        <ShowcaseTagsEditor
          itemOptions={itemOptions}
          items={items}
          onItemsChange={setItems}
          custom={custom}
          onCustomChange={setCustom}
        />
        <Button
          label={busy ? 'Saving…' : item?.shown ? 'Save tags' : 'Add to Showcase'}
          disabled={busy}
          onPress={() => save(true)}
        />
        <Button label="Cancel" variant="secondary" onPress={() => setEditing(false)} />
      </>
    );
  } else if (item?.shown) {
    const tags = [...item.item_tags, ...item.custom_tags];
    content = (
      <>
        <ThemedText type="smallBold">✓ In your Showcase</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {tags.length ? tags.join(' · ') : 'No tags'}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          The video is kept for as long as it&apos;s in your Showcase.
        </ThemedText>
        <View style={styles.row}>
          <View style={styles.flex}>
            <Button label="Edit tags" variant="secondary" onPress={() => setEditing(true)} />
          </View>
          <View style={styles.flex}>
            <Button
              label="Remove"
              variant="secondary"
              disabled={busy}
              onPress={() => save(false)}
            />
          </View>
        </View>
        <Button
          label="Go to Showcase"
          variant="secondary"
          onPress={() => router.push('/more/showcase' as Href)}
        />
      </>
    );
  } else if (!hasVideo) {
    content = (
      <ThemedText type="small" themeColor="textSecondary">
        This collab&apos;s video was deleted after 30 days, so it can&apos;t be added to your
        Showcase.
      </ThemedText>
    );
  } else {
    content = (
      <>
        <ThemedText type="smallBold">
          {item ? 'Not in your Showcase' : 'Add this collab to your Showcase?'}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          Your Showcase features the collab videos you&apos;re proudest of. Showcased videos are
          kept instead of being deleted after 30 days.
        </ThemedText>
        <View style={styles.row}>
          <View style={styles.flex}>
            <Button label="Add to Showcase" onPress={() => setEditing(true)} />
          </View>
          {!item ? (
            <View style={styles.flex}>
              <Button
                label="Not now"
                variant="secondary"
                disabled={busy}
                onPress={() => save(false)}
              />
            </View>
          ) : null}
        </View>
      </>
    );
  }

  return (
    <Section title="Showcase">
      <Card>
        {content}
        {message ? <Message>{message}</Message> : null}
      </Card>
    </Section>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  flex: {
    flex: 1,
  },
});
