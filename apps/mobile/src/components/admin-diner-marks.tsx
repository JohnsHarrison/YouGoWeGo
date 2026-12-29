import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { LoadView } from '@/components/load-view';
import { Message } from '@/components/message';
import { Section } from '@/components/section';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { errorMessage, unwrap, useLoad } from '@/hooks/use-load';
import { formatDate } from '@/lib/collab-status';
import { rpc, supabase } from '@/lib/supabase';

type MarkRow = {
  id: number;
  dish_name: string;
  restaurant_name: string | null;
  tried_at: string;
  loved_at: string | null;
};

/** Admins: a diner's marks, newest first, to spot and remove fake loves. */
export function AdminDinerMarks({ userId }: { userId: string }) {
  const [message, setMessage] = useState<string | null>(null);
  const [confirmAll, setConfirmAll] = useState(false);
  const { state, reload } = useLoad(async () => {
    return unwrap(
      await supabase
        .from('dish_marks')
        .select('id, dish_name, restaurant_name, tried_at, loved_at')
        .eq('diner_id', userId)
        .order('tried_at', { ascending: false }),
    ) as MarkRow[];
  }, [userId]);

  async function remove(entry: number | null) {
    setMessage(null);
    try {
      const removed = (await rpc('admin_remove_marks', { diner: userId, entry })) as number;
      setMessage(`Removed ${removed} ${removed === 1 ? 'mark' : 'marks'}.`);
      setConfirmAll(false);
      reload();
    } catch (error) {
      setMessage(errorMessage(error));
    }
  }

  return (
    <Section title="Dishes marked">
      <LoadView state={state}>
        {(marks) => {
          const loved = marks.filter((m) => m.loved_at).length;
          return (
            <>
              <ThemedText type="small" themeColor="textSecondary">
                {marks.length} tried · {loved} loved. Remove any that look fake: they come off
                the dish&apos;s count straight away.
              </ThemedText>
              {message ? <Message>{message}</Message> : null}
              {marks.map((m) => (
                <View key={m.id} style={styles.row}>
                  <View style={styles.flex}>
                    <ThemedText type="small">
                      {m.loved_at ? '👍 ' : ''}
                      {m.dish_name} · {m.restaurant_name ?? 'Unknown restaurant'}
                    </ThemedText>
                    <ThemedText type="small" themeColor="textSecondary">
                      {m.loved_at ? `Loved ${formatDate(m.loved_at)}` : `Tried ${formatDate(m.tried_at)}`}
                    </ThemedText>
                  </View>
                  <Button label="Remove" variant="secondary" onPress={() => remove(m.id)} />
                </View>
              ))}
              {marks.length > 1 ? (
                confirmAll ? (
                  <>
                    <Button label={`Yes, remove all ${marks.length}`} onPress={() => remove(null)} />
                    <Button label="Keep them" variant="secondary" onPress={() => setConfirmAll(false)} />
                  </>
                ) : (
                  <Button label="Remove all their marks" variant="secondary" onPress={() => setConfirmAll(true)} />
                )
              ) : null}
            </>
          );
        }}
      </LoadView>
    </Section>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  flex: {
    flex: 1,
  },
});
