// "Try this instead": the suggested solutions shown when someone picks a reason to end a
// collab (docs/megowego-guide/collab-endings.md, Part 2 and Part 3; migration 0045). Each choice either
// fixes the problem straight away (moving the visit, raising the budget) or asks the other
// side for a change (collab_requests), and the collab keeps going until they answer.

import { type Href, router } from 'expo-router';
import { type ReactNode, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { ChipSelect } from '@/components/chip-select';
import { DatePicker, DateRangePicker } from '@/components/date-range-picker';
import { Message } from '@/components/message';
import { MoneyField } from '@/components/money-field';
import { ThemedText } from '@/components/themed-text';
import { VideoUpload } from '@/components/video-upload';
import { countWaitingOffers, WaitingOffersPrompt } from '@/components/waiting-offers';
import { Spacing } from '@/constants/theme';
import { errorMessage, unwrap, useLoad } from '@/hooks/use-load';
import { useTheme } from '@/hooks/use-theme';
import { isOpenOn, type WeeklyAvailability } from '@/lib/availability';
import { loadBudget } from '@/lib/budget';
import { addDays, formatDate, formatMoney, todayIso } from '@/lib/collab-status';
import { COMP_LIST_SELECT, type CompListWithCosts, compListTotals } from '@/lib/comp-lists';
import type { EndKind } from '@/lib/end-reasons';
import { rpc, supabase } from '@/lib/supabase';
import type { Collab, DeclineReply } from '@/lib/types';

export type SuggestionProps = {
  collab: Collab;
  kind: EndKind;
  reason: string | null;
  /** The note typed in the ending card; some choices send it along. */
  note: string;
  restaurantHours: WeeklyAvailability;
  /** Something changed: reload the collab. */
  onDone: () => void;
  /** Close the ending card (the collab carries on). */
  onClose: () => void;
};

/** Whether this reason has a suggestion to show, which changes the main button's label. */
export function hasSuggestion(kind: EndKind, reason: string | null, collab: Collab) {
  if (!reason) return false;
  switch (kind) {
    case 'decline_offer':
      return ['wrong_food', 'comp_too_small', 'dates_dont_work', 'terms', 'not_taking_collabs'].includes(
        reason,
      );
    case 'withdraw_offer':
      return reason === 'change_offer' || reason === 'plans_changed';
    case 'creator_before_visit':
      return ['schedule_changed', 'emergency', 'restaurant_asked'].includes(reason);
    case 'restaurant_before_visit':
      return [
        'closed_that_day',
        'short_staffed',
        'cant_serve_comp',
        'pausing_collabs',
        'creator_asked',
      ].includes(reason);
    case 'creator_after_visit':
      // An emergency can always be cancelled by agreement (stage 3).
      if (reason === 'emergency') return true;
      if (reason === 'cant_meet_deadline') return !collab.deadline_extended;
      if (reason === 'cant_make_changes') return collab.status === 'revision_requested';
      if (reason === 'footage_lost') return !collab.second_visit_date;
      return false;
    case 'close':
      // One more chance only after the first revision; the final version can only close.
      return collab.revision_count === 1;
  }
}

/** The label for the main "end it anyway" button when a suggestion is shown. */
export function endAnywayLabel(kind: EndKind) {
  switch (kind) {
    case 'decline_offer':
      return 'Just decline';
    case 'withdraw_offer':
      return 'Just withdraw';
    case 'creator_before_visit':
    case 'creator_after_visit':
      return 'No, withdraw';
    case 'restaurant_before_visit':
      return 'No, cancel the visit';
    case 'close':
      return 'Close the collab';
  }
}

/** The suggestions for the chosen reason, or nothing. */
export function Suggestions(props: SuggestionProps) {
  const theme = useTheme();
  if (!hasSuggestion(props.kind, props.reason, props.collab)) return null;
  return (
    <View style={[styles.box, { borderColor: theme.accent }]}>
      <ThemedText type="smallBold">
        {props.kind === 'decline_offer' ? 'Want to tell them what would work?' : 'Try this instead'}
      </ThemedText>
      <SuggestionChoices {...props} />
    </View>
  );
}

function SuggestionChoices(props: SuggestionProps) {
  const { kind, reason } = props;
  if (kind === 'decline_offer') {
    if (reason === 'wrong_food') return <AskForDishes {...props} />;
    if (reason === 'comp_too_small') {
      return (
        <ReplyWithNote
          {...props}
          reply={{ type: 'bigger_comp' }}
          label="Decline and ask for a bigger comp"
          hint="Say in the note what you'd need. The restaurant can send a new offer."
        />
      );
    }
    if (reason === 'dates_dont_work') return <SuggestDates {...props} />;
    if (reason === 'terms') {
      return (
        <ReplyWithNote
          {...props}
          reply={{ type: 'terms' }}
          label="Decline and say which terms"
          hint="Say in the note which terms you don't agree with. The restaurant can adjust them and send a new offer."
        />
      );
    }
    if (reason === 'not_taking_collabs') return <TakeABreak {...props} />;
  }
  if (kind === 'withdraw_offer') {
    if (reason === 'change_offer') {
      return (
        <>
          <ThemedText type="small" themeColor="textSecondary">
            The offer builder opens with this offer filled in. When you send the edited
            version, it replaces this one.
          </ThemedText>
          <Button
            label="Edit and resend"
            onPress={() =>
              router.push({
                pathname: '/offer/new',
                params: { creator: props.collab.creator_id, replace: props.collab.id },
              })
            }
          />
        </>
      );
    }
    if (reason === 'plans_changed') {
      return <RaiseBudget {...props} keepText="The offer stays open." />;
    }
  }
  if (kind === 'creator_before_visit') {
    if (reason === 'restaurant_asked') return <AgreeToCancel {...props} />;
    if (reason === 'emergency') {
      return (
        <>
          <NewVisitDay {...props} />
          <AgreeToCancel {...props} />
        </>
      );
    }
    return <NewVisitDay {...props} />;
  }
  if (kind === 'restaurant_before_visit') {
    if (reason === 'creator_asked') return <AgreeToCancel {...props} />;
    if (reason === 'cant_serve_comp') return <SwapComp {...props} />;
    if (reason === 'pausing_collabs') {
      return <RaiseBudget {...props} keepText="The visit goes ahead." />;
    }
    return <ProposeDates {...props} />;
  }
  if (kind === 'creator_after_visit') {
    if (reason === 'cant_make_changes') {
      return (
        <>
          <ThemedText type="small" themeColor="textSecondary">
            Deliver what I can: upload a version with a note saying what you couldn&apos;t
            change. The restaurant reviews it as normal and may approve it.
          </ThemedText>
          <VideoUpload collabId={props.collab.id} onDelivered={props.onDone} withNote />
        </>
      );
    }
    if (reason === 'footage_lost') return <FilmAgain {...props} />;
    if (reason === 'emergency') {
      return (
        <>
          {!props.collab.deadline_extended ? <MoreTime {...props} /> : null}
          <AgreeToCancel {...props} />
        </>
      );
    }
    return <MoreTime {...props} />;
  }
  if (kind === 'close') return <OneMoreChance {...props} />;
  return null;
}

/** Shared busy/error handling for a suggestion's button. */
function useAction(onSuccess: () => void) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setMessage(null);
    try {
      await action();
      onSuccess();
    } catch (error) {
      setMessage(errorMessage(error));
      setBusy(false);
    }
  }
  const error = message ? <Message>{message}</Message> : null;
  return { busy, run, error };
}

