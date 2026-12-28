import { View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { useDecor } from '@/hooks/use-theme';

/**
 * A strip of Memphis confetti (triangle, squiggle, half ring, dots, bar, ring), drawn above
 * screen titles. Purely decorative: hidden from screen readers and ignores touches.
 */
export function MemphisConfetti({ height = 26 }: { height?: number }) {
  const [triangle, squiggle, halfRing, dots, bar, ring] = useDecor();
  const width = (height / 26) * 168;
  return (
    // The accessibility props live on a View: react-native-svg passes them to the DOM on web.
    <View
      aria-hidden
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ pointerEvents: 'none', alignSelf: 'flex-start' }}>
      <Svg width={width} height={height} viewBox="0 0 168 26">
        {/* Triangle */}
        <Path d="M2 23 L13 3 L24 23 Z" fill={triangle} />
        {/* Squiggle */}
        <Path
          d="M32 15 q5 -10 10 0 t10 0 t10 0"
          stroke={squiggle}
          strokeWidth={4}
          strokeLinecap="round"
          fill="none"
        />
        {/* Half ring */}
        <Path d="M72 20 a10 10 0 0 1 20 0" stroke={halfRing} strokeWidth={5} fill="none" />
        {/* Dots */}
        <Circle cx={102} cy={7} r={2.5} fill={dots} />
        <Circle cx={110} cy={7} r={2.5} fill={dots} />
        <Circle cx={102} cy={15} r={2.5} fill={dots} />
        <Circle cx={110} cy={15} r={2.5} fill={dots} />
        <Circle cx={106} cy={22} r={2.5} fill={dots} />
        {/* Tilted bar */}
        <Rect
          x={120}
          y={10}
          width={20}
          height={6}
          rx={1}
          fill={bar}
          transform="rotate(-25 130 13)"
        />
        {/* Ring */}
        <Circle cx={156} cy={13} r={7} stroke={ring} strokeWidth={4} fill="none" />
      </Svg>
    </View>
  );
}
