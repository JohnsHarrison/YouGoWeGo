import { type ReactNode } from 'react';

import { ThemedText } from '@/components/themed-text';

/** Muted line of text for loading, empty and error states. */
export function Message({ children }: { children: ReactNode }) {
  return <ThemedText themeColor="textSecondary">{children}</ThemedText>;
}
