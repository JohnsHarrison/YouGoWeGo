// Requests for a change on a collab (migration 0045, docs/megowego-guide/collab-endings.md Parts 2–4):
// the other side answers; the asker can take it back, and after a refusal chooses to keep
// going on the original terms or end the collab (then admins decide any penalty).

import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { DatePicker } from '@/components/date-range-picker';
import { EndCollab } from '@/components/end-collab';
import { MenuItemGrid } from '@/components/menu-item-details';
import { Message } from '@/components/message';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { errorMessage } from '@/hooks/use-load';
import { useTheme } from '@/hooks/use-theme';
import { isOpenOn, type WeeklyAvailability } from '@/lib/availability';
import { addDays, formatDate, formatMoney, todayIso } from '@/lib/collab-status';
import { endReasonLabel } from '@/lib/end-reasons';
import { rpc } from '@/lib/supabase';
import type { Collab, CollabRequest, CompItemSnapshot, UserRole } from '@/lib/types';

function daysBetween(from: string, to: string) {
  return Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
}

/** The deadline after a new visit day, keeping the same gap (same rule as the database). */
function deadlineAfterVisit(collab: Collab, windowEnd: string) {
  const gap = daysBetween(collab.visit_window_end, collab.delivery_deadline);
  const moved = addDays(windowEnd > collab.visit_window_end ? windowEnd : collab.visit_window_end, gap);
  return moved > collab.delivery_deadline ? moved : collab.delivery_deadline;
}

function deadlineAfterSecondVisit(collab: Collab, day: string) {
  const gap = daysBetween(collab.visit_date ?? collab.visit_window_end, collab.delivery_deadline);
  const moved = addDays(day, gap);
  return moved > collab.delivery_deadline ? moved : collab.delivery_deadline;
}

/** A short description of what was asked for. */
export function describeRequest(r: CollabRequest) {
  switch (r.kind) {
    case 'new_dates':
      return `visiting on ${formatDate(r.proposed_date)} instead`;
    case 'propose_dates':
      return `new visit dates, ${formatDate(r.proposed_start)} – ${formatDate(r.proposed_end)}`;
    case 'more_time':
      return `more time, with the video due ${formatDate(r.proposed_deadline)}`;
    case 'film_again':
      return `coming back on ${formatDate(r.proposed_date)} to film again`;
    case 'swap_comp':
      return `changing the comp to ${r.comp_menu_name ?? 'a different comp list'}`;
    case 'cancel':
      return 'cancelling the collab by agreement';
  }
}

/** What stays in place after a refusal. */
function originalTerms(r: CollabRequest, collab: Collab) {
  switch (r.kind) {
    case 'new_dates':
    case 'propose_dates':
      return `The visit stays on ${formatDate(collab.visit_date)}.`;
    case 'more_time':
    case 'film_again':
      return `The video is still due ${formatDate(collab.delivery_deadline)}.`;
    case 'swap_comp':
      return 'The original comp stands: serve it as agreed, or cancel the visit.';
    case 'cancel':
      return 'The collab carries on as agreed.';
  }
}

export function ChangeRequests({
  collab,
  role,
  requests,
  names,
  restaurantHours,
  reload,
}: {
  collab: Collab;
  role: UserRole;
  requests: CollabRequest[];
  names: Record<string, string>;
  restaurantHours: WeeklyAvailability;
  reload: () => void;
}) {
  if (role === 'admin') {
    if (!requests.length) return null;
    return (
      <Card>
        <ThemedText type="smallBold">Requests on this collab</ThemedText>
        {requests.map((r) => (
          <ThemedText key={r.id} type="small" themeColor="textSecondary">
            {formatDate(r.created_at)} · The {r.from_side} asked for {describeRequest(r)}:{' '}
            {r.status === 'pending' ? 'waiting for an answer' : r.status}
            {r.note ? `. Note: “${r.note}”` : ''}
          </ThemedText>
        ))}
      </Card>
    );
  }

  const mySide = role === 'creator' ? 'creator' : 'restaurant';
  const otherName = names[role === 'creator' ? collab.restaurant_id : collab.creator_id];
  const shown = requests.filter(
    (r) =>
      r.status === 'pending' ||
      (r.status === 'declined' && r.from_side === mySide && !r.acknowledged_at),
  );
  if (!shown.length) return null;

  return (
    <View style={styles.list}>
      {shown.map((r) =>
        r.status === 'declined' ? (
          <Refused
            key={r.id}
            request={r}
            collab={collab}
            role={role}
            otherName={otherName}
            restaurantHours={restaurantHours}
            reload={reload}
          />
        ) : r.from_side === mySide ? (
          <Waiting key={r.id} request={r} otherName={otherName} reload={reload} />
        ) : (
          <Answer
            key={r.id}
            request={r}
            collab={collab}
            otherName={otherName}
            restaurantHours={restaurantHours}
            reload={reload}
          />
        ),
      )}
    </View>
  );
}

