import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

export type LoadState<T> =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; data: T };

/**
 * Loads data whenever the screen comes into focus, so lists are fresh after returning
 * from a detail screen. Call `reload` after an action to fetch again.
 */
export function useLoad<T>(load: () => Promise<T>, deps: unknown[] = []) {
  const [state, setState] = useState<LoadState<T>>({ status: 'loading' });
  const [version, setVersion] = useState(0);
  const reload = useCallback(() => setVersion((v) => v + 1), []);
  const depsKey = JSON.stringify(deps);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      load().then(
        (data) => !cancelled && setState({ status: 'ready', data }),
        (error) => !cancelled && setState({ status: 'error', message: errorMessage(error) }),
      );
      return () => {
        cancelled = true;
      };
      // `load` is recreated every render; `deps` says when it actually changes.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [version, depsKey]),
  );

  return { state, reload };
}

export function errorMessage(error: unknown) {
  if (error instanceof Error) return error.message;
  if (error && typeof error === 'object' && 'message' in error) return String(error.message);
  return 'Something went wrong.';
}

/**
 * Throws the Supabase error if there is one, otherwise returns the data. Data is only
 * null for `.maybeSingle()` with no row; those callers type the result as `X | null`.
 */
export function unwrap<T>(result: { data: T | null; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message);
  return result.data as T;
}