function declineWith(props: SuggestionProps, reply: DeclineReply | null) {
  return rpc('decline_offer', {
    collab: props.collab.id,
    reason: props.reason,
    note: props.note.trim() || null,
    reply,
  });
}

function requestChange(props: SuggestionProps, kind: string, fields: Record<string, unknown>) {
  return rpc('request_change', {
    collab: props.collab.id,
    request_kind: kind,
    reason: props.reason,
    note: props.note.trim() || null,
    ...fields,
  });
}

function Hint({ children }: { children: ReactNode }) {
  return (
    <ThemedText type="small" themeColor="textSecondary">
      {children}
    </ThemedText>
  );
}

// Case 1 -------------------------------------------------------------------------------

type MenuDish = {
  id: string;
  name: string;
  price_cents: number;
  variants: { label: string; price_cents: number }[];
};

function AskForDishes(props: SuggestionProps) {
  const { state } = useLoad(
    async () => ((await rpc('collab_menu', { collab: props.collab.id })) as MenuDish[]) ?? [],
    [props.collab.id],
  );
  const [picked, setPicked] = useState<string[]>([]);
  const { busy, run, error } = useAction(props.onDone);
  const dishes = state.status === 'ready' ? state.data : [];
  const price = (d: MenuDish) =>
    d.variants.length
      ? `from ${formatMoney(Math.min(...d.variants.map((v) => v.price_cents)))}`
      : formatMoney(d.price_cents);
  const labelOf = (d: MenuDish) => `${d.name} · ${price(d)}`;

  return (
    <>
      <Hint>
        Pick the dishes from their menu you&apos;d rather feature. The offer is declined and the
        restaurant can send a new one.
      </Hint>
      {state.status === 'loading' ? <Hint>Loading their menu…</Hint> : null}
      {state.status === 'ready' && dishes.length === 0 ? (
        <Hint>This restaurant hasn&apos;t added a menu yet. Name the dishes in the note instead.</Hint>
      ) : null}
      {dishes.length ? (
        <ChipSelect
          options={dishes.map(labelOf)}
          selected={dishes.filter((d) => picked.includes(d.name)).map(labelOf)}
          onChange={(next) =>
            setPicked(dishes.filter((d) => next.includes(labelOf(d))).map((d) => d.name))
          }
        />
      ) : null}
      {error}
      <Button
        label={busy ? 'Sending…' : 'Decline and ask for these dishes'}
        disabled={busy || picked.length === 0}
        onPress={() => run(() => declineWith(props, { type: 'dishes', dishes: picked }))}
      />
    </>
  );
}

