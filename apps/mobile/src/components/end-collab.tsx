import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { ChipSelect } from '@/components/chip-select';
import { Message } from '@/components/message';
import { endAnywayLabel, hasSuggestion, Suggestions } from '@/components/suggestions';
import { countWaitingOffers, WaitingOffersPrompt } from '@/components/waiting-offers';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { errorMessage } from '@/hooks/use-load';
import { useTheme } from '@/hooks/use-theme';
import type { WeeklyAvailability } from '@/lib/availability';
import {
  type EndKind,
  isSafetyReason,
  noteRequired,
  reasonsFor,
  safetyPrompt,
  scoreNote,
} from '@/lib/end-reasons';
import { rpc } from '@/lib/supabase';
import type { Collab } from '@/lib/types';

const COPY: Record<EndKind, { open: string; title: string; confirm: string; optional?: boolean }> =
  {
    decline_offer: {
      open: 'Decline',
      title: 'Decline this offer?',
      confirm: 'Decline offer',
      optional: true,
    },
    withdraw_offer: {
      open: 'Withdraw offer',
      title: 'Withdraw this offer?',
      confirm: 'Withdraw offer',
      optional: true,
    },
    creator_before_visit: {
      open: 'Withdraw from this collab',
      title: 'Why are you withdrawing?',
      confirm: 'Withdraw',
    },
    restaurant_before_visit: {
      open: 'Cancel this visit',
      title: 'Why are you cancelling?',
      confirm: 'Cancel the visit',
    },
    creator_after_visit: {
      open: 'Withdraw from this collab',
      title: 'Why are you withdrawing?',
      confirm: 'Withdraw',
    },
    close: { open: 'Decline and close', title: 'Declining? Pick why', confirm: 'Decline and close' },
  };

/**
 * Ends a collab with a reason (docs/megowego-guide/collab-endings.md). Shows a button first; tapping it
 * opens the reasons, the note (required for Other and safety reasons) and what it does
 * to the trust score. `inline` skips the button and shows the form straight away. Reasons
 * with a suggested solution show it first (components/suggestions.tsx).
 */
export function EndCollab({
  collab,
  kind,
  onEnded,
  inline = false,
  extraWarning,
  restaurantHours = {},
  afterRefusal = false,
  initialReason = null,
  initialNote = '',
  startOpen = false,
}: {
  collab: Collab;
  kind: EndKind;
  onEnded: () => void;
  inline?: boolean;
  /** Shown above the score note, e.g. that closing removes access to the video. */
  extraWarning?: string;
  /** The restaurant's hours, so date pickers grey out closed days. */
  restaurantHours?: WeeklyAvailability;
  /** The other side refused this person's request: admins decide any penalty. */
  afterRefusal?: boolean;
  /** Open with this reason already picked (e.g. from a menu or hours warning). */
  initialReason?: string | null;
  initialNote?: string;
  startOpen?: boolean;
}) {
  const theme = useTheme();
  const copy = COPY[kind];
  const reasons = reasonsFor(kind, collab);
  const [open, setOpen] = useState(inline || startOpen);
  const [reason, setReason] = useState<string | null>(
    reasons.some((r) => r.code === initialReason) ? initialReason : null,
  );
  const [note, setNote] = useState(initialNote);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  /** Other offers still waiting after declining "not taking collabs" (case 1). */
  const [waiting, setWaiting] = useState(0);

  if (waiting) return <WaitingOffersPrompt count={waiting} onDone={onEnded} />;

  if (!open) {
    return (
      <Button label={copy.open} variant="secondary" onPress={() => setOpen(true)} />
    );
  }

  const label = (code: string | null) => reasons.find((r) => r.code === code)?.label;
  const safety = isSafetyReason(reason);
  const needsNote = noteRequired(reason);
  function reset() {
    setOpen(inline);
    setReason(null);
    setNote('');
    setMessage(null);
  }
  // After a refusal, the suggestions were already tried.
  const suggested = !afterRefusal && hasSuggestion(kind, reason, collab);
  const canSubmit =
    !busy && (copy.optional || reason !== null) && (!needsNote || note.trim().length > 0);

  async function submit() {
    setBusy(true);
    setMessage(null);
    try {
      const args = { collab: collab.id, reason, note: note.trim() || null };
      if (kind === 'decline_offer') await rpc('decline_offer', args);
      else if (kind === 'close') await rpc('review_video', { ...args, decision: 'close' });
      else await rpc('cancel_collab', args);
      if (kind === 'decline_offer' && reason === 'not_taking_collabs') {
        const others = await countWaitingOffers(collab.creator_id);
        if (others) {
          setWaiting(others);
          setBusy(false);
          return;
        }
      }
      onEnded();
    } catch (error) {
      setMessage(errorMessage(error));
      setBusy(false);
    }
  }

  const body = (
    <>
      <ThemedText type="smallBold">
        {copy.title}
        {copy.optional ? ' (optional)' : ''}
      </ThemedText>
      <ChipSelect
        options={reasons.map((r) => r.label)}
        selected={reason ? [label(reason)!] : []}
        onChange={(next) => {
          const picked = next.find((n) => n !== label(reason));
          setReason(reasons.find((r) => r.label === picked)?.code ?? null);
        }}
      />
      {safety ? (
        <View style={[styles.safety, { borderColor: theme.danger }]}>
          <ThemedText type="smallBold">{safetyPrompt(kind).title}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {safetyPrompt(kind).hint}
          </ThemedText>
        </View>
      ) : null}
      <TextField
        placeholder={
          safety
            ? 'What happened? (required)'
            : needsNote
              ? 'Say why (required)'
              : 'Add a note (optional)'
        }
        multiline
        maxLength={safety ? 4000 : 1000}
        value={note}
        onChangeText={setNote}
      />
      {suggested ? (
      <Suggestions
        collab={collab}
        kind={kind}
        reason={reason}
        note={note}
        restaurantHours={restaurantHours}
        onDone={onEnded}
        onClose={reset}
      />
      ) : null}
      {extraWarning ? (
        <ThemedText type="small" themeColor="textSecondary">
          {extraWarning}
        </ThemedText>
      ) : null}
      <ThemedText type="small" themeColor="textSecondary">
        {suggested ? 'If you ' + endAnywayLabel(kind).replace(/^(No, |Just )/, '').toLowerCase() + ': ' : ''}
        {scoreNote(kind, reason, afterRefusal)}
      </ThemedText>
      {message ? <Message>{message}</Message> : null}
      <View style={styles.buttons}>
        <Button label={busy ? 'Saving…' : suggested ? endAnywayLabel(kind) : copy.confirm}
          variant={suggested ? 'secondary' : 'primary'} disabled={!canSubmit} onPress={submit} />
        {!inline ? (
          <Button
            label="Never mind"
            variant="secondary"
            disabled={busy}
            onPress={reset}
          />
        ) : null}
      </View>
    </>
  );

  return inline ? body : <Card>{body}</Card>;
}

const styles = StyleSheet.create({
  safety: {
    borderWidth: 1,
    borderRadius: Spacing.two,
    padding: Spacing.two,
    gap: Spacing.one,
  },
  buttons: {
    gap: Spacing.two,
  },
});
