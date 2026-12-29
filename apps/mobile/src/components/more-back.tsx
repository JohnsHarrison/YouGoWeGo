import type { Href } from 'expo-router';

import { Button } from '@/components/button';
import { goBack } from '@/lib/navigation';
import { useTabBarPlacement } from '@/lib/tab-bar';

/**
 * Back to More, on pages opened from it. Wide web screens show these pages in the top bar
 * instead, so they don't need it.
 */
export function MoreBack() {
  const placement = useTabBarPlacement();
  if (placement === 'top') return null;
  return <Button label="‹ More" variant="secondary" onPress={() => goBack('/more' as Href)} />;
}
