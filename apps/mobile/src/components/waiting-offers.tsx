// Declining every waiting offer at once (docs/megowego-guide/collab-endings.md cases 1 and 17,
// migration 0046).

import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Message } from '@/components/message';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { errorMessage } from '@/hooks/use-load';
import { rpc, supabase } from '@/lib/supabase';

/** How many offers this creator still has waiting. */
export async function countWaitingOffers(creatorId: string) {
  const { count } = await supabase
    .from('collabs')
    .select('id', { count: 'exact', head: true })
    .eq('creator_id', creatorId)
    .eq('status', 'offered');
  return count ?? 0;
}

/** "You have 2 other offers waiting": decline them too, or keep them. */
export function WaitingOffersPrompt({
  count,
  other = true,
  onDone,
}: {
  count: number;
  /** "other offers" after declining one; just "offers" from the profile switch. */
  other?: boolean;
  onDone: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  async function declineAll() {
    setBusy(true);
    setMessage(null);
    try {
      await rpc('decline_waiting_offers', { reason: 'not_taking_collabs' });
      onDone();
    } catch (error) {
      setMessage(errorMessage(error));
      setBusy(false);
    }
  }
  const offers = `${count} ${other ? 'other ' : ''}offer${count === 1 ? '' : 's'}`;
  return (
    <Card>
      <ThemedText type="smallBold">
        You have {offers} waiting. Decline {count === 1 ? 'it' : 'those'} too?
      </ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        Each one is declined with the reason &quot;I&apos;m not taking collabs right now&quot;. If
        you keep them, you can still accept them.
      </ThemedText>
      {message ? <Message>{message}</Message> : null}
      <View style={styles.row}>
        <View style={styles.flex}>
          <Button
            label={busy ? 'Declining…' : `Decline ${count === 1 ? 'it' : 'those'} too`}
            disabled={busy}
            onPress={declineAll}
          />
        </View>
        <View style={styles.flex}>
          <Button label="Keep them" variant="secondary" disabled={busy} onPress={onDone} />
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  flex: {
    flex: 1,
  },
});
