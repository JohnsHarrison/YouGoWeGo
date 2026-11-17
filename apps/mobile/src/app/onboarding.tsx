import { useState } from 'react';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { CreatorProfileForm } from '@/components/creator-profile-form';
import { Message } from '@/components/message';
import { RestaurantProfileForm } from '@/components/restaurant-profile-form';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { errorMessage } from '@/hooks/use-load';
import { rpc, supabase } from '@/lib/supabase';
import type { UserRole } from '@/lib/types';
import { useAuth } from '@/providers/auth-provider';

export default function OnboardingScreen() {
  const { profile } = useAuth();
  return profile?.role ? <ProfileStep role={profile.role} /> : <RoleStep />;
}

function RoleStep() {
  const { refreshProfile } = useAuth();
  const [message, setMessage] = useState<string | null>(null);

  async function choose(role: UserRole) {
    try {
      await rpc('choose_role', { new_role: role });
      await refreshProfile();
    } catch (error) {
      setMessage(errorMessage(error));
    }
  }

  return (
    <Screen variant="plain" title="Welcome" subtitle="Which describes you?">
      <Card>
        <ThemedText type="smallBold">I&apos;m a creator</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          Get matched with restaurants that fit your niche, eat on the house, and work your way up
          to paid partnerships.
        </ThemedText>
        <Button label="Join as a creator" onPress={() => choose('creator')} />
      </Card>
      <Card>
        <ThemedText type="smallBold">I run a restaurant</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          Choose exactly what you comp, get videos you own the rights to, from creators who fit
          your vibe.
        </ThemedText>
        <Button label="Join as a restaurant" onPress={() => choose('restaurant')} />
      </Card>
      {message ? <Message>{message}</Message> : null}
      <Button label="Sign out" variant="secondary" onPress={() => supabase.auth.signOut()} />
    </Screen>
  );
}

function ProfileStep({ role }: { role: UserRole }) {
  const { profile, refreshProfile } = useAuth();
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function submit() {
    setBusy(true);
    setMessage(null);
    try {
      await rpc('submit_for_review');
      await refreshProfile();
    } catch (error) {
      setMessage(errorMessage(error));
      setBusy(false);
    }
  }

  return (
    <Screen
      variant="plain"
      title={role === 'creator' ? 'Your creator profile' : 'Your restaurant'}
      subtitle="Every account is reviewed before it goes live. Save your profile, then submit it.">
      {profile?.approval_status === 'rejected' ? (
        <Card>
          <ThemedText type="smallBold">Changes needed</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {profile.review_note || 'Your profile was not approved yet. Update it and resubmit.'}
          </ThemedText>
        </Card>
      ) : null}

      {role === 'creator' ? (
        <CreatorProfileForm onSaved={() => setSaved(true)} />
      ) : (
        <RestaurantProfileForm onSaved={() => setSaved(true)} />
      )}

      {message ? <Message>{message}</Message> : null}
      <Button
        label={busy ? 'Submitting…' : 'Submit for review'}
        variant={saved ? 'primary' : 'secondary'}
        disabled={busy}
        onPress={submit}
      />
      <Button label="Sign out" variant="secondary" onPress={() => supabase.auth.signOut()} />
    </Screen>
  );
}
