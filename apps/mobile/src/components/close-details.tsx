import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { LoadView } from '@/components/load-view';
import { Message } from '@/components/message';
import { Section } from '@/components/section';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { errorMessage, unwrap, useLoad } from '@/hooks/use-load';
import { useTheme } from '@/hooks/use-theme';
import { CLOSE_SCORE_NOTE, closeReasonLabel } from '@/lib/close-reasons';
import { formatDate } from '@/lib/collab-status';
import { rpc, supabase } from '@/lib/supabase';
import type { Collab, UserRole } from '@/lib/types';

type Ruling = { fair: boolean; note: string | null; ruled_at: string };

/**
 * On a closed collab: why the restaurant declined the revised video, and the admin's
 * ruling on whether that was fair (migration 0043). Admins make or change the ruling here.
 */
export function CloseDetails({
  collab,
  role,
  names,
}: {
  collab: Collab;
  role: UserRole;
  names: Record<string, string>;
}) {
  const closed = collab.status === 'closed';
  const { state, reload } = useLoad(async () => {
    if (!closed) return null;
    return unwrap(
      await supabase
        .from('close_rulings')
        .select('fair, note, ruled_at')
        .eq('collab_id', collab.id)
        .maybeSingle(),
    ) as Ruling | null;
  }, [collab.id, closed]);

  if (!closed && !collab.close_reason) return null;
  const reason = closeReasonLabel(collab.close_reason_code);
  const creator = names[collab.creator_id] ?? 'the creator';
  const restaurant = names[collab.restaurant_id] ?? 'the restaurant';

  return (
    <Section title="Closed because">
      <Card>
        {reason ? <ThemedText type="smallBold">{reason}</ThemedText> : null}
        {collab.close_reason ? (
          <ThemedText type="small">{collab.close_reason}</ThemedText>
        ) : !reason ? (
          <ThemedText type="small" themeColor="textSecondary">
            No reason was given.
          </ThemedText>
        ) : null}
      </Card>
      {closed ? (
        <LoadView state={state}>
          {(ruling) => (
            <RulingCard
              collabId={collab.id}
              ruling={ruling}
              isAdmin={role === 'admin'}
              creator={creator}
              restaurant={restaurant}
              onChanged={reload}
            />
          )}
        </LoadView>
      ) : null}
    </Section>
  );
}

function RulingCard({
  collabId,
  ruling,
  isAdmin,
  creator,
  restaurant,
  onChanged,
}: {
  collabId: string;
  ruling: Ruling | null;
  isAdmin: boolean;
  creator: string;
  restaurant: string;
  onChanged: () => void;
}) {
  const theme = useTheme();
  const [note, setNote] = useState(ruling?.note ?? '');
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function rule(fair: boolean) {
    setBusy(true);
    setMessage(null);
    try {
      await rpc('admin_rule_close', { collab: collabId, fair, note: note.trim() || null });
      setEditing(false);
      onChanged();
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  const verdict = ruling
    ? ruling.fair
      ? `An admin found the close fair. ${creator}'s trust score is 0.5 lower.`
      : `An admin found the close unfair. ${restaurant}'s trust score is 0.5 lower.`
    : 'An admin will review this close.';

  return (
    <Card>
      <ThemedText type="smallBold">Admin review</ThemedText>
      <ThemedText
        type="small"
        style={ruling ? { color: theme.danger } : undefined}
        themeColor={ruling ? undefined : 'textSecondary'}>
        {verdict}
      </ThemedText>
      {ruling ? (
        <ThemedText type="small" themeColor="textSecondary">
          Ruled {formatDate(ruling.ruled_at)}
          {ruling.note ? `: ${ruling.note}` : '.'}
        </ThemedText>
      ) : (
        <ThemedText type="small" themeColor="textSecondary">
          {CLOSE_SCORE_NOTE}
        </ThemedText>
      )}

      {isAdmin && (!ruling || editing) ? (
        <>
          <ThemedText type="small" themeColor="textSecondary">
            Watch both versions above. Fair takes 0.5 off {creator}&apos;s trust score; unfair
            takes 0.5 off {restaurant}&apos;s. Both sides are told.
          </ThemedText>
          <TextField
            placeholder="Note for both sides (optional)"
            multiline
            maxLength={1000}
            value={note}
            onChangeText={setNote}
          />
          {message ? <Message>{message}</Message> : null}
          <View style={styles.buttons}>
            <Button label="Close was fair" disabled={busy} onPress={() => rule(true)} />
            <Button
              label="Close was unfair"
              variant="secondary"
              disabled={busy}
              onPress={() => rule(false)}
            />
            {editing ? (
              <Button
                label="Keep the ruling"
                variant="secondary"
                disabled={busy}
                onPress={() => setEditing(false)}
              />
            ) : null}
          </View>
        </>
      ) : isAdmin ? (
        <Button label="Change ruling" variant="secondary" onPress={() => setEditing(true)} />
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  buttons: {
    gap: Spacing.two,
  },
});
