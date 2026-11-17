import { Card } from '@/components/card';
import { ThemedText } from '@/components/themed-text';

/** Shown in place of live data until the Supabase keys are set. */
export function SetupNotice() {
  return (
    <Card>
      <ThemedText type="smallBold">Backend not connected</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        Copy <ThemedText type="code">.env.example</ThemedText> to{' '}
        <ThemedText type="code">.env.local</ThemedText>, add your Supabase URL and key, then
        restart the dev server.
      </ThemedText>
    </Card>
  );
}
