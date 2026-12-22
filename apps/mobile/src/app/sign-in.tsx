import { type Href, router } from 'expo-router';
import { useState } from 'react';

import { Button } from '@/components/button';
import { Message } from '@/components/message';
import { Screen } from '@/components/screen';
import { SetupNotice } from '@/components/setup-notice';
import { TextField } from '@/components/text-field';
import { goBack } from '@/lib/navigation';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/auth-provider';

export default function SignInScreen() {
  const { session } = useAuth();

  return (
    <Screen
      variant="plain"
      title="MeGoWeGo"
      subtitle="Restaurants pick the menu. Creators make the video. Good pairs level up.">
      {!isSupabaseConfigured ? (
        <SetupNotice />
      ) : session ? (
        // Signed in but the profile row couldn't be loaded (e.g. the schema isn't applied).
        <>
          <Message>We couldn&apos;t load your account. Try signing out and back in.</Message>
          <Button label="Sign out" variant="secondary" onPress={() => supabase.auth.signOut()} />
        </>
      ) : (
        <SignInForm />
      )}
      {!session ? (
        <Button
          label="← Browse restaurants"
          variant="secondary"
          onPress={() => goBack('/welcome' as Href)}
        />
      ) : null}
    </Screen>
  );
}

function SignInForm() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function signIn() {
    setBusy(true);
    setMessage(null);
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    // On success, stay busy: this screen goes away once the profile has loaded.
    if (error) {
      setBusy(false);
      setMessage(error.message);
    }
  }

  const canSubmit = !busy && email.trim().length > 0 && password.length > 0;

  return (
    <>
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
        autoComplete="password"
        value={password}
        onChangeText={setPassword}
      />
      {message ? <Message>{message}</Message> : null}
      <Button label={busy ? 'Signing in…' : 'Sign in'} disabled={!canSubmit} onPress={signIn} />
      <Button
        label="Create account"
        variant="secondary"
        onPress={() => router.push('/sign-up')}
      />
    </>
  );
}