function ReplyWithNote({
  reply,
  label,
  hint,
  ...props
}: SuggestionProps & { reply: DeclineReply; label: string; hint: string }) {
  const { busy, run, error } = useAction(props.onDone);
  return (
    <>
      <Hint>{hint}</Hint>
      {error}
      <Button
        label={busy ? 'Sending…' : label}
        disabled={busy || !props.note.trim()}
        onPress={() => run(() => declineWith(props, reply))}
      />
    </>
  );
}

function SuggestDates(props: SuggestionProps) {
  const today = todayIso();
  const [start, setStart] = useState<string | null>(null);
  const [end, setEnd] = useState<string | null>(null);
  const { busy, run, error } = useAction(props.onDone);
  return (
    <>
      <Hint>Tap the first and last day you&apos;re free. The restaurant can send a new offer for them.</Hint>
      <DateRangePicker
        start={start}
        end={end}
        minDate={today}
        onChange={(s, e) => {
          setStart(s);
          setEnd(e);
        }}
      />
      {error}
      <Button
        label={busy ? 'Sending…' : 'Decline and suggest these dates'}
        disabled={busy || !start}
        onPress={() =>
          run(() => declineWith(props, { type: 'dates', start: start!, end: end ?? start! }))
        }
      />
      <Hint>Or keep future offers to days that suit you:</Hint>
      <Button
        label="Decline and update my availability"
        variant="secondary"
        disabled={busy}
        onPress={() =>
          run(async () => {
            await declineWith(props, null);
            router.push('/more/profile' as Href);
          })
        }
      />
    </>
  );
}

