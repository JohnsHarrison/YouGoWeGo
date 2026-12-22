import { Image } from 'expo-image';
import { useState } from 'react';
import {
  ActivityIndicator,
  Dimensions,
  type GestureResponderEvent,
  Modal,
  PanResponder,
  type PanResponderGestureState,
  StyleSheet,
  View,
} from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { Button } from '@/components/button';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { PickedPhoto } from '@/lib/avatar';

const MAX_ZOOM = 4;
const ZOOM_STEP = 1.25;

type Rect = { originX: number; originY: number; width: number; height: number };

/**
 * Full-screen cropper for a profile photo. The photo always fills the square; the circle
 * shows exactly what the profile picture will look like. Drag to move; pinch (phones) or
 * the zoom buttons to zoom.
 */
export function AvatarCropper({
  photo,
  onCancel,
  onDone,
}: {
  photo: PickedPhoto;
  onCancel: () => void;
  /** Gets the chosen square in the photo's own pixels. */
  onDone: (rect: Rect) => Promise<void>;
}) {
  const theme = useTheme();
  const [size] = useState(() => Math.min(Dimensions.get('window').width - Spacing.four * 2, 320));
  const base = size / Math.min(photo.width, photo.height);

  // tx/ty: how far the photo's center sits from the circle's center, in screen points.
  const [view, setView] = useState({ tx: 0, ty: 0, zoom: 1 });
  const [busy, setBusy] = useState(false);

  const gestures = useCropGestures(photo, size, base, setView);

  async function done() {
    const scale = base * view.zoom;
    const side = size / scale;
    const centerX = photo.width / 2 - view.tx / scale;
    const centerY = photo.height / 2 - view.ty / scale;
    const width = Math.min(Math.round(side), photo.width, photo.height);
    const originX = Math.min(Math.max(Math.round(centerX - side / 2), 0), photo.width - width);
    const originY = Math.min(Math.max(Math.round(centerY - side / 2), 0), photo.height - width);
    setBusy(true);
    try {
      await onDone({ originX, originY, width, height: width });
    } finally {
      setBusy(false);
    }
  }

  const scale = base * view.zoom;
  const shownW = photo.width * scale;
  const shownH = photo.height * scale;
  const r = size / 2;
  // A dark square with a round hole: what's inside the hole is the profile picture.
  const mask = `M0 0H${size}V${size}H0Z M0 ${r}a${r} ${r} 0 1 0 ${size} 0a${r} ${r} 0 1 0 ${-size} 0Z`;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.backdrop}>
        <View style={[styles.sheet, { backgroundColor: theme.background }]}>
          <ThemedText type="smallBold">Move and zoom your photo</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            What&apos;s inside the circle is your profile picture.
          </ThemedText>

          <View
            style={[styles.frame, { width: size, height: size }]}
            {...gestures.panHandlers}>
            <View pointerEvents="none" style={StyleSheet.absoluteFill}>
              <Image
                source={{ uri: photo.uri }}
                contentFit="fill"
                style={{
                  position: 'absolute',
                  width: shownW,
                  height: shownH,
                  left: r + view.tx - shownW / 2,
                  top: r + view.ty - shownH / 2,
                }}
              />
              <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
                <Path d={mask} fill="rgba(0,0,0,0.6)" fillRule="evenodd" />
                <Circle cx={r} cy={r} r={r - 1} stroke="#FFFFFF" strokeWidth={2} fill="none" />
              </Svg>
            </View>
          </View>

          <View style={styles.zoomRow}>
            <View style={styles.zoomButton}>
              <Button
                label="−  Zoom out"
                variant="secondary"
                disabled={view.zoom <= 1 || busy}
                onPress={() => gestures.zoomBy(1 / ZOOM_STEP)}
              />
            </View>
            <View style={styles.zoomButton}>
              <Button
                label="+  Zoom in"
                variant="secondary"
                disabled={view.zoom >= MAX_ZOOM || busy}
                onPress={() => gestures.zoomBy(ZOOM_STEP)}
              />
            </View>
          </View>

          {busy ? (
            <ActivityIndicator />
          ) : (
            <>
              <Button label="Use photo" onPress={done} />
              <Button label="Cancel" variant="secondary" onPress={onCancel} />
            </>
          )}
        </View>
      </View>
    </Modal>
  );
}

type CropView = { tx: number; ty: number; zoom: number };

/**
 * Drag to move, pinch to zoom. Keeps its working numbers in a closure, outside React, and
 * reports each new position through setView.
 */
function createCropGestures(
  photo: PickedPhoto,
  size: number,
  base: number,
  setView: (view: CropView) => void,
) {
  let view: CropView = { tx: 0, ty: 0, zoom: 1 };
  let start = { ...view, dx: 0, dy: 0 };
  let pinchFrom: number | null = null;

  /** Keeps the photo covering the whole square. */
  function apply(next: CropView) {
    const zoom = Math.min(Math.max(next.zoom, 1), MAX_ZOOM);
    const scale = base * zoom;
    const maxX = (photo.width * scale - size) / 2;
    const maxY = (photo.height * scale - size) / 2;
    view = {
      tx: Math.min(Math.max(next.tx, -maxX), maxX),
      ty: Math.min(Math.max(next.ty, -maxY), maxY),
      zoom,
    };
    setView(view);
  }

  /** Zooms around the circle's center, so the same spot stays in the middle. */
  function zoomTo(zoom: number, from: CropView) {
    const z = Math.min(Math.max(zoom, 1), MAX_ZOOM);
    apply({ tx: (from.tx * z) / from.zoom, ty: (from.ty * z) / from.zoom, zoom: z });
  }

  function rebase(g: PanResponderGestureState) {
    start = { ...view, dx: g.dx, dy: g.dy };
  }

  function touchDistance(e: GestureResponderEvent) {
    const touches = e.nativeEvent.touches;
    if (!touches || touches.length < 2) return null;
    const [a, b] = touches;
    return Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY);
  }

  const responder = PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderGrant: (_e, g) => {
      pinchFrom = null;
      rebase(g);
    },
    onPanResponderMove: (e, g) => {
      const distance = touchDistance(e);
      if (distance) {
        if (pinchFrom === null) {
          pinchFrom = distance;
          rebase(g);
        }
        zoomTo((start.zoom * distance) / pinchFrom, start);
        return;
      }
      if (pinchFrom !== null) {
        // Went from two fingers back to one: carry on dragging from here.
        pinchFrom = null;
        rebase(g);
        return;
      }
      apply({ tx: start.tx + g.dx - start.dx, ty: start.ty + g.dy - start.dy, zoom: start.zoom });
    },
  });

  return {
    panHandlers: responder.panHandlers,
    zoomBy: (factor: number) => zoomTo(view.zoom * factor, view),
  };
}

function useCropGestures(
  photo: PickedPhoto,
  size: number,
  base: number,
  setView: (view: CropView) => void,
) {
  const [gestures] = useState(() => createCropGestures(photo, size, base, setView));
  return gestures;
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.three,
  },
  sheet: {
    borderRadius: Spacing.four,
    padding: Spacing.four,
    gap: Spacing.three,
    alignItems: 'stretch',
    maxWidth: 420,
    width: '100%',
  },
  frame: {
    alignSelf: 'center',
    overflow: 'hidden',
    backgroundColor: '#000',
    cursor: 'grab',
    touchAction: 'none',
    userSelect: 'none',
  },
  zoomRow: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  zoomButton: {
    flex: 1,
  },
});
