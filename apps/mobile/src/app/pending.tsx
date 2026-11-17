import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/auth-provider';

export default function PendingScreen() {
  const { refreshProfile } = useAuth();

  return (
    <Screen variant="plain" title="Thanks — you're in review">
      <Card>
        <ThemedText type="small" themeColor="textSecondary">
          We review every profile by hand to keep quality high. You&apos;ll get an email as soon as
          you&apos;re approved.
        </ThemedText>
      </Card>
      <Button label="Check again" onPress={refreshProfile} />
      <Button label="Sign out" variant="secondary" onPress={() => supabase.auth.signOut()} />
    </Screen>
  );
}