function TakeABreak(props: SuggestionProps) {
  // Set when other offers are still waiting: ask about those before finishing.
  const [waiting, setWaiting] = useState(0);
  const { busy, run, error } = useAction(() => {});
  if (waiting) return <WaitingOffersPrompt count={waiting} onDone={props.onDone} />;
  return (
    <>
      <ThemedText type="smallBold">Taking a break?</ThemedText>
      <Hint>
        Turn off Accepting offers so restaurants can&apos;t send you new ones until you&apos;re
        ready. You can turn it back on any time in your profile.
      </Hint>
      {error}
      <Button
        label={busy ? 'Saving…' : 'Decline and turn off offers'}
        disabled={busy}
        onPress={() =>
          run(async () => {
            await declineWith(props, null);
            unwrap(
              await supabase
                .from('creator_profiles')
                .update({ accepting_offers: false })
                .eq('user_id', props.collab.creator_id),
            );
            const others = await countWaitingOffers(props.collab.creator_id);
            if (others) setWaiting(others);
            else props.onDone();
          })
        }
      />
    </>
  );
}

// Cases 2 and 5: the budget ----------------------------------------------------------

function RaiseBudget(props: SuggestionProps & { keepText: string }) {
  const { state } = useLoad(loadBudget, []);
  const [cents, setCents] = useState<number | null>(null);
  const [saved, setSaved] = useState(false);
  const { busy, run, error } = useAction(() => setSaved(true));
  const budget = state.status === 'ready' ? state.data : null;

  if (saved) {
    return (
      <>
        <Hint>Budget saved. {props.keepText}</Hint>
        <Button label="Done" onPress={props.onClose} />
      </>
    );
  }

  async function save(value: number | null) {
    const restaurantId = props.collab.restaurant_id;
    if (value === null) {
      unwrap(await supabase.from('restaurant_budgets').delete().eq('restaurant_id', restaurantId));
    } else {
      unwrap(
        await supabase.from('restaurant_budgets').upsert({
          restaurant_id: restaurantId,
          monthly_budget_cents: value,
          updated_at: new Date().toISOString(),
        }),
      );
    }
  }

  return (
    <>
      <Hint>
        {budget?.budget_cents != null
          ? `Your monthly budget is ${formatMoney(budget.budget_cents)}, and ${formatMoney(budget.used_cents)} is used this month. Raise it or remove it. ${props.keepText}`
          : `You don't have a monthly budget set. ${props.keepText}`}
      </Hint>
      <MoneyField accessibilityLabel="New monthly budget" value={cents} onChange={setCents} />
      {error}
      <Button
        label={busy ? 'Saving…' : 'Raise my budget'}
        disabled={busy || cents === null}
        onPress={() => run(() => save(cents))}
      />
      {budget?.budget_cents != null ? (
        <Button
          label="Remove my budget"
          variant="secondary"
          disabled={busy}
          onPress={() => run(() => save(null))}
        />
      ) : null}
    </>
  );
}

// Case 4: the creator before the visit -------------------------------------------------

function NewVisitDay(props: SuggestionProps) {
  const { collab } = props;
  const today = todayIso();
  const closed = (day: string) => !isOpenOn(props.restaurantHours, day);
  const firstDay = collab.visit_window_start > today ? collab.visit_window_start : today;
  const canMove = firstDay <= collab.visit_window_end;
  const [moveTo, setMoveTo] = useState<string | null>(null);
  const [askFor, setAskFor] = useState<string | null>(null);
  const [choice, setChoice] = useState<'move' | 'ask' | null>(canMove ? null : 'ask');
  const { busy, run, error } = useAction(() => {
    props.onDone();
    props.onClose();
  });

  return (
    <>
      {canMove ? (
        <Button
          label="Move my visit"
          variant={choice === 'move' ? 'primary' : 'secondary'}
          onPress={() => setChoice('move')}
        />
      ) : null}
      {choice === 'move' ? (
        <>
          <Hint>
            Pick another day in the visit window ({formatDate(collab.visit_window_start)} –{' '}
            {formatDate(collab.visit_window_end)}). No need to ask the restaurant.
          </Hint>
          <DatePicker
            value={moveTo}
            onChange={setMoveTo}
            minDate={firstDay}
            maxDate={collab.visit_window_end}
            isClosed={closed}
            describe={(day) => `Visit on ${formatDate(day)}`}
          />
          <Button
            label={busy ? 'Saving…' : 'Move my visit'}
            disabled={busy || !moveTo || moveTo === collab.visit_date}
            onPress={() =>
              run(() => rpc('reschedule_visit', { collab: collab.id, new_visit_date: moveTo }))
            }
          />
        </>
      ) : null}
      <Button
        label="Ask for new dates"
        variant={choice === 'ask' ? 'primary' : 'secondary'}
        onPress={() => setChoice('ask')}
      />
      {choice === 'ask' ? (
        <>
          <Hint>
            Pick a day outside the visit window. The restaurant is asked to extend the window to
            it. If they say no, your visit stays on {formatDate(collab.visit_date)}.
          </Hint>
          <DatePicker
            value={askFor}
            onChange={setAskFor}
            minDate={today}
            blocked={canMove ? { start: firstDay, end: collab.visit_window_end } : undefined}
            isClosed={closed}
            describe={(day) => `Ask to visit on ${formatDate(day)}`}
          />
          <Button
            label={busy ? 'Sending…' : 'Ask the restaurant'}
            disabled={busy || !askFor}
            onPress={() => run(() => requestChange(props, 'new_dates', { proposed_date: askFor }))}
          />
        </>
      ) : null}
      {error}
    </>
  );
}