function useAct(reload: () => void) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  async function act(name: string, args: Record<string, unknown>) {
    setBusy(true);
    setMessage(null);
    try {
      await rpc(name, args);
      reload();
    } catch (error) {
      setMessage(errorMessage(error));
      setBusy(false);
    }
  }
  return { busy, act, error: message ? <Message>{message}</Message> : null };
}

function NoteLine({ note }: { note: string | null }) {
  return note ? <ThemedText type="small">Their note: “{note}”</ThemedText> : null;
}

/** The asker's own request, still waiting. */
function Waiting({
  request,
  otherName,
  reload,
}: {
  request: CollabRequest;
  otherName: string;
  reload: () => void;
}) {
  const { busy, act, error } = useAct(reload);
  return (
    <Card>
      <ThemedText type="smallBold">Waiting for {otherName}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        You asked for {describeRequest(request)}. Until they answer, the collab carries on as
        agreed.
      </ThemedText>
      {error}
      <Button
        label="Take back my request"
        variant="secondary"
        disabled={busy}
        onPress={() => act('withdraw_request', { request: request.id })}
      />
    </Card>
  );
}

/** The other side said no: keep going, or end the collab (admins decide). */
function Refused({
  request,
  collab,
  role,
  otherName,
  restaurantHours,
  reload,
}: {
  request: CollabRequest;
  collab: Collab;
  role: UserRole;
  otherName: string;
  restaurantHours: WeeklyAvailability;
  reload: () => void;
}) {
  const theme = useTheme();
  const { busy, act, error } = useAct(reload);
  const [ending, setEnding] = useState(false);
  const kind =
    role === 'restaurant'
      ? 'restaurant_before_visit'
      : collab.status === 'booked'
        ? 'creator_before_visit'
        : 'creator_after_visit';
  const canEnd =
    (role === 'restaurant' && collab.status === 'booked') ||
    (role === 'creator' &&
      ['booked', 'visited', 'revision_requested'].includes(collab.status));

  return (
    <Card style={[styles.alert, { borderColor: theme.danger }]}>
      <ThemedText type="smallBold">
        {otherName} said no to {describeRequest(request)}
      </ThemedText>
      <ThemedText type="small">{originalTerms(request, collab)}</ThemedText>
      {error}
      {ending ? (
        <EndCollab
          collab={collab}
          kind={kind}
          onEnded={reload}
          restaurantHours={restaurantHours}
          afterRefusal
          initialReason={request.reason}
          startOpen
        />
      ) : (
        <>
          <Button
            label={request.kind === 'swap_comp' ? 'Serve the original comp' : 'Keep going'}
            disabled={busy}
            onPress={() => act('acknowledge_request', { request: request.id })}
          />
          {canEnd ? (
            <Button
              label="End the collab"
              variant="secondary"
              disabled={busy}
              onPress={() => setEnding(true)}
            />
          ) : null}
          <ThemedText type="small" themeColor="textSecondary">
            If you end it now, an admin decides whether it affects anyone&apos;s trust score,
            including theirs for saying no.
          </ThemedText>
        </>
      )}
    </Card>
  );
}

