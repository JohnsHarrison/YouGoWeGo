import { type Href, router } from 'expo-router';

/**
 * Goes back a screen, or to `fallback` when there's nothing to go back to. On the web
 * that happens when the page was opened directly or the browser was refreshed.
 */
export function goBack(fallback: Href = '/') {
  if (router.canGoBack()) router.back();
  else router.replace(fallback);
}
