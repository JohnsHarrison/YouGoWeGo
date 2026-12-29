import { Stack } from 'expo-router';

/** More: a list of pages, each opened inside the More tab so the tab bar stays. */
export default function MoreLayout() {
  return <Stack screenOptions={{ headerShown: false }} />;
}
