import { useState } from 'react';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { DeleteAccount } from '@/components/delete-account';
import { CreatorProfileForm } from '@/components/creator-profile-form';
import { Message } from '@/components/message';
import { RestaurantProfileForm } from '@/components/restaurant-profile-form';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/auth-provider';

export default function PendingScreen() {
  const { profile, refreshProfile } = useAuth();
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState(false);

  const role = profile?.role;
  const canEdit = role === 'creator' || role === 'restaurant';

  return (
    <Screen variant="plain" title="Thanks — you're in review">
      <Card>
        <ThemedText type="small" themeColor="textSecondary">
          We review every profile by hand to keep quality high. You&apos;ll get an email as soon as
          you&apos;re approved. You can keep updating your profile while you wait.
        </ThemedText>
      </Card>

      {canEdit && editing ? (
        <>
          {role === 'creator' ? (
            <CreatorProfileForm onSaved={() => setSaved(true)} />
          ) : (
            <RestaurantProfileForm onSaved={() => setSaved(true)} />
          )}
          {saved ? <Message>Saved. Your reviewer will see the update.</Message> : null}
          <Button
            label="Done editing"
            variant="secondary"
            onPress={() => {
              setEditing(false);
              setSaved(false);
            }}
          />
        </>
      ) : canEdit ? (
        <Button label="Update your profile" variant="secondary" onPress={() => setEditing(true)} />
      ) : null}

      <Button label="Check again" onPress={refreshProfile} />
      <Button label="Sign out" variant="secondary" onPress={() => supabase.auth.signOut()} />
      <DeleteAccount />
    </Screen>
  );
}
