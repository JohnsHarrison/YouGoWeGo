import { type Href, router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Message } from '@/components/message';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { errorMessage } from '@/hooks/use-load';
import { useTheme } from '@/hooks/use-theme';
import { AVATAR_BUCKET } from '@/lib/avatar';
import { statusLabel } from '@/lib/collab-status';
import { loadNames } from '@/lib/queries';
import { rpc, supabase } from '@/lib/supabase';
import type { Collab } from '@/lib/types';
import { useAuth } from '@/providers/auth-provider';

const OPEN_STATUSES = ['offered', 'booked', 'visited', 'delivered', 'revision_requested'];

type OpenCollab = { collab: Collab; other: string };

const CONFIRM_WORD = 'DELETE';

/**
 * Permanently deletes the signed-in creator's or restaurant's account (migration 0042),
 * after they type DELETE to confirm. Admins don't get this.
 */
export function DeleteAccount() {
  const theme = useTheme();
  const { session, profile } = useAuth();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  // Case 14: collabs still open when they ask to delete; null until checked.
  const [openCollabs, setOpenCollabs] = useState<OpenCollab[] | null>(null);
  const [deleteAnyway, setDeleteAnyway] = useState(false);

  if (!session || profile?.role === 'admin') return null;
  const userId = session.user.id;
  const isRestaurant = profile?.role === 'restaurant';
  const isDiner = profile?.role === 'diner';

  async function start() {
    setOpen(true);
    setMessage(null);
    try {
      const { data, error } = await supabase
        .from('collabs')
        .select('*')
        .or(`creator_id.eq.${userId},restaurant_id.eq.${userId}`)
        .in('status', OPEN_STATUSES)
        .order('created_at');
      if (error) throw error;
      const collabs = (data ?? []) as Collab[];
      const otherIds = collabs.map((c) => (c.creator_id === userId ? c.restaurant_id : c.creator_id));
      const names = otherIds.length ? await loadNames(otherIds) : {};
      setOpenCollabs(
        collabs.map((c, i) => ({ collab: c, other: names[otherIds[i]] ?? 'Unnamed' })),
      );
    } catch {
      // If the check fails, fall through to the normal confirm step.
      setOpenCollabs([]);
    }
  }

  function reset() {
    setOpen(false);
    setTyped('');
    setMessage(null);
    setOpenCollabs(null);
    setDeleteAnyway(false);
  }

  async function remove() {
    setBusy(true);
    setMessage(null);
    try {
      // The profile photo bucket is public, so take the files down first. Best effort: the
      // account is deleted even if this fails.
      const { data: files } = await supabase.storage.from(AVATAR_BUCKET).list(userId);
      if (files?.length) {
        await supabase.storage.from(AVATAR_BUCKET).remove(files.map((f) => `${userId}/${f.name}`));
      }
      await rpc('delete_my_account');
      // The sign-in no longer exists; clear the session kept on this device.
      await supabase.auth.signOut({ scope: 'local' });
    } catch (error) {
      setMessage(errorMessage(error));
      setBusy(false);
    }
  }

  return (
    <View style={[styles.box, { borderColor: theme.danger }]}>
      <ThemedText type="smallBold" style={{ color: theme.danger }}>
        Delete account
      </ThemedText>
      {!open ? (
        <Button label="Delete my account" variant="secondary" onPress={start} />
      ) : openCollabs === null ? (
        <ThemedText type="small" themeColor="textSecondary">
          Checking your open collabs…
        </ThemedText>
      ) : openCollabs.length && !deleteAnyway ? (
        <>
          <ThemedText type="smallBold">Finish or cancel these first?</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            You have {openCollabs.length} open collab{openCollabs.length === 1 ? '' : 's'}.
            Deleting your account cancels {openCollabs.length === 1 ? 'it' : 'them'} and tells the
            other side. Finishing or cancelling them yourself is fairer to the people you&apos;re
            working with.
          </ThemedText>
          {openCollabs.map(({ collab, other }) => (
            <ThemedText key={collab.id} type="small">
              • {other}: {statusLabel(collab)}
            </ThemedText>
          ))}
          <Button
            label="Finish or cancel these first"
            onPress={() => {
              reset();
              router.push('/dashboard' as Href);
            }}
          />
          <Button label="Delete anyway" variant="secondary" onPress={() => setDeleteAnyway(true)} />
        </>
      ) : (
        <>
          <ThemedText type="small">
            This can&apos;t be undone. Deleting your account:
          </ThemedText>
          {isDiner ? (
          <ThemedText type="small" themeColor="textSecondary">
            • Removes your name, email, photo and the dishes you marked as tried or loved, and
            signs you out everywhere.{'\n'}• Your loves are taken off every dish&apos;s count.
          </ThemedText>
          ) : (
          <ThemedText type="small" themeColor="textSecondary">
            • Cancels every collab that&apos;s still open, including pending offers, booked
            visits and videos being made or reviewed. The other side is told.{'\n'}• Removes your
            email, phone, photo, {isRestaurant ? 'address, hours and menu' : 'handles, samples, bio and availability'}
            , and signs you out everywhere.{'\n'}• Keeps finished collabs, ratings and videos for
            the other side, shown as from a{' '}
            {isRestaurant ? '"Deleted restaurant"' : '"Deleted creator"'}.{' '}
            {isRestaurant
              ? 'Your Showcase is taken down.'
              : 'Your name is taken off any Showcase videos.'}
          </ThemedText>
          )}
          <TextField
            label={`Type ${CONFIRM_WORD} to confirm`}
            autoCapitalize="characters"
            autoCorrect={false}
            value={typed}
            onChangeText={setTyped}
          />
          {message ? <Message>{message}</Message> : null}
          <Button
            label={busy ? 'Deleting…' : 'Permanently delete my account'}
            disabled={busy || typed.trim().toUpperCase() !== CONFIRM_WORD}
            onPress={remove}
          />
          <Button
            label="Keep my account"
            variant="secondary"
            disabled={busy}
            onPress={reset}
          />
        </>
      )}
    </View>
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
