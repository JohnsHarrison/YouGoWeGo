// Stage 3 of how collabs end (docs/megowego-guide/collab-endings.md, migration 0046): cancelling by
// agreement (case 13) and the missed-visit steps (case 7).

import { useState } from 'react';
import { StyleSheet } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { ChipSelect } from '@/components/chip-select';
import { DatePicker } from '@/components/date-range-picker';
import { Message } from '@/components/message';
import { Suggestions } from '@/components/suggestions';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { errorMessage } from '@/hooks/use-load';
import { useTheme } from '@/hooks/use-theme';
import { isOpenOn, type WeeklyAvailability } from '@/lib/availability';
import { addDays, formatDate, todayIso } from '@/lib/collab-status';
import { AGREED_CANCEL_REASONS, type EndKind } from '@/lib/end-reasons';
import { rpc } from '@/lib/supabase';
import type { Collab, UserRole } from '@/lib/types';

function useAct(onDone: () => void) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  async function act(name: string, args: Record<string, unknown>) {
    setBusy(true);
    setMessage(null);
    try {
      await rpc(name, args);
      onDone();
    } catch (error) {
      setMessage(errorMessage(error));
      setBusy(false);
    }
  }
  return { busy, act, error: message ? <Message>{message}</Message> : null };
}

// Case 13 ------------------------------------------------------------------------------

/** The fix to try first for a case 13 reason, as an ending kind and reason. */
function fixFor(
  reason: string | null,
  role: UserRole,
  collab: Collab,
): { kind: EndKind; reason: string } | null {
  const booked = collab.status === 'booked';
  const creator = role === 'creator';
  if (reason === 'scheduling' && booked) {
    return creator
      ? { kind: 'creator_before_visit', reason: 'schedule_changed' }
      : { kind: 'restaurant_before_visit', reason: 'closed_that_day' };
  }
  if (reason === 'closure' && booked && !creator) {
    return { kind: 'restaurant_before_visit', reason: 'closed_that_day' };
  }
  if (reason === 'personal_emergency' && creator) {
    if (booked) return { kind: 'creator_before_visit', reason: 'schedule_changed' };
    if (!collab.deadline_extended) return { kind: 'creator_after_visit', reason: 'cant_meet_deadline' };
  }
  if (reason === 'comp_unavailable' && booked && !creator) {
    return { kind: 'restaurant_before_visit', reason: 'cant_serve_comp' };
  }
  return null;
}

/**
 * Ask the other side to cancel together (case 13). If they agree, it ends grey with no
 * penalty. After the visit it's the only way out for the restaurant (case 10).
 */
