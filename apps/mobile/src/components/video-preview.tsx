import { useVideoPlayer, VideoView } from 'expo-video';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { supabase } from '@/lib/supabase';
import { VIDEO_BUCKET } from '@/lib/video-common';

/**
 * Plays a delivered video right on the page. The file streams from a short-lived signed
 * link, so nothing is downloaded to the device.
 */
export function VideoPreview({ storagePath }: { storagePath: string }) {
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  // Start empty; the signed link arrives a moment later.
  const player = useVideoPlayer(null);

  useEffect(() => {
    // Callers key this component by storagePath, so a new file starts with fresh state.
    let cancelled = false;
    (async () => {
      const { data, error: linkError } = await supabase.storage
        .from(VIDEO_BUCKET)
        .createSignedUrl(storagePath, 60 * 60);
      if (cancelled) return;
      if (linkError) return setError(linkError.message);
      await player.replaceAsync({ uri: data.signedUrl });
      if (!cancelled) setReady(true);
    })().catch((e: unknown) => {
      if (!cancelled) setError(e instanceof Error ? e.message : 'The video could not be loaded.');
    });
    return () => {
      cancelled = true;
    };
  }, [player, storagePath]);

  if (error) {
    return (
      <ThemedText type="small" themeColor="textSecondary">
        Couldn&apos;t load the preview: {error}
      </ThemedText>
    );
  }

  return (
    <View style={styles.frame}>
      <VideoView
        player={player}
        style={styles.video}
        nativeControls
        contentFit="contain"
        fullscreenOptions={{ enable: true }}
        playsInline
      />
      {!ready ? (
        <View style={styles.loading} pointerEvents="none">
          <ActivityIndicator color="#fff" />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    width: '100%',
    // Tall enough for phone (portrait) videos; landscape ones letterbox.
    height: 420,
    borderRadius: Spacing.two,
    overflow: 'hidden',
    backgroundColor: '#000',
    marginVertical: Spacing.one,
  },
  video: {
    width: '100%',
    height: '100%',
  },
  loading: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
