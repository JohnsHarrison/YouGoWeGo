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
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    // Callers key this component by storagePath, so a new file starts with fresh state.
    let cancelled = false;
    supabase.storage
      .from(VIDEO_BUCKET)
      .createSignedUrl(storagePath, 60 * 60)
      .then(({ data, error: linkError }) => {
        if (cancelled) return;
        if (linkError) setError(linkError.message);
        else setUrl(data.signedUrl);
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(e instanceof Error ? e.message : 'The video could not be loaded.');
      });
    return () => {
      cancelled = true;
    };
  }, [storagePath]);

  if (error) {
    return (
      <ThemedText type="small" themeColor="textSecondary">
        Couldn&apos;t load the preview: {error}
      </ThemedText>
    );
  }

  if (!url) {
    return (
      <View style={[styles.frame, styles.loading]}>
        <ActivityIndicator color="#fff" />
      </View>
    );
  }

  return <LocalVideoPreview uri={url} />;
}

/**
 * Plays the video at `uri` (a file on the device or a link). It waits for the viewer to
 * press play. Callers key this by uri, so a different file starts a fresh player.
 */
export function LocalVideoPreview({ uri }: { uri: string }) {
  // Built with its source rather than swapping one in later: on the web, swapping in a
  // source starts playback on its own.
  const player = useVideoPlayer(uri, (p) => p.pause());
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
    alignItems: 'center',
    justifyContent: 'center',
  },
});
