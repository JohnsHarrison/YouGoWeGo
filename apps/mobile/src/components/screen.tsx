import { type ComponentRef, type ReactNode, useEffect, useRef, useState } from 'react';
import { Keyboard, Platform, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MemphisConfetti } from '@/components/memphis-confetti';
import { PalettePicker } from '@/components/palette-picker';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { BottomTabInset, MaxContentWidth, Spacing } from '@/constants/theme';
import { usePlain, useTheme } from '@/hooks/use-theme';
import { useTabBarPlacement, WEB_BOTTOM_BAR_HEIGHT } from '@/lib/tab-bar';

type ScrollViewRef = ComponentRef<typeof ScrollView>;

type ScreenProps = {
  title?: string;
  subtitle?: string;
  /**
   * tab: inside the tab bar. stack: under a stack header. plain: no header or tabs.
   */
  variant?: 'tab' | 'stack' | 'plain';
  children?: ReactNode;
};

/** Shared shell for screens: scrolling, safe areas, and an optional title block. */
export function Screen({ title, subtitle, variant = 'tab', children }: ScreenProps) {
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  const plain = usePlain();
  const scrollRef = useRef<ScrollViewRef>(null);
  const scrollY = useRef(0);
  const keyboardHeight = useAndroidKeyboardAvoidance(scrollRef, scrollY);
  const placement = useTabBarPlacement();

  let paddingTop = insets.top + Spacing.four;
  let paddingBottom = insets.bottom + Spacing.four;
  if (variant === 'stack') {
    paddingTop = Spacing.four;
    // iOS insets the scroll view itself (header + home indicator) via contentInsetAdjustmentBehavior.
    if (Platform.OS === 'ios') paddingBottom = Spacing.four;
  }
  if (variant === 'tab') {
    // On wide web screens the tab bar floats over the top of the page; on phone-sized ones
    // it sits along the bottom.
    if (placement === 'top') paddingTop = Spacing.six + Spacing.four;
    paddingBottom =
      placement === 'bottom'
        ? insets.bottom + WEB_BOTTOM_BAR_HEIGHT + Spacing.four
        : insets.bottom + BottomTabInset + Spacing.three;
  }
  // Android: leave room under the content so a field near the bottom can scroll above the keyboard.
  if (keyboardHeight > 0) paddingBottom = Math.max(paddingBottom, keyboardHeight + Spacing.four);

  return (
    <ScrollView
      ref={scrollRef}
      style={[styles.scrollView, { backgroundColor: theme.background }]}
      contentContainerStyle={{ paddingTop, paddingBottom }}
      // SDK 58: Stack headers are transparent on iOS 26+, so let iOS inset content below them.
      contentInsetAdjustmentBehavior={variant === 'stack' ? 'automatic' : 'never'}
      // iOS: inset for the keyboard and scroll the focused field into view.
      automaticallyAdjustKeyboardInsets
      keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
      onScroll={(e) => {
        scrollY.current = e.nativeEvent.contentOffset.y;
      }}
      scrollEventThrottle={16}
      keyboardShouldPersistTaps="handled">
      <ThemedView style={styles.content}>
        {/* The title block on the left; the palette dropdown at the top right of every screen. */}
        <View style={styles.topRow}>
          <ThemedView style={styles.header}>
            {title && !plain ? <MemphisConfetti /> : null}
            {title ? <ThemedText type="subtitle">{title}</ThemedText> : null}
            {subtitle ? <ThemedText themeColor="textSecondary">{subtitle}</ThemedText> : null}
          </ThemedView>
          <PalettePicker />
        </View>
        {children}
      </ThemedView>
    </ScrollView>
  );
}

/**
 * Android draws edge-to-edge, so the keyboard covers the screen instead of resizing it.
 * Returns the keyboard height (for extra bottom padding) and scrolls the focused field so
 * it sits just above the keyboard. iOS handles this with automaticallyAdjustKeyboardInsets.
 */
function useAndroidKeyboardAvoidance(
  scrollRef: React.RefObject<ScrollViewRef | null>,
  scrollY: React.RefObject<number>,
) {
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const show = Keyboard.addListener('keyboardDidShow', (event) => {
      setKeyboardHeight(event.endCoordinates.height);
      // Wait a frame or two for the extra padding to lay out, then reveal the field.
      clearTimeout(timer);
      timer = setTimeout(() => {
        const input = TextInput.State.currentlyFocusedInput();
        input?.measureInWindow((_x, y, _width, height) => {
          const keyboardTop = event.endCoordinates.screenY;
          const hiddenBy = y + height + Spacing.four - keyboardTop;
          if (hiddenBy > 0) {
            scrollRef.current?.scrollTo({ y: scrollY.current + hiddenBy, animated: true });
          }
        });
      }, 50);
    });
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboardHeight(0));

    return () => {
      clearTimeout(timer);
      show.remove();
      hide.remove();
    };
  }, [scrollRef, scrollY]);

  return keyboardHeight;
}

const styles = StyleSheet.create({
  scrollView: {
    flex: 1,
  },
  content: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: Spacing.four,
    gap: Spacing.four,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.three,
    // Above the content below, so the open dropdown covers it.
    zIndex: 10,
  },
  header: {
    flex: 1,
    gap: Spacing.one,
  },
});
