import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { ChipSelect } from '@/components/chip-select';
import { DatePicker, DateRangePicker } from '@/components/date-range-picker';
import { Message } from '@/components/message';
import { Section } from '@/components/section';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { errorMessage } from '@/hooks/use-load';
import { useTheme } from '@/hooks/use-theme';
import { formatDate, todayIso } from '@/lib/collab-status';
import { ADMIN_CANCEL_REASONS } from '@/lib/end-reasons';
import { rpc } from '@/lib/supabase';
import type { Collab } from '@/lib/types';

const OPEN = ['offered', 'booked', 'visited', 'delivered', 'revision_requested'];
// Cancelling by agreement (case 13) only exists while a visit is booked or a video is due.
const AGREEMENT_OPEN = ['booked', 'visited', 'revision_requested'];

type Penalty = 'none' | 'creator' | 'restaurant';
type Step = 'choose' | 'cancel' | 'fix';

/**
 * Case 16: an admin steps in on one open collab. A dispute first offers "suggest cancel by
 * agreement"; a platform error first offers fixing the dates. Cancelling ends the collab red
 * as "Cancelled by MeGoWeGo", and the admin picks who (if anyone) loses 0.5.
 */
export function AdminCollabTools({
  collab,
  names,
  onDone,
}: {
  collab: Collab;
  names: Record<string, string>;
  onDone: () => void;
}) {
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<string | null>(null);
  const [step, setStep] = useState<Step>('choose');
  const [penalty, setPenalty] = useState<Penalty>('none');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  // Date fixes start from the collab's current dates.
  const [windowStart, setWindowStart] = useState<string | null>(collab.visit_window_start);
  const [windowEnd, setWindowEnd] = useState<string | null>(collab.visit_window_end);
  const [visitDay, setVisitDay] = useState<string | null>(collab.visit_date);
  const [deadline, setDeadline] = useState<string | null>(collab.delivery_deadline);

  if (!OPEN.includes(collab.status)) return null;

  const creator = names[collab.creator_id] ?? 'the creator';
  const restaurant = names[collab.restaurant_id] ?? 'the restaurant';
  const penaltyOptions: { code: Penalty; label: string }[] = [
    { code: 'none', label: 'No penalty' },
    { code: 'creator', label: `−0.5 to ${creator}` },
    { code: 'restaurant', label: `−0.5 to ${restaurant}` },
  ];

  async function act(name: string, args: Record<string, unknown>, after: string) {
    setBusy(true);
    setMessage(null);
    try {
      await rpc(name, { collab: collab.id, ...args });
      setDone(after);
      onDone();
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  function pickReason(code: string | null) {
    setReason(code);
    setMessage(null);
    // Dispute and platform error offer something to try first; the rest go straight to cancel.
    setStep(code === 'dispute' || code === 'platform_error' ? 'choose' : 'cancel');
  }

  function close() {
    setOpen(false);
    setReason(null);
    setStep('choose');
    setPenalty('none');
    setNote('');
    setMessage(null);
  }

  const noteNeeded = reason === 'other';
  const labelOf = (code: string | null) => ADMIN_CANCEL_REASONS.find((r) => r.code === code)?.label;
  const today = todayIso();
  const canSuggest = AGREEMENT_OPEN.includes(collab.status);
  const showVisitDay = collab.status === 'booked' || Boolean(collab.visit_date);

  return (
    <Section title="Admin tools">
      <View style={[styles.box, { borderColor: theme.danger }]}>
        {done ? <Message>{done}</Message> : null}
        {!open ? (
          <Button label="Step in on this collab" variant="secondary" onPress={() => setOpen(true)} />
        ) : (
          <>
            <ThemedText type="smallBold">Why are you stepping in?</ThemedText>
            <ChipSelect
              options={ADMIN_CANCEL_REASONS.map((r) => r.label)}
              selected={reason ? [labelOf(reason)!] : []}
              onChange={(next) => {
                const picked = next.find((n) => n !== labelOf(reason));
                pickReason(ADMIN_CANCEL_REASONS.find((r) => r.label === picked)?.code ?? null);
              }}
            />

            {reason === 'dispute' && step === 'choose' ? (
              <>
                <ThemedText type="small" themeColor="textSecondary">
                  {canSuggest
                    ? 'Try this first: ask both sides to cancel by agreement. Nobody loses points if they both agree.'
                    : 'Cancelling by agreement is only possible while a visit is booked or a video is due, so cancel here instead.'}
                </ThemedText>
                {canSuggest ? (
                  <Button
                    label={busy ? 'Sending…' : 'Suggest cancel by agreement'}
                    disabled={busy}
                    onPress={() =>
                      act(
                        'admin_suggest_agreement',
                        {},
                        'Both sides were asked to cancel by agreement.',
                      )
                    }
                  />
                ) : null}
                <Button label="Cancel now instead" variant="secondary" onPress={() => setStep('cancel')} />
              </>
            ) : null}

            {reason === 'platform_error' && step === 'choose' ? (
              <>
                <ThemedText type="small" themeColor="textSecondary">
                  Try this first: fix the collab&apos;s dates so it can carry on.
                </ThemedText>
                <Button label="Fix the collab" onPress={() => setStep('fix')} />
                <Button label="Cancel now instead" variant="secondary" onPress={() => setStep('cancel')} />
              </>
            ) : null}

            {step === 'fix' ? (
              <>
                <ThemedText type="smallBold">Visit window</ThemedText>
                <DateRangePicker
                  start={windowStart}
                  end={windowEnd}
                  // Admins may need to keep a window that has already started.
                  minDate={collab.visit_window_start < today ? collab.visit_window_start : today}
                  onChange={(s, e) => {
                    setWindowStart(s);
                    setWindowEnd(e);
                  }}
                />
                {showVisitDay ? (
                  <>
                    <ThemedText type="smallBold">Visit day</ThemedText>
                    <DatePicker
                      value={visitDay}
                      onChange={setVisitDay}
                      minDate={windowStart ?? undefined}
                      maxDate={windowEnd ?? undefined}
                      describe={(d) => `Visit on ${formatDate(d)}`}
                    />
                  </>
                ) : null}
                <ThemedText type="smallBold">Video due</ThemedText>
                <DatePicker
                  value={deadline}
                  onChange={setDeadline}
                  minDate={windowEnd ?? undefined}
                  describe={(d) => `Due ${formatDate(d)}`}
                />
                <Button
                  label={busy ? 'Saving…' : 'Save the new dates'}
                  disabled={busy || !windowStart || !windowEnd || !deadline}
                  onPress={() =>
                    act(
                      'admin_fix_dates',
                      {
                        window_start: windowStart,
                        window_end: windowEnd,
                        visit_day: showVisitDay ? visitDay : null,
                        deadline,
                      },
                      'Dates fixed. Both sides were told.',
                    )
                  }
                />
                <Button label="Cancel now instead" variant="secondary" onPress={() => setStep('cancel')} />
              </>
            ) : null}

            {reason && step === 'cancel' ? (
              <>
                <ThemedText type="small" themeColor="textSecondary">
                  The collab ends now and shows as &quot;Cancelled by MeGoWeGo&quot;. Neither side
                  sees the reason.
                </ThemedText>
                <ThemedText type="smallBold">Penalty</ThemedText>
                <ChipSelect
                  options={penaltyOptions.map((p) => p.label)}
                  selected={[penaltyOptions.find((p) => p.code === penalty)!.label]}
                  onChange={(next) => {
                    const picked = next.find(
                      (n) => n !== penaltyOptions.find((p) => p.code === penalty)!.label,
                    );
                    const found = penaltyOptions.find((p) => p.label === picked);
                    if (found) setPenalty(found.code);
                  }}
                />
                <TextField
                  placeholder={noteNeeded ? 'What happened? (required)' : 'Note for the review (optional)'}
                  multiline
                  value={note}
                  onChangeText={setNote}
                />
                <Button
                  label={busy ? 'Cancelling…' : 'Cancel this collab'}
                  disabled={busy || (noteNeeded && !note.trim())}
                  onPress={() =>
                    act(
                      'admin_cancel_collab',
                      { reason, note: note.trim() || null, penalty },
                      'Collab cancelled. Both sides were told.',
                    )
                  }
                />
              </>
            ) : null}

            {message ? <Message>{message}</Message> : null}
            <Button label="Close" variant="secondary" disabled={busy} onPress={close} />
          </>
        )}
      </View>
    </Section>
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