// Case 5: the restaurant before the visit ----------------------------------------------

function ProposeDates(props: SuggestionProps) {
  const today = todayIso();
  const [start, setStart] = useState<string | null>(null);
  const [end, setEnd] = useState<string | null>(null);
  const { busy, run, error } = useAction(() => {
    props.onDone();
    props.onClose();
  });
  return (
    <>
      <Hint>
        Propose new visit dates: tap the first and last day you can host them. The creator picks
        one. If they say no, the visit stays on {formatDate(props.collab.visit_date)}.
      </Hint>
      <DateRangePicker
        start={start}
        end={end}
        minDate={today}
        onChange={(s, e) => {
          setStart(s);
          setEnd(e);
        }}
      />
      {error}
      <Button
        label={busy ? 'Sending…' : 'Propose these dates'}
        disabled={busy || !start}
        onPress={() =>
          run(() =>
            requestChange(props, 'propose_dates', {
              proposed_start: start,
              proposed_end: end ?? start,
            }),
          )
        }
      />
    </>
  );
}

function SwapComp(props: SuggestionProps) {
  const { state, reload } = useLoad(async () => {
    const lists = unwrap(
      await supabase
        .from('comp_menus')
        .select(COMP_LIST_SELECT)
        .is('archived_at', null)
        .order('created_at'),
    ) as unknown as CompListWithCosts[];
    return lists.filter((l) => l.id !== props.collab.comp_menu_id);
  }, [props.collab.id]);
  const [menuId, setMenuId] = useState<string | null>(null);
  const { busy, run, error } = useAction(() => {
    props.onDone();
    props.onClose();
  });
  const lists = state.status === 'ready' ? state.data : [];
  const picked = lists.find((l) => l.id === menuId);

  return (
    <>
      <Hint>
        Swap comp items: pick the comp list you can serve instead. The creator reviews the
        change. Until they answer, the original comp stands.
      </Hint>
      {lists.length ? (
        <ChipSelect
          options={lists.map((l) => l.name)}
          selected={picked ? [picked.name] : []}
          onChange={(next) => {
            const name = next.find((n) => n !== picked?.name);
            setMenuId(lists.find((l) => l.name === name)?.id ?? null);
          }}
        />
      ) : state.status === 'ready' ? (
        <Hint>You don&apos;t have another comp list yet.</Hint>
      ) : null}
      {picked ? (
        <Hint>
          Comp value: {formatMoney(props.collab.comp_total_cents)} →{' '}
          {formatMoney(compListTotals(picked).retail)}
        </Hint>
      ) : null}
      <Button
        label="+ Make a new comp list"
        variant="secondary"
        onPress={() => router.push({ pathname: '/menu/[id]', params: { id: 'new' } })}
      />
      <Button label="Refresh my comp lists" variant="secondary" onPress={reload} />
      {error}
      <Button
        label={busy ? 'Sending…' : 'Ask the creator to accept this comp'}
        disabled={busy || !menuId}
        onPress={() => run(() => requestChange(props, 'swap_comp', { menu: menuId }))}
      />
    </>
  );
}

