import { type AccountAction, accountReasonLabel } from '@/components/admin-account-tools';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { DeleteAccount } from '@/components/delete-account';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { unwrap, useLoad } from '@/hooks/use-load';
import { formatDate } from '@/lib/collab-status';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/auth-provider';

/** Case 15: a suspended account can still sign in, but only sees why. */
export default function SuspendedScreen() {
  const { session, profile, refreshProfile } = useAuth();
  const isDiner = profile?.role === 'diner';
  const userId = session?.user.id;

  const { state } = useLoad(async () => {
    if (!userId) return null;
    return unwrap(
      await supabase
        .from('account_actions')
        .select('*')
        .eq('user_id', userId)
        .eq('action', 'suspend')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
    ) as AccountAction | null;
  }, [userId]);

  const latest = state.status === 'ready' ? state.data : null;
  const reason = latest ? accountReasonLabel(latest.reason) : null;

  return (
    <Screen variant="plain" title="Your account is suspended">
      <Card>
        <ThemedText type="small" themeColor="textSecondary">
          {latest ? `Suspended on ${formatDate(latest.created_at)}. ` : ''}
          {isDiner
            ? 'While it’s suspended, you can’t mark dishes, and your loves don’t count toward any dish.'
            : 'While it’s suspended, restaurants, creators and guests can’t see your profile, and you can’t send or accept offers. Your open collabs were cancelled.'}
        </ThemedText>
        {reason ? <ThemedText type="smallBold">Reason: {reason}</ThemedText> : null}
        {latest?.message ? <ThemedText type="small">{latest.message}</ThemedText> : null}
      </Card>
      <Button label="Check again" onPress={refreshProfile} />
      <Button label="Sign out" variant="secondary" onPress={() => supabase.auth.signOut()} />
      <DeleteAccount />
    </Screen>
  );
}
