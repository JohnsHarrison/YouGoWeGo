import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { LoadView } from '@/components/load-view';
import { Message } from '@/components/message';
import { Section } from '@/components/section';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { errorMessage, unwrap, useLoad } from '@/hooks/use-load';
import { isEnded } from '@/lib/collab-status';
import { rpc, supabase } from '@/lib/supabase';
import type { Collab, UserRole } from '@/lib/types';

type Answer = { user_id: string; again: boolean };

/**
 * After a collab ends: "Would you work with them again?" A no means the two aren't
 * suggested to each other again (migration 0020). Admins see both sides' answers.
 */
export function WorkAgain({
  collab,
  role,
  myId,
  names,
}: {
  collab: Collab;
  role: UserRole;
  myId: string | undefined;
  names: Record<string, string>;
}) {
  const ended = isEnded(collab.status);
  const { state, reload } = useLoad(async () => {
    if (!ended) return [] as Answer[];
    return unwrap(
      await supabase.from('work_again').select('user_id, again').eq('collab_id', collab.id),
    ) as Answer[];
  }, [collab.id, ended]);

  if (!ended) return null;

  return (
    <LoadView state={state}>
      {(answers) =>
        role === 'admin' ? (
          <AdminView collab={collab} answers={answers} names={names} />
        ) : (
          <Question
            collab={collab}
            role={role}
            mine={answers.find((a) => a.user_id === myId) ?? null}
            names={names}
            onAnswered={reload}
          />
        )
      }
    </LoadView>
  );
}

function Question({
  collab,
  role,
  mine,
  names,
  onAnswered,
}: {
  collab: Collab;
  role: UserRole;
  mine: Answer | null;
  names: Record<string, string>;
  onAnswered: () => void;
}) {
  const other =
    names[role === 'restaurant' ? collab.creator_id : collab.restaurant_id] ||
    (role === 'restaurant' ? 'this creator' : 'this restaurant');
  const [changing, setChanging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function answer(again: boolean) {
    setBusy(true);
    setMessage(null);
    try {
      await rpc('set_work_again', { collab: collab.id, answer: again });
      setChanging(false);
      onAnswered();
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  const asking = !mine || changing;

  return (
    <Section title="Work together again?">
      <Card>
        {asking ? (
          <>
            <ThemedText type="smallBold">
              How was your experience with {other}? Would you like to work with them again in the
              future?
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {role === 'restaurant'
                ? `Yes keeps ${other} in your suggested creators. No means you won't be suggested to each other again, and you can't send them offers.`
                : `Yes keeps you open to more offers from ${other}. No means you won't be suggested to each other again.`}{' '}
              They aren&apos;t told your answer.
            </ThemedText>
            <View style={styles.row}>
              <View style={styles.flex}>
                <Button label="Yes" disabled={busy} onPress={() => answer(true)} />
              </View>
              <View style={styles.flex}>
                <Button
                  label="No"
                  variant="secondary"
                  disabled={busy}
                  onPress={() => answer(false)}
                />
              </View>
            </View>
            {changing ? (
              <Button
                label="Keep my answer"
                variant="secondary"
                onPress={() => setChanging(false)}
              />
            ) : null}
          </>
        ) : (
          <>
            <ThemedText type="small">
              {mine.again
                ? `You said you'd work with ${other} again. They stay on your list of possible collabs.`
                : `You said you wouldn't work with ${other} again. You won't be suggested to each other any more.`}
            </ThemedText>
            <Button
              label="Change my answer"
              variant="secondary"
              onPress={() => setChanging(true)}
            />
          </>
        )}
        {message ? <Message>{message}</Message> : null}
      </Card>
    </Section>
  );
}

function AdminView({
  collab,
  answers,
  names,
}: {
  collab: Collab;
  answers: Answer[];
  names: Record<string, string>;
}) {
  const line = (id: string) => {
    const a = answers.find((x) => x.user_id === id);
    const who = names[id] || 'Unknown';
    if (!a) return `${who}: hasn't answered`;
    return `${who}: ${a.again ? 'would work with them again' : "doesn't want to work with them again"}`;
  };
  return (
    <Section title="Work together again?">
      <Card>
        <ThemedText type="small">{line(collab.restaurant_id)}</ThemedText>
        <ThemedText type="small">{line(collab.creator_id)}</ThemedText>
      </Card>
    </Section>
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