// Case 8: the creator after the visit --------------------------------------------------

function MoreTime(props: SuggestionProps) {
  const { collab } = props;
  const today = todayIso();
  const after = addDays(collab.delivery_deadline, 1);
  const [due, setDue] = useState<string | null>(addDays(collab.delivery_deadline, 7));
  const { busy, run, error } = useAction(() => {
    props.onDone();
    props.onClose();
  });
  return (
    <>
      <Hint>
        Ask for more time: pick a new due date. The restaurant can extend a deadline once. If
        they say no, the video is still due {formatDate(collab.delivery_deadline)}.
      </Hint>
      <DatePicker
        value={due}
        onChange={setDue}
        minDate={after > today ? after : today}
        describe={(day) => `Due ${formatDate(day)}`}
      />
      {error}
      <Button
        label={busy ? 'Sending…' : 'Ask for more time'}
        disabled={busy || !due}
        onPress={() => run(() => requestChange(props, 'more_time', { proposed_deadline: due }))}
      />
    </>
  );
}

function FilmAgain(props: SuggestionProps) {
  const today = todayIso();
  const closed = (day: string) => !isOpenOn(props.restaurantHours, day);
  const [day, setDay] = useState<string | null>(null);
  const { busy, run, error } = useAction(() => {
    props.onDone();
    props.onClose();
  });
  return (
    <>
      <Hint>
        Ask to come back and film again: pick a day. If the restaurant agrees, your deadline
        moves with it. If they say no, the video is still due{' '}
        {formatDate(props.collab.delivery_deadline)}.
      </Hint>
      <DatePicker
        value={day}
        onChange={setDay}
        minDate={today}
        isClosed={closed}
        describe={(d) => `Film again on ${formatDate(d)}`}
      />
      {error}
      <Button
        label={busy ? 'Sending…' : 'Ask to film again'}
        disabled={busy || !day}
        onPress={() => run(() => requestChange(props, 'film_again', { proposed_date: day }))}
      />
    </>
  );
}

// Case 13: cancel by agreement --------------------------------------------------------

/** Asks the other side to agree to cancel. Agreed, it ends grey with no penalty. */
export function AgreeToCancel(props: SuggestionProps) {
  const { busy, run, error } = useAction(() => {
    props.onDone();
    props.onClose();
  });
  const confirming = props.reason === 'restaurant_asked' || props.reason === 'creator_asked';
  return (
    <>
      <Hint>
        {confirming
          ? `Cancel by agreement: they're asked to confirm they asked you to cancel. If they do, it ends with no penalty for anyone. If they say they didn't, the collab carries on and an admin looks into it.`
          : `Cancel by agreement: they're asked to agree. If they do, it ends with no penalty for anyone. If they say no, the collab carries on as agreed.`}
      </Hint>
      {error}
      <Button
        label={busy ? 'Sending…' : 'Ask them to cancel by agreement'}
        disabled={busy || (props.reason === 'other' && !props.note.trim())}
        onPress={() => run(() => requestChange(props, 'cancel', {}))}
      />
    </>
  );
}

// Case 11 ------------------------------------------------------------------------------

function OneMoreChance(props: SuggestionProps) {
  const { busy, run, error } = useAction(props.onDone);
  return (
    <>
      <Hint>
        Give one more chance: the creator makes one final version, using the note above as what
        to change. If you decline that too, closing is the only option left.
      </Hint>
      {error}
      <Button
        label={busy ? 'Sending…' : 'Give one more chance'}
        disabled={busy || !props.reason || !props.note.trim()}
        onPress={() =>
          run(() =>
            rpc('review_video', {
              collab: props.collab.id,
              decision: 'extra_revision',
              reason: props.reason,
              note: props.note.trim(),
            }),
          )
        }
      />
    </>
  );
}

const styles = StyleSheet.create({
  box: {
    borderWidth: 1,
    borderRadius: Spacing.two,
    padding: Spacing.two,
    gap: Spacing.two,
  },
});
