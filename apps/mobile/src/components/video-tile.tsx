import { useVideoPlayer, VideoView } from 'expo-video';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';

/**
 * A still preview of a video for grids: its first frame, muted, paused, no controls.
 * Taps go to whatever wraps it.
 */
export function VideoTile({ url }: { url: string }) {
  const player = useVideoPlayer(url, (p) => {
    p.muted = true;
    p.pause();
  });
  return (
    <View style={styles.fill} pointerEvents="none">
      <VideoView
        player={player}
        style={styles.fill}
        nativeControls={false}
        contentFit="cover"
        playsInline
      />
      <View style={styles.badge}>
        <ThemedText type="small" style={styles.play}>
          ▶
        </ThemedText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: {
    ...StyleSheet.absoluteFill,
  },
  badge: {
    position: 'absolute',
    right: 6,
    top: 6,
    backgroundColor: 'rgba(0,0,0,0.45)',
    borderRadius: 999,
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  play: {
    color: '#fff',
    fontSize: 11,
    lineHeight: 14,
  },
});
