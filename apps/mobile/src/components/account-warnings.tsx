import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { AccountAction } from '@/components/admin-account-tools';
import { Button } from '@/components/button';
import { Message } from '@/components/message';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { errorMessage, unwrap, useLoad } from '@/hooks/use-load';
import { useTheme } from '@/hooks/use-theme';
import { formatDate } from '@/lib/collab-status';
import { rpc, supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/auth-provider';

/**
 * Case 15: warnings from MeGoWeGo the user hasn't dismissed yet, at the top of their home
 * screen. "Got it" records that they saw it.
 */
export function AccountWarnings() {
  const theme = useTheme();
  const { session } = useAuth();
  const userId = session?.user.id;
  const [message, setMessage] = useState<string | null>(null);

  const { state, reload } = useLoad(async () => {
    if (!userId) return [];
    return unwrap(
      await supabase
        .from('account_actions')
        .select('*')
        .eq('user_id', userId)
        .eq('action', 'warn')
        .is('acknowledged_at', null)
        .order('created_at'),
    ) as AccountAction[];
  }, [userId]);

  if (state.status !== 'ready' || !state.data.length) return null;

  async function dismiss(id: number) {
    setMessage(null);
    try {
      await rpc('acknowledge_account_action', { action_id: id });
      reload();
    } catch (error) {
      setMessage(errorMessage(error));
    }
  }

  return (
    <>
      {state.data.map((w) => (
        <View key={w.id} style={[styles.box, { borderColor: theme.danger }]}>
          <ThemedText type="smallBold" style={{ color: theme.danger }}>
            A warning from MeGoWeGo · {formatDate(w.created_at)}
          </ThemedText>
          <ThemedText type="small">{w.message}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            Please follow our guidelines. If it happens again, your account may be suspended.
          </ThemedText>
          <Button label="Got it" variant="secondary" onPress={() => dismiss(w.id)} />
        </View>
      ))}
      {message ? <Message>{message}</Message> : null}
    </>
  );
}

const styles = StyleSheet.create({
  box: {
    borderWidth: 1,
    borderRadius: Spacing.three,
    padding: Spacing.three,
    gap: Spacing.two,
  },
});
