import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Message } from '@/components/message';
import { Section } from '@/components/section';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { errorMessage } from '@/hooks/use-load';
import { useTheme } from '@/hooks/use-theme';
import { rpc } from '@/lib/supabase';

/** One of the creator's videos that a restaurant has in its Showcase right now. */
export type ShowcasedVideo = {
  collabId: string;
  restaurantName: string;
  menuName: string | null;
  /** null until the creator chooses. */
  credit: boolean | null;
};

/**
 * On the creator's home screen: each restaurant that featured their video in its Showcase.
 * New ones ask whether to credit them ("Made with" their name and handles); after that the
 * choice can be flipped at any time.
 */
export function ShowcaseCredits({
  videos,
  onChanged,
}: {
  videos: ShowcasedVideo[];
  onChanged: () => void;
}) {
  if (videos.length === 0) return null;
  const undecided = videos.filter((v) => v.credit === null);
  const decided = videos.filter((v) => v.credit !== null);

  return (
    <Section title="Your videos on Showcases">
      {undecided.map((v) => (
        <CreditCard key={v.collabId} video={v} onChanged={onChanged} />
      ))}
      {decided.map((v) => (
        <CreditCard key={v.collabId} video={v} onChanged={onChanged} />
      ))}
    </Section>
  );
}

function CreditCard({ video, onChanged }: { video: ShowcasedVideo; onChanged: () => void }) {
  const theme = useTheme();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const isNew = video.credit === null;

  async function choose(credit: boolean) {
    setBusy(true);
    setMessage(null);
    try {
      await rpc('set_showcase_credit', { collab: video.collabId, credit });
      onChanged();
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  const what = video.menuName ? `your "${video.menuName}" video` : 'your video';

  return (
    <Card style={isNew && { borderColor: theme.accent, borderWidth: 2 }}>
      {isNew ? (
        <ThemedText type="smallBold" style={{ color: theme.accent }}>
          New
        </ThemedText>
      ) : null}
      <ThemedText type="smallBold">
        {video.restaurantName} featured {what} in their Showcase.
      </ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {isNew
          ? 'Do you want guests to see "Made with" your name, photo and social handles with it, so they can follow you?'
          : video.credit
            ? 'You’re credited: guests see your name, photo and handles with this video.'
            : 'You’re not credited: guests don’t see who made this video.'}
      </ThemedText>
      {message ? <Message>{message}</Message> : null}
      <View style={styles.buttons}>
        {isNew ? (
          <>
            <Button label="Credit me" disabled={busy} onPress={() => choose(true)} />
            <Button
              label="Don’t credit me"
              variant="secondary"
              disabled={busy}
              onPress={() => choose(false)}
            />
          </>
        ) : (
          <Button
            label={video.credit ? 'Remove my credit' : 'Credit me'}
            variant="secondary"
            disabled={busy}
            onPress={() => choose(!video.credit)}
          />
        )}
        <Button
          label="View collab"
          variant="secondary"
          onPress={() => router.push(`/collab/${video.collabId}`)}
        />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  buttons: {
    gap: Spacing.two,
  },
});
