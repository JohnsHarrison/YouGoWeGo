import { Linking } from 'react-native';

// Same rule as the database (migration 0002): starts with http:// or https://, then the
// address, no spaces. Don't use `new URL()` here: React Native's URL doesn't validate, so
// it accepts things like "https:tiktok.com" that the database rejects.
const WEB_URL = /^https?:\/\/[^\s/]+\S*$/i;

/** True for http(s) links. Anything else (javascript:, data:, app schemes) is rejected. */
export function isWebUrl(text: string) {
  return WEB_URL.test(text.trim());
}

/**
 * Opens a link someone else typed in (portfolio samples, post links). Only web links are
 * opened, so a `javascript:` URL can't run inside the app on web.
 */
export function openUserLink(url: string) {
  if (isWebUrl(url)) Linking.openURL(url.trim());
}