export function CancelByAgreement({
  collab,
  role,
  restaurantHours,
  onDone,
}: {
  collab: Collab;
  role: UserRole;
  restaurantHours: WeeklyAvailability;
  onDone: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const { busy, act, error } = useAct(() => {
    setOpen(false);
    onDone();
  });
  const afterVisit = collab.status !== 'booked';

  if (!open) {
    return <Button label="Cancel by agreement" variant="secondary" onPress={() => setOpen(true)} />;
  }

  const label = (code: string | null) => AGREED_CANCEL_REASONS.find((r) => r.code === code)?.label;
  const fix = fixFor(reason, role, collab);
  const needsNote = reason === 'other';

  return (
    <Card>
      <ThemedText type="smallBold">Cancel by agreement</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {role === 'restaurant' && afterVisit
          ? "You can't cancel after the visit, because the creator is doing the work. You can ask them to agree to cancel."
          : 'For when something came up that isn’t anyone’s fault. The other side is asked to agree. If they do, it ends with no penalty for either of you. If not, it carries on as agreed.'}
      </ThemedText>
      <ThemedText type="smallBold">Why?</ThemedText>
      <ChipSelect
        options={AGREED_CANCEL_REASONS.map((r) => r.label)}
        selected={reason ? [label(reason)!] : []}
        onChange={(next) => {
          const picked = next.find((n) => n !== label(reason));
          setReason(AGREED_CANCEL_REASONS.find((r) => r.label === picked)?.code ?? null);
        }}
      />
      <TextField
        placeholder={needsNote ? 'Say why (required)' : 'Add a note (optional)'}
        multiline
        maxLength={1000}
        value={note}
        onChangeText={setNote}
      />
      {fix ? (
        <Suggestions
          collab={collab}
          kind={fix.kind}
          reason={fix.reason}
          note={note}
          restaurantHours={restaurantHours}
          onDone={onDone}
          onClose={() => setOpen(false)}
        />
      ) : null}
      {error}
      <Button
        label={busy ? 'Sending…' : fix ? 'No, ask them to cancel' : 'Ask them to cancel'}
        variant={fix ? 'secondary' : 'primary'}
        disabled={busy || !reason || (needsNote && !note.trim())}
        onPress={() =>
          act('request_change', {
            collab: collab.id,
            request_kind: 'cancel',
            reason,
            note: note.trim() || null,
          })
        }
      />
      <Button
        label="Never mind"
        variant="secondary"
        disabled={busy}
        onPress={() => {
          setOpen(false);
          setReason(null);
          setNote('');
        }}
      />
    </Card>
  );
}

// Case 7 -------------------------------------------------------------------------------

/** The restaurant, once the visit day has come: did they come in? */
export function VisitCheck({
  collab,
  creatorName,
  onDone,
}: {
  collab: Collab;
  creatorName: string;
  onDone: () => void;
}) {
  const today = todayIso();
  const { busy, act, error } = useAct(onDone);
  const [choice, setChoice] = useState<'another_day' | 'no_show' | null>(null);
  const [note, setNote] = useState('');
  // If the window has no days left, the restaurant picks a new last day.
  const needsNewEnd = collab.visit_window_end < today;
  const [lastDay, setLastDay] = useState<string | null>(
    needsNewEnd ? addDays(today, 7) : collab.visit_window_end,
  );

  const reportNoShow = (
    <>
      <TextField
        placeholder="What happened? (optional)"
        multiline
        maxLength={1000}
        value={note}
        onChangeText={setNote}
      />
      <ThemedText type="small" themeColor="textSecondary">
        A no-show takes 0.5 off {creatorName}&apos;s trust score. They can dispute it within 7
        days, and an admin decides.
      </ThemedText>
      <Button
        label={busy ? 'Saving…' : 'Report a no-show'}
        disabled={busy}
        onPress={() =>
          act('confirm_visit', { collab: collab.id, showed_up: false, note: note.trim() || null })
        }
      />
    </>
  );

  if (collab.rebook_needed) {
    const timeUp = collab.visit_window_end < today;
    return (
      <Card>
        <ThemedText type="smallBold">
          {timeUp ? `${creatorName} didn't pick another day` : `Waiting for ${creatorName}`}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {timeUp
            ? `You gave them until ${formatDate(collab.visit_window_end)} to come in.`
            : `You gave them another day. They have until ${formatDate(collab.visit_window_end)} to pick one.`}
        </ThemedText>
        {timeUp ? reportNoShow : null}
        {error}
      </Card>
    );
  }

  return (
    <Card>
      <ThemedText type="smallBold">Did they come in?</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        Confirm by {formatDate(addDays(collab.visit_date!, 3))}. After that it counts as a
        missed deadline on your rating.
      </ThemedText>
      <Button
        label="Yes, they visited"
        disabled={busy}
        onPress={() => act('confirm_visit', { collab: collab.id, showed_up: true })}
      />
      {!collab.another_day_given ? (
        <Button
          label="No: give them another day"
          variant={choice === 'another_day' ? 'primary' : 'secondary'}
          disabled={busy}
          onPress={() => setChoice('another_day')}
        />
      ) : null}
      {choice === 'another_day' ? (
        <>
          <ThemedText type="small" themeColor="textSecondary">
            {creatorName} picks another day to come in
            {needsNewEnd ? '. Pick the last day they can come:' : ` by ${formatDate(collab.visit_window_end)}, or pick a later last day:`}{' '}
            No penalty if they come in. If they miss it too, you can report a no-show. You can
            only do this once.
          </ThemedText>
          <DatePicker
            value={lastDay}
            onChange={setLastDay}
            minDate={today}
            describe={(day) => `Until ${formatDate(day)}`}
          />
          <Button
            label={busy ? 'Saving…' : `Give them until ${formatDate(lastDay)}`}
            disabled={busy || !lastDay}
            onPress={() => act('give_another_day', { collab: collab.id, last_day: lastDay })}
          />
        </>
      ) : null}
      <Button
        label="No-show"
        variant={choice === 'no_show' ? 'primary' : 'secondary'}
        disabled={busy}
        onPress={() => setChoice('no_show')}
      />
      {choice === 'no_show' ? reportNoShow : null}
      {error}
    </Card>
  );
}

/** The creator, after missing the visit: pick the other day the restaurant gave. */
export function PickAnotherDay({
  collab,
  restaurantName,
  restaurantHours,
  onDone,
}: {
  collab: Collab;
  restaurantName: string;
  restaurantHours: WeeklyAvailability;
  onDone: () => void;
}) {
  const theme = useTheme();
  const today = todayIso();
  const [day, setDay] = useState<string | null>(null);
  const { busy, act, error } = useAct(onDone);
  const first = collab.visit_window_start > today ? collab.visit_window_start : today;
  const timeUp = collab.visit_window_end < today;

  return (
    <Card style={[styles.alert, { borderColor: theme.danger }]}>
      <ThemedText type="smallBold">You missed your visit on {formatDate(collab.visit_date)}</ThemedText>
      {timeUp ? (
        <ThemedText type="small">
          The time to pick another day has passed. {restaurantName} can now report a no-show.
        </ThemedText>
      ) : (
        <>
          <ThemedText type="small">
            {restaurantName} is giving you another day. Pick one by{' '}
            {formatDate(collab.visit_window_end)}. If you miss it too, it counts as a no-show.
          </ThemedText>
          <DatePicker
            value={day}
            onChange={setDay}
            minDate={first}
            maxDate={collab.visit_window_end}
            isClosed={(d) => !isOpenOn(restaurantHours, d)}
            describe={(d) => `Visit on ${formatDate(d)}`}
          />
          <Button
            label={busy ? 'Saving…' : 'Book this day'}
            disabled={busy || !day}
            onPress={() => act('reschedule_visit', { collab: collab.id, new_visit_date: day })}
          />
        </>
      )}
      {error}
    </Card>
  );
}

const styles = StyleSheet.create({
  alert: {
    borderWidth: 2,
    gap: Spacing.two,
  },
});
