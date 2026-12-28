import { Image } from 'expo-image';
import { View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';

import { AVATAR_BACKGROUNDS, AVATAR_FOREGROUNDS } from '@/lib/avatar';
import { menuPhotoUrl } from '@/lib/menu-photos';

/**
 * A dish's photo or, when it has none, a generic burger and drink in random colors, like the
 * generic profile pictures. The colors come from the dish's name, so a dish keeps the same
 * colors on the Menu, in comp lists and in offers.
 */
export function DishPicture({
  name,
  photoPath,
  width,
  height = width,
  borderRadius = 0,
}: {
  name: string;
  photoPath: string | null | undefined;
  width: number;
  height?: number;
  borderRadius?: number;
}) {
  if (photoPath) {
    return (
      <Image
        source={{ uri: menuPhotoUrl(photoPath) }}
        style={{ width, height, borderRadius }}
        contentFit="cover"
        transition={150}
        accessibilityLabel={`Photo of ${name}`}
      />
    );
  }
  const hash = hashName(name);
  const bg = AVATAR_BACKGROUNDS[hash % AVATAR_BACKGROUNDS.length];
  const fg = AVATAR_FOREGROUNDS[Math.floor(hash / 16) % AVATAR_FOREGROUNDS.length];
  const icon = Math.min(width, height) * 0.72;
  return (
    // Decorative: the dish's name is always written next to it.
    <View
      aria-hidden
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        width,
        height,
        borderRadius,
        backgroundColor: bg,
        alignItems: 'center',
        justifyContent: 'center',
      }}>
      <Svg width={icon} height={icon} viewBox="0 0 100 100">
        <BurgerAndDrink color={fg} gap={bg} />
      </Svg>
    </View>
  );
}

/** A burger with a cup and straw in front of it. `gap` outlines the cup to set it apart. */
function BurgerAndDrink({ color, gap }: { color: string; gap: string }) {
  return (
    <>
      {/* Burger: top bun, patty, bottom bun. Its right side runs behind the cup. */}
      <Path d="M6 66 C6 53 21 44 38 44 C49 44 57 47 62 50 V66 Z" fill={color} />
      <Rect x={4} y={69} width={60} height={7} rx={3.5} fill={color} />
      <Rect x={6} y={79} width={58} height={10} rx={2} fill={color} />
      {/* Straw, then the cup and lid. */}
      <Path
        d="M51 7 L66 14 L72 33"
        fill="none"
        stroke={color}
        strokeWidth={4}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M57 41 H94 L89 93 H62 Z"
        fill={color}
        stroke={gap}
        strokeWidth={3}
        strokeLinejoin="round"
      />
      <Rect x={53} y={32} width={44} height={7} rx={3} fill={color} stroke={gap} strokeWidth={2} />
    </>
  );
}

/** A small stable number from a dish name, ignoring case and outer spaces. */
function hashName(name: string) {
  let h = 0;
  for (const ch of name.trim().toLowerCase()) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h;
}