/** The other side's request, for this side to answer. */
function Answer({
  request,
  collab,
  otherName,
  restaurantHours,
  reload,
}: {
  request: CollabRequest;
  collab: Collab;
  otherName: string;
  restaurantHours: WeeklyAvailability;
  reload: () => void;
}) {
  const theme = useTheme();
  const { busy, act, error } = useAct(reload);
  const [day, setDay] = useState<string | null>(null);
  const [withdrawing, setWithdrawing] = useState(false);
  const answer = (accept: boolean, chosen?: string | null) =>
    act('answer_request', { request: request.id, accept, chosen_date: chosen ?? null });
  const r = request;

  if (r.kind === 'swap_comp') {
    return (
      <Card style={[styles.alert, { borderColor: theme.accent }]}>
        <ThemedText type="smallBold">
          {otherName} wants to change your comp for {formatDate(collab.visit_date)}
        </ThemedText>
        <NoteLine note={r.note} />
        <View style={styles.compare}>
          <CompColumn title="Now" items={collab.comp_items} total={collab.comp_total_cents} />
          <CompColumn
            title="Instead"
            items={r.comp_items ?? []}
            total={r.comp_total_cents ?? 0}
          />
        </View>
        <ThemedText type="small" themeColor="textSecondary">
          Until you answer, the original comp stands.
        </ThemedText>
        {error}
        {withdrawing ? (
          <EndCollab
            collab={collab}
            kind="creator_before_visit"
            onEnded={reload}
            initialReason="comp_changed"
            startOpen
          />
        ) : (
          <>
            <Button label="Accept the change" disabled={busy} onPress={() => answer(true)} />
            <Button
              label="Keep the original"
              variant="secondary"
              disabled={busy}
              onPress={() => answer(false)}
            />
            <Button
              label="Withdraw from the collab"
              variant="secondary"
              disabled={busy}
              onPress={() => setWithdrawing(true)}
            />
            <ThemedText type="small" themeColor="textSecondary">
              Withdrawing because the comp changed doesn&apos;t affect your trust score.
            </ThemedText>
          </>
        )}
      </Card>
    );
  }

  if (r.kind === 'propose_dates') {
    const today = todayIso();
    const first = r.proposed_start! > today ? r.proposed_start! : today;
    return (
      <Card style={[styles.alert, { borderColor: theme.accent }]}>
        <ThemedText type="smallBold">
          {otherName} can&apos;t host you on {formatDate(collab.visit_date)}
        </ThemedText>
        <ThemedText type="small">
          They can host you {formatDate(r.proposed_start)} – {formatDate(r.proposed_end)}. Pick a
          day, or keep your visit as booked.
        </ThemedText>
        <NoteLine note={r.note} />
        <DatePicker
          value={day}
          onChange={setDay}
          minDate={first}
          maxDate={r.proposed_end!}
          isClosed={(d) => !isOpenOn(restaurantHours, d)}
          describe={(d) => `Visit on ${formatDate(d)}`}
        />
        {day ? (
          <ThemedText type="small" themeColor="textSecondary">
            Your video would be due {formatDate(deadlineAfterVisit(collab, r.proposed_end!))}.
          </ThemedText>
        ) : null}
        {error}
        <Button
          label={day ? `Move my visit to ${formatDate(day)}` : 'Pick a day'}
          disabled={busy || !day}
          onPress={() => answer(true, day)}
        />
        <Button
          label={`Keep my visit on ${formatDate(collab.visit_date)}`}
          variant="secondary"
          disabled={busy}
          onPress={() => answer(false)}
        />
      </Card>
    );
  }

  if (r.kind === 'cancel') {
    // "You asked me to cancel": the answer confirms or denies it.
    const confirming = r.reason === 'restaurant_asked' || r.reason === 'creator_asked';
    return (
      <Card style={[styles.alert, { borderColor: theme.accent }]}>
        <ThemedText type="smallBold">{otherName} asks to cancel this collab by agreement</ThemedText>
        <ThemedText type="small">
          {confirming
            ? 'They say you asked them to cancel.'
            : `Reason: ${endReasonLabel(r.reason) ?? 'not given'}.`}
        </ThemedText>
        <NoteLine note={r.note} />
        <ThemedText type="small" themeColor="textSecondary">
          If you agree, it ends with no penalty for either of you. If you keep it, it carries on
          as agreed.
          {confirming ? " If you didn't ask, an admin is told." : ''}
        </ThemedText>
        {error}
        <Button
          label={confirming ? 'Yes, I asked: cancel it' : 'Agree to cancel'}
          disabled={busy}
          onPress={() => answer(true)}
        />
        <Button
          label={confirming ? "I didn't ask: keep the collab" : 'Keep the collab'}
          variant="secondary"
          disabled={busy}
          onPress={() => answer(false)}
        />
      </Card>
    );
  }

  let text = '';
  if (r.kind === 'new_dates') {
    text = `${otherName} can't make ${formatDate(collab.visit_date)} and asks to visit on ${formatDate(r.proposed_date)} instead. Accepting extends your visit window to that day, and the video would be due ${formatDate(deadlineAfterVisit(collab, r.proposed_date!))}.`;
  } else if (r.kind === 'more_time') {
    text = `${otherName} asks for more time: the video due ${formatDate(r.proposed_deadline)} instead of ${formatDate(collab.delivery_deadline)}. You can extend a deadline once.`;
  } else {
    text = `${otherName}'s footage didn't turn out. They ask to come back on ${formatDate(r.proposed_date)} to film again, with the video due ${formatDate(deadlineAfterSecondVisit(collab, r.proposed_date!))}.`;
  }

  return (
    <Card style={[styles.alert, { borderColor: theme.accent }]}>
      <ThemedText type="smallBold">{otherName} asked for a change</ThemedText>
      <ThemedText type="small">{text}</ThemedText>
      <NoteLine note={r.note} />
      {error}
      <Button label="Accept" disabled={busy} onPress={() => answer(true)} />
      <Button label="Say no" variant="secondary" disabled={busy} onPress={() => answer(false)} />
      <ThemedText type="small" themeColor="textSecondary">
        If you say no, the collab carries on as agreed.
      </ThemedText>
    </Card>
  );
}

function CompColumn({
  title,
  items,
  total,
}: {
  title: string;
  items: CompItemSnapshot[];
  total: number;
}) {
  return (
    <View style={styles.column}>
      <ThemedText type="smallBold">{title}</ThemedText>
      <MenuItemGrid items={items} />
      <ThemedText type="small">Comp value: {formatMoney(total)}</ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: Spacing.three,
  },
  alert: {
    borderWidth: 2,
    gap: Spacing.two,
  },
  compare: {
    gap: Spacing.three,
  },
  column: {
    gap: Spacing.one,
  },
});
