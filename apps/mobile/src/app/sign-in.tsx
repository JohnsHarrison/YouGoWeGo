import { useState } from 'react';

import { Button } from '@/components/button';
import { Message } from '@/components/message';
import { Screen } from '@/components/screen';
import { SetupNotice } from '@/components/setup-notice';
import { TextField } from '@/components/text-field';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/auth-provider';

export default function SignInScreen() {
  const { session } = useAuth();

  return (
    <Screen
      variant="plain"
      title="YouGoWeGo"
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
    </Screen>
  );
}

function SignInForm() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function submit(mode: 'signIn' | 'signUp') {
    setBusy(true);
    setMessage(null);
    const credentials = { email: email.trim(), password };
    const { data, error } =
      mode === 'signIn'
        ? await supabase.auth.signInWithPassword(credentials)
        : await supabase.auth.signUp(credentials);
    setBusy(false);

    if (error) {
      setMessage(error.message);
    } else if (!data.session) {
      // Sign-up succeeded but the project requires email confirmation first.
      setMessage('Check your email to confirm your account, then sign in.');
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
      <Button label="Sign in" disabled={!canSubmit} onPress={() => submit('signIn')} />
      <Button
        label="Create account"
        variant="secondary"
        disabled={!canSubmit}
        onPress={() => submit('signUp')}
      />
    </>
  );
}
