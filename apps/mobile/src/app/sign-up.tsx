import { router } from 'expo-router';
import { useState } from 'react';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Message } from '@/components/message';
import { Screen } from '@/components/screen';
import { SetupNotice } from '@/components/setup-notice';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';

type SignUpRole = 'creator' | 'restaurant' | 'diner';

/** Create an account: pick creator, restaurant or diner first, then email and password. */
export default function SignUpScreen() {
  const [role, setRole] = useState<SignUpRole | null>(null);

  function backToSignIn() {
    if (router.canGoBack()) router.back();
    else router.replace('/sign-in');
  }

  return (
    <Screen
      variant="plain"
      title="Create your account"
      subtitle={role ? undefined : 'Which describes you?'}>
      {!isSupabaseConfigured ? (
        <SetupNotice />
      ) : role ? (
        <AccountForm role={role} onChangeRole={() => setRole(null)} />
      ) : (
        <>
          <Card>
            <ThemedText type="smallBold">I&apos;m a creator</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              Get matched with restaurants that fit your niche, eat on the house, and work your
              way up to paid partnerships.
            </ThemedText>
            <Button label="Join as a creator" onPress={() => setRole('creator')} />
          </Card>
          <Card>
            <ThemedText type="smallBold">I run a restaurant</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              Choose exactly what you comp, get videos you own the rights to, from creators who
              fit your vibe.
            </ThemedText>
            <Button label="Join as a restaurant" onPress={() => setRole('restaurant')} />
          </Card>
          <Card>
            <ThemedText type="smallBold">I love food</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              Find restaurants near you, and keep a private log of the dishes you tried and loved.
            </ThemedText>
            <Button label="Join as a diner" onPress={() => setRole('diner')} />
          </Card>
        </>
      )}
      <Button
        label="Already have an account? Sign in"
        variant="secondary"
        onPress={backToSignIn}
      />
    </Screen>
  );
}

function AccountForm({ role, onChangeRole }: { role: SignUpRole; onChangeRole: () => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function submit() {
    setBusy(true);
    setMessage(null);
    // The role rides along in the account's metadata; onboarding applies it on first
    // sign-in, so it also survives email confirmation.
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: { data: { role } },
    });
    setBusy(false);

    if (error) {
      setMessage(error.message);
    } else if (!data.session) {
      setMessage('Check your email to confirm your account, then sign in.');
    }
  }

  const canSubmit = !busy && email.trim().length > 0 && password.length > 0;

  return (
    <>
      <Card>
        <ThemedText type="smallBold">
          Joining as {role === 'creator' ? 'a creator' : role === 'restaurant' ? 'a restaurant' : 'a diner'}
        </ThemedText>
        <Button label="Change" variant="secondary" onPress={onChangeRole} />
      </Card>
      <TextField
        placeholder="Email"
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        value={email}
        onChangeText={setEmail}
      />
      <TextField
        placeholder="Password"
        secureTextEntry
        autoComplete="new-password"
        value={password}
        onChangeText={setPassword}
      />
      {message ? <Message>{message}</Message> : null}
      <Button
        label={busy ? 'Creating account…' : 'Create account'}
        disabled={!canSubmit}
        onPress={submit}
      />
    </>
  );
}
