import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { DeleteAccount } from '@/components/delete-account';
import { CreatorProfileForm } from '@/components/creator-profile-form';
import { Message } from '@/components/message';
import { hasHours, NoHoursWarning } from '@/components/no-hours-warning';
import { RestaurantProfileForm } from '@/components/restaurant-profile-form';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { errorMessage, unwrap } from '@/hooks/use-load';
import type { WeeklyAvailability } from '@/lib/availability';
import { rpc, supabase } from '@/lib/supabase';
import type { UserRole } from '@/lib/types';
import { useAuth } from '@/providers/auth-provider';

export default function OnboardingScreen() {
  const { profile } = useAuth();
  return profile?.role ? <ProfileStep role={profile.role} /> : <RoleStep />;
}

function RoleStep() {
  const { session, refreshProfile } = useAuth();
  const [message, setMessage] = useState<string | null>(null);

  // The role picked on the sign-up page, saved with the account.
  const picked = session?.user.user_metadata?.role;
  const signUpRole: UserRole | null =
    picked === 'creator' || picked === 'restaurant' ? picked : null;

  const save = useCallback(
    async (role: UserRole) => {
      await rpc('choose_role', { new_role: role });
      await refreshProfile();
    },
    [refreshProfile],
  );

  function choose(role: UserRole) {
    save(role).catch((error) => setMessage(errorMessage(error)));
  }

  useEffect(() => {
    if (!signUpRole) return;
    save(signUpRole).catch((error) => setMessage(errorMessage(error)));
  }, [signUpRole, save]);

  if (signUpRole && !message) {
    return (
      <Screen variant="plain" title="Welcome">
        <ActivityIndicator />
      </Screen>
    );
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
      <DeleteAccount />
    </Screen>
  );
}

function ProfileStep({ role }: { role: UserRole }) {
  const { profile, refreshProfile } = useAuth();
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  // A creator submitting without the days they're free sees a warning first.
  const [noHoursWarned, setNoHoursWarned] = useState(false);

  async function submit() {
    setBusy(true);
    setMessage(null);
    try {
      if (role === 'creator' && !noHoursWarned && profile) {
        const saved = unwrap(
          await supabase
            .from('creator_profiles')
            .select('weekly_availability')
            .eq('user_id', profile.id)
            .maybeSingle(),
        ) as { weekly_availability: WeeklyAvailability | null } | null;
        if (saved && !hasHours(saved.weekly_availability)) {
          setNoHoursWarned(true);
          setBusy(false);
          return;
        }
      }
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
        <CreatorProfileForm
          onSaved={() => {
            setSaved(true);
            setNoHoursWarned(false);
          }}
        />
      ) : (
        <RestaurantProfileForm onSaved={() => setSaved(true)} />
      )}

      {message ? <Message>{message}</Message> : null}
      {noHoursWarned ? (
        <NoHoursWarning>
          <ThemedText type="small" themeColor="textSecondary">
            You can still submit now and add your availability later.
          </ThemedText>
        </NoHoursWarning>
      ) : null}
      <Button
        label={busy ? 'Submitting…' : noHoursWarned ? 'Submit anyway' : 'Submit for review'}
        variant={saved ? 'primary' : 'secondary'}
        disabled={busy}
        onPress={submit}
      />
      <Button label="Sign out" variant="secondary" onPress={() => supabase.auth.signOut()} />
      <DeleteAccount />
    </Screen>
  );
}
