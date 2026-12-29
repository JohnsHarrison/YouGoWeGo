import { useState } from 'react';

import { AccountWarnings } from '@/components/account-warnings';
import { AvatarPicker } from '@/components/avatar';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { DeleteAccount } from '@/components/delete-account';
import { FoodLog } from '@/components/food-log';
import { Message } from '@/components/message';
import { Screen } from '@/components/screen';
import { Section } from '@/components/section';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { errorMessage, unwrap } from '@/hooks/use-load';
import { goBack } from '@/lib/navigation';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/auth-provider';

/** A diner's own profile. Private: nobody else sees it (only admins). */
export default function DinerProfileScreen() {
  const { session, profile, refreshProfile } = useAuth();
  const userId = session!.user.id;
  const [name, setName] = useState(profile?.display_name ?? '');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function saveName() {
    const clean = name.trim();
    if (!clean) {
      setMessage('Enter your name.');
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      unwrap(await supabase.from('profiles').update({ display_name: clean }).eq('id', userId));
      await refreshProfile();
      setMessage('Saved.');
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen variant="plain" title="Your profile">
      <Button label="← Back to restaurants" variant="secondary" onPress={() => goBack('/welcome')} />
      <AccountWarnings />
      <FoodLog />
      <Card>
        <ThemedText type="small" themeColor="textSecondary">
          Signed in as
        </ThemedText>
        <ThemedText type="smallBold">{session?.user.email}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          Your profile is private. Restaurants, creators and other diners never see it.
        </ThemedText>
      </Card>

      <Section title="You">
        <AvatarPicker userId={userId} kind="creator" />
        <TextField
          label="Your name"
          value={name}
          onChangeText={(text) => {
            setMessage(null);
            setName(text);
          }}
          maxLength={60}
        />
        {message ? <Message>{message}</Message> : null}
        <Button
          label={busy ? 'Saving…' : 'Save name'}
          variant="secondary"
          disabled={busy || name.trim() === (profile?.display_name ?? '')}
          onPress={saveName}
        />
      </Section>

      <Button
        label="Sign out"
        variant="secondary"
        onPress={() => supabase.auth.signOut()}
      />
      <DeleteAccount />
    </Screen>
  );
}
