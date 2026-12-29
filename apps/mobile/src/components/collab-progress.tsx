import { useEffect, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Platform,
  StyleSheet,
  View,
  type ViewStyle,
} from 'react-native';
import Svg, { Polygon } from 'react-native-svg';

import { Avatar } from '@/components/avatar';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { AvatarInfo } from '@/lib/avatar';
import { todayIso } from '@/lib/collab-status';
import type { Collab } from '@/lib/types';

const STEPS = ['Offer', 'Visit', 'Video', 'Review', 'Done'] as const;
const COLUMN = 64;
const BUBBLE = 36;
const TRACK = 10;
/** One stripe plus its gap, in pixels; the stripes slide by this much per loop. */
const STRIPE = 16;
/** Wide enough to cover the bar on any screen. */
const STRIPES_WIDTH = 1600;

type Party = 'creator' | 'restaurant';

/**
 * Where a collab is: the step it's on, whose turn it is, and whether it finished, stopped
 * early (declined, cancelled, no-show, expired, closed) or is still going.
 */
function progressOf(collab: Collab): {
  step: number;
  turn: Party | null;
  outcome: 'active' | 'done' | 'stopped' | 'neutral';
} {
  // Ended by someone (migration 0044): stop where it was, grey when nobody's at fault.
  const ended = (fallback: number) => {
    const step = collab.stopped_step ?? fallback;
    return { step, turn: null, outcome: collab.no_fault ? 'neutral' : 'stopped' } as const;
  };
  switch (collab.status) {
    case 'offered':
      return { step: 0, turn: 'creator', outcome: 'active' };
    case 'booked':
      // The creator goes in on the visit day; after that the restaurant confirms it.
      return {
        step: 1,
        turn: collab.visit_date && collab.visit_date <= todayIso() ? 'restaurant' : 'creator',
        outcome: 'active',
      };
    case 'visited':
    case 'revision_requested':
      return { step: 2, turn: 'creator', outcome: 'active' };
    case 'delivered':
      return { step: 3, turn: 'restaurant', outcome: 'active' };
    case 'approved':
      return { step: 4, turn: null, outcome: 'done' };
    // The restaurant declined the revised video: they never agreed on a final one.
    case 'closed':
      return { step: 3, turn: null, outcome: 'stopped' };
    case 'declined':
      return { step: 0, turn: null, outcome: 'neutral' };
    case 'cancelled':
      return ended(collab.visited_at ? 2 : collab.accepted_at ? 1 : 0);
    case 'no_show':
      return { step: 1, turn: null, outcome: 'stopped' };
    case 'expired':
      // An offer nobody answered is nobody's fault; a missing video is.
      return collab.accepted_at
        ? { step: 2, turn: null, outcome: 'stopped' }
        : { step: 0, turn: null, outcome: 'neutral' };
  }
}

/**
 * The collab's steps as bubbles on a bar. Finished steps get a check, the current step
 * shows the picture of whoever needs to act, and the filled part of the bar is a glossy
 * striped band whose stripes slide along while the collab is in progress.
 */
export function CollabProgress({
  collab,
  avatars,
  names,
}: {
  collab: Collab;
  avatars: Record<string, AvatarInfo>;
  names: Record<string, string>;
}) {
  const theme = useTheme();
  const { step, turn, outcome } = progressOf(collab);
  const fillColor =
    outcome === 'done'
      ? theme.success
      : outcome === 'stopped'
        ? theme.danger
        : outcome === 'neutral'
          ? theme.textSecondary
          : theme.accent;
  const halted = outcome === 'stopped' || outcome === 'neutral';
  const turnId = turn === 'creator' ? collab.creator_id : turn === 'restaurant' ? collab.restaurant_id : null;

  // The bar grows to the current step when the page opens.
  const fraction = step / (STEPS.length - 1);
  const [grow] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(grow, {
      toValue: fraction,
      duration: 700,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [grow, fraction]);

  const summary =
    outcome === 'done'
      ? 'Collab complete.'
      : halted
        ? collab.status === 'closed'
          ? 'Stopped at Review: no final video was agreed.'
          : `Stopped at ${STEPS[step]}.`
        : `Step ${step + 1} of ${STEPS.length}, ${STEPS[step]}${turnId ? `: ${names[turnId]}'s turn` : ''}.`;

  return (
    <View
      style={styles.wrapper}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={`Collab progress. ${summary}`}
      accessibilityValue={{ min: 0, max: STEPS.length - 1, now: step }}>
      <View style={styles.row}>
        <View style={[styles.track, { backgroundColor: theme.backgroundSelected }]}>
          <Animated.View
            style={[
              styles.fill,
              {
                backgroundColor: fillColor,
                width: grow.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }),
              },
            ]}>
            <Stripes moving={outcome === 'active'} />
            {/* Glossy top half. */}
            <View style={styles.gloss} />
          </Animated.View>
        </View>

        {STEPS.map((label, i) => {
          const isCurrent = i === step;
          const finished = i < step || (outcome === 'done' && i === step);
          return (
            <View key={label} style={styles.column}>
              <View style={styles.bubbleSlot}>
                {isCurrent && outcome === 'active' && turnId ? (
                  <View style={[styles.ring, { borderColor: fillColor, backgroundColor: theme.background }]}>
                    <Avatar
                      info={avatars[turnId]}
                      kind={turn!}
                      size={BUBBLE}
                      name={names[turnId]}
                    />
                  </View>
                ) : (
                  <View
                    style={[
                      styles.bubble,
                      finished || (isCurrent && halted)
                        ? { backgroundColor: fillColor }
                        : {
                            backgroundColor: theme.background,
                            borderColor: theme.backgroundSelected,
                            borderWidth: 3,
                          },
                    ]}>
                    {finished ? <ThemedText style={styles.mark}>✓</ThemedText> : null}
                    {isCurrent && halted ? (
                      <ThemedText style={styles.mark}>✕</ThemedText>
                    ) : null}
                  </View>
                )}
              </View>
              <ThemedText
                type={isCurrent ? 'smallBold' : 'small'}
                themeColor={i <= step ? 'text' : 'textSecondary'}
                style={styles.label}
                numberOfLines={1}>
                {label}
              </ThemedText>
            </View>
          );
        })}
      </View>
    </View>
  );
}

