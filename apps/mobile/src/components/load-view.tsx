import { type ReactNode } from 'react';

import { Message } from '@/components/message';
import type { LoadState } from '@/hooks/use-load';

/** Renders loading and error states, and `children(data)` once loaded. */
export function LoadView<T>({
  state,
  children,
}: {
  state: LoadState<T>;
  children: (data: T) => ReactNode;
}) {
  if (state.status === 'loading') return <Message>Loading…</Message>;
  if (state.status === 'error') return <Message>Couldn&apos;t load: {state.message}</Message>;
  return <>{children(state.data)}</>;
}
