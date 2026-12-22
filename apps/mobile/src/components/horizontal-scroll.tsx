import { type ComponentRef, type ReactNode, useEffect, useRef, useState } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  type StyleProp,
  StyleSheet,
  View,
  type ViewStyle,
} from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { useTheme } from '@/hooks/use-theme';

/** How far the mouse must move before a press counts as a drag rather than a click. */
const DRAG_THRESHOLD = 5;

/**
 * A sideways-scrolling row. Phones swipe as usual. On desktop browsers, where a mouse can't
 * swipe, the row can be grabbed and dragged, and ‹ › arrows appear whenever there's more to
 * see in that direction.
 */
export function HorizontalScroll({
  children,
  contentContainerStyle,
  style,
}: {
  children: ReactNode;
  contentContainerStyle?: StyleProp<ViewStyle>;
  /** For the outer box, e.g. flex: 1 inside a row. */
  style?: StyleProp<ViewStyle>;
}) {
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const [x, setX] = useState(0);
  const [width, setWidth] = useState(0);
  const [contentWidth, setContentWidth] = useState(0);
  const web = Platform.OS === 'web';

  // Mouse drag-to-scroll, web only. A drag doesn't also count as a click on a tag inside.
  useEffect(() => {
    if (!web) return;
    const node = (
      scroll.current as unknown as { getScrollableNode?: () => HTMLElement } | null
    )?.getScrollableNode?.();
    if (!node) return;

    let startX = 0;
    let startScroll = 0;
    let down = false;
    let dragged = false;

    const onDown = (e: MouseEvent) => {
      if (e.button !== 0) return;
      down = true;
      dragged = false;
      startX = e.pageX;
      startScroll = node.scrollLeft;
    };
    const onMove = (e: MouseEvent) => {
      if (!down) return;
      const dx = e.pageX - startX;
      if (!dragged && Math.abs(dx) > DRAG_THRESHOLD) {
        dragged = true;
        node.style.cursor = 'grabbing';
        node.style.userSelect = 'none';
      }
      if (dragged) {
        node.scrollLeft = startScroll - dx;
        e.preventDefault();
      }
    };
    const onUp = () => {
      down = false;
      node.style.cursor = 'grab';
      node.style.userSelect = '';
    };
    const onClick = (e: MouseEvent) => {
      if (dragged) {
        e.stopPropagation();
        e.preventDefault();
        dragged = false;
      }
    };

    node.style.cursor = 'grab';
    node.addEventListener('mousedown', onDown);
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    node.addEventListener('click', onClick, true);
    return () => {
      node.removeEventListener('mousedown', onDown);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      node.removeEventListener('click', onClick, true);
    };
  }, [web]);

  const canLeft = web && x > 1;
  const canRight = web && x + width < contentWidth - 1;

  function step(direction: -1 | 1) {
    const target = Math.max(0, Math.min(contentWidth - width, x + direction * width * 0.8));
    scroll.current?.scrollTo({ x: target, animated: true });
  }

  return (
    <View style={[styles.wrap, style]}>
      <ScrollView
        ref={scroll}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={contentContainerStyle}
        onScroll={(e) => setX(e.nativeEvent.contentOffset.x)}
        scrollEventThrottle={16}
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        onContentSizeChange={(w) => setContentWidth(w)}>
        {children}
      </ScrollView>
      {canLeft ? <Arrow side="left" onPress={() => step(-1)} /> : null}
      {canRight ? <Arrow side="right" onPress={() => step(1)} /> : null}
    </View>
  );
}

function Arrow({ side, onPress }: { side: 'left' | 'right'; onPress: () => void }) {
  const theme = useTheme();
  return (
    <View
      style={[styles.arrowZone, side === 'left' ? styles.left : styles.right]}
      pointerEvents="box-none">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={side === 'left' ? 'Scroll left' : 'Scroll right'}
        onPress={onPress}
        style={({ hovered, pressed }) => [
          styles.arrow,
          {
            backgroundColor: theme.background,
            borderColor: theme.backgroundSelected,
          },
          (hovered || pressed) && { backgroundColor: theme.backgroundSelected },
        ]}>
        <ThemedText type="smallBold" style={styles.arrowText}>
          {side === 'left' ? '‹' : '›'}
        </ThemedText>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'relative',
  },
  arrowZone: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    justifyContent: 'center',
  },
  left: {
    left: 0,
  },
  right: {
    right: 0,
  },
  arrow: {
    width: 32,
    height: 32,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
  },
  arrowText: {
    fontSize: 20,
    lineHeight: 22,
  },
});