/** Light diagonal stripes over the fill, sliding to the right while `moving`. */
function Stripes({ moving }: { moving: boolean }) {
  const [shift] = useState(() => new Animated.Value(0));
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled().then((on) => {
      if (active) setReduceMotion(on);
    });
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => {
      active = false;
      sub.remove();
    };
  }, []);

  const animate = moving && !reduceMotion;

  useEffect(() => {
    // The web uses a CSS animation instead (below).
    if (!animate || Platform.OS === 'web') return;
    const loop = Animated.loop(
      Animated.timing(shift, {
        toValue: 1,
        duration: 700,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [animate, shift]);

  const points = [];
  for (let x = -STRIPE; x < STRIPES_WIDTH; x += STRIPE) {
    // A parallelogram leaning right: half the period is stripe, half is gap.
    points.push(`${x},${TRACK} ${x + TRACK},0 ${x + TRACK + STRIPE / 2},0 ${x + STRIPE / 2},${TRACK}`);
  }
  const svg = (
    <Svg width={STRIPES_WIDTH} height={TRACK}>
      {points.map((p) => (
        <Polygon key={p} points={p} fill="rgba(255,255,255,0.28)" />
      ))}
    </Svg>
  );

  if (Platform.OS === 'web') {
    // In the browser, a CSS animation slides the stripes left to right. It runs on its
    // own, without re-rendering every frame. (React Native for Web turns these style
    // props into a @keyframes rule.)
    return (
      <View pointerEvents="none" style={[styles.stripes, animate ? webStyles.slide : null]}>
        {svg}
      </View>
    );
  }

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.stripes,
        {
          transform: [
            { translateX: shift.interpolate({ inputRange: [0, 1], outputRange: [-STRIPE, 0] }) },
          ],
        },
      ]}>
      {svg}
    </Animated.View>
  );
}

/**
 * Web only: slide one stripe's width to the right, over and over. These are React Native
 * for Web style props, which only become CSS (@keyframes) through StyleSheet.create, so
 * they live here rather than inline. React Native's own types don't list them.
 */
const webStyles = StyleSheet.create({
  slide: {
    animationKeyframes: [
      {
        '0%': { transform: `translateX(-${STRIPE}px)` },
        '100%': { transform: 'translateX(0px)' },
      },
    ],
    animationDuration: '700ms',
    animationTimingFunction: 'linear',
    animationIterationCount: 'infinite',
  } as ViewStyle,
});

const styles = StyleSheet.create({
  wrapper: {
    paddingVertical: Spacing.two,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  // Runs from the middle of the first bubble to the middle of the last.
  track: {
    position: 'absolute',
    left: COLUMN / 2,
    right: COLUMN / 2,
    top: (BUBBLE + 6 - TRACK) / 2,
    height: TRACK,
    borderRadius: TRACK / 2,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: TRACK / 2,
    overflow: 'hidden',
  },
  stripes: {
    position: 'absolute',
    top: 0,
    left: 0,
  },
  gloss: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: TRACK / 2,
    backgroundColor: 'rgba(255,255,255,0.22)',
  },
  column: {
    width: COLUMN,
    alignItems: 'center',
    gap: Spacing.one,
  },
  bubbleSlot: {
    height: BUBBLE + 6,
    justifyContent: 'center',
    alignItems: 'center',
  },
  bubble: {
    width: BUBBLE - 8,
    height: BUBBLE - 8,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ring: {
    borderWidth: 3,
    borderRadius: 999,
  },
  mark: {
    color: '#fff',
    fontSize: 14,
    lineHeight: 18,
    fontWeight: 800,
  },
  label: {
    textAlign: 'center',
  },
});
