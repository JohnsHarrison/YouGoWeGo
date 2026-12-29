import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { BudgetBar } from '@/components/budget-bar';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { ChipSelect } from '@/components/chip-select';
import { DatePicker, DateRangePicker } from '@/components/date-range-picker';
import { LoadView } from '@/components/load-view';
import { MenuItemGrid } from '@/components/menu-item-details';
import { Message } from '@/components/message';
import { Screen } from '@/components/screen';
import { Section } from '@/components/section';
import { TermsCard } from '@/components/terms-card';
import { RichTextEditor } from '@/components/rich-text-editor';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { errorMessage, unwrap, useLoad } from '@/hooks/use-load';
import { useTheme } from '@/hooks/use-theme';
import { type Budget, budgetAfter, loadBudget, OVER_BUDGET_HINT } from '@/lib/budget';
import { addDays, formatDate, formatMoney, todayIso } from '@/lib/collab-status';
import {
  COMP_LIST_SELECT,
  type CompListWithCosts,
  compListTotals,
  snapshotOf,
} from '@/lib/comp-lists';
import { loadNames } from '@/lib/queries';
import { rpc, RpcError, supabase } from '@/lib/supabase';
import type { Collab, ContentTerms, Pair } from '@/lib/types';

/** The earlier offer this one starts from: one being replaced, or one the creator declined. */
type SourceOffer = Pick<
  Collab,
  | 'id'
  | 'status'
  | 'comp_menu_id'
  | 'visit_window_start'
  | 'visit_window_end'
  | 'delivery_deadline'
  | 'collab_terms'
  | 'decline_reply'
  | 'close_reason'
>;

/** Same limit as the database (migration 0019). */
const COLLAB_TERMS_MAX = 2000;

/**
 * Restaurant sends a Tier 1 offer (PRD 5.5): comp list, visit window, deadline, terms.
 * `replace` is an open offer this one replaces ("Edit and resend", migration 0045); `from`
 * is a declined offer whose reply it answers. Either fills the form in from that offer.
 */
export default function NewOfferScreen() {
  const {
    creator: creatorId,
    replace,
    from,
  } = useLocalSearchParams<{ creator: string; replace?: string; from?: string }>();
  const sourceId = replace ?? from ?? null;

  const { state } = useLoad(async () => {
    const [pair, menus, terms, lastTerms, budget, source] = await Promise.all([
      // Set if an admin paired them or they've worked together; otherwise none yet.
      supabase.from('pairs').select('*').eq('creator_id', creatorId).maybeSingle(),
      // Comp lists with each dish's cost (only this restaurant can read costs).
      supabase
        .from('comp_menus')
        .select(COMP_LIST_SELECT)
        .is('archived_at', null)
        .order('created_at'),
      supabase
        .from('content_terms')
        .select('*')
        .order('version', { ascending: false })
        .limit(1)
        .single(),
      // Start from the collab terms on this restaurant's latest offer, to save retyping.
      supabase
        .from('collabs')
        .select('collab_terms')
        .not('collab_terms', 'is', null)
        .order('offered_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
      loadBudget(),
      sourceId
        ? supabase
            .from('collabs')
            .select(
              'id, status, comp_menu_id, visit_window_start, visit_window_end, delivery_deadline, collab_terms, decline_reply, close_reason',
            )
            .eq('id', sourceId)
            .maybeSingle()
        : Promise.resolve({ data: null, error: null }),
    ]);
    const names = await loadNames([creatorId]);
    return {
      creatorId,
      pair: unwrap(pair) as Pair | null,
      creatorName: names[creatorId],
      menus: unwrap(menus) as unknown as CompListWithCosts[],
      budget,
      terms: unwrap(terms) as ContentTerms,
      lastCollabTerms: (unwrap(lastTerms) as { collab_terms: string } | null)?.collab_terms ?? '',
      source: unwrap(source) as SourceOffer | null,
      replacing: !!replace,
    };
  }, [creatorId, sourceId]);

  return (
    <Screen variant="stack">
      <LoadView state={state}>{(data) => <OfferForm {...data} />}</LoadView>
    </Screen>
  );
}

function OfferForm({
  creatorId,
  pair,
  creatorName,
  menus,
  budget,
  terms,
  lastCollabTerms,
  source,
  replacing,
}: {
  creatorId: string;
  pair: Pair | null;
  creatorName: string;
  menus: CompListWithCosts[];
  budget: Budget;
  terms: ContentTerms;
  lastCollabTerms: string;
  source: SourceOffer | null;
  replacing: boolean;
}) {
  const theme = useTheme();
  const [collabTerms, setCollabTerms] = useState(source?.collab_terms ?? lastCollabTerms);
  /** Set when the offer would go over budget: the warning to confirm before sending. */
  const [overBudget, setOverBudget] = useState<string | null>(null);
  const today = todayIso();
  const [menuId, setMenuId] = useState<string | null>(
    source?.comp_menu_id && menus.some((m) => m.id === source.comp_menu_id)
      ? source.comp_menu_id
      : menus.length === 1
        ? menus[0].id
        : null,
  );
  // All three dates come from calendars, as YYYY-MM-DD. They start from the earlier offer's
  // (or the dates the creator said they're free), if those haven't passed.
  const startDates = (() => {
    const reply = source?.decline_reply;
    if (reply?.type === 'dates' && reply.start >= today) {
      return { start: reply.start, end: reply.end, due: addDays(reply.end, 7) };
    }
    if (source && source.visit_window_start >= today) {
      return {
        start: source.visit_window_start,
        end: source.visit_window_end,
        due: source.delivery_deadline,
      };
    }
    return { start: today, end: addDays(today, 14), due: addDays(today, 21) };
  })();
  const [windowStart, setWindowStart] = useState<string | null>(startDates.start);
  const [windowEnd, setWindowEnd] = useState<string | null>(startDates.end);
  const [deadline, setDeadline] = useState<string | null>(startDates.due);

  // The video is due after the visit window: the window's days can't be picked as the
  // due date, and if the window now reaches the due date, the due date moves out a week.
  const lastVisitDay = windowEnd ?? windowStart;
  const earliestDue = lastVisitDay ? addDays(lastVisitDay, 1) : today;
  function pickWindow(start: string | null, end: string | null) {
    setWindowStart(start);
    setWindowEnd(end);
    const last = end ?? start;
    if (last && (!deadline || deadline <= last)) setDeadline(addDays(end ?? last, 7));
  }
  // A comp list made from this screen (it opens the builder on top, then comes back here
  // and reloads) is picked as soon as it shows up.
  const knownMenus = useRef(new Set(menus.map((m) => m.id)));
  useEffect(() => {
    const added = menus.filter((m) => !knownMenus.current.has(m.id));
    for (const m of menus) knownMenus.current.add(m.id);
    if (added.length) {
      setMenuId(added[added.length - 1].id);
      setOverBudget(null);
    }
  }, [menus]);
  function newCompList() {
    router.push({ pathname: '/menu/[id]', params: { id: 'new' } });
  }

  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  if (menus.length === 0) {
    return (
      <>
        <Message>
          Build a comp list first, from the dishes on your Menu, so you control exactly what this
          collab costs.
        </Message>
        <Button label="Build a comp list" onPress={newCompList} />
      </>
    );
  }

  const menu = menus.find((m) => m.id === menuId);
  const menuLabel = (m: CompListWithCosts) => m.name;
  const totals = menu ? compListTotals(menu) : null;

  /**
   * Sends the offer. Over budget, it first asks the restaurant to confirm (overBudgetOk is
   * then true). The server checks too, in case the budget changed since this screen loaded.
   */
  async function send(overBudgetOk = false) {
    setBusy(true);
    setMessage(null);
    try {
      const [start, end] = [windowStart, windowEnd];
      if (!start || !end) throw new Error('Pick the first and last day of the visit window.');
      const due = deadline;
      if (!due || due <= end) throw new Error('Pick a due date after the visit window.');
      const after = totals ? budgetAfter(budget, totals.cost) : null;
      if (!overBudgetOk && after?.over) {
        setOverBudget(
          `This offer costs ${formatMoney(totals!.cost)} to make, which puts you ${formatMoney(-after.left)} over your monthly budget of ${formatMoney(budget.budget_cents!)}.`,
        );
        setBusy(false);
        return;
      }
      const collabId = await rpc('send_offer_to_creator', {
        creator: creatorId,
        menu: menuId,
        window_start: start,
        window_end: end,
        deadline: due,
        accepted_terms_version: terms.version,
        collab_terms: collabTerms.trim() || null,
        over_budget_ok: overBudgetOk,
        replaces: replacing && source?.status === 'offered' ? source.id : null,
      });
      router.replace({ pathname: '/offer/sent', params: { collab: String(collabId) } });
    } catch (error) {
      if (error instanceof RpcError && error.hint === OVER_BUDGET_HINT) {
        setOverBudget(error.message);
      } else {
        setMessage(errorMessage(error));
      }
      setBusy(false);
    }
  }

  return (
    <>
      <ThemedText type="subtitle">Offer for {creatorName}</ThemedText>
      {replacing && source ? (
        <Card>
          <ThemedText type="small">
            {source.status === 'offered'
              ? 'This is filled in from your open offer. When you send it, the old offer is withdrawn and this one replaces it.'
              : 'The offer you were editing is no longer open, so this will be a brand-new offer.'}
          </ThemedText>
        </Card>
      ) : null}
      {!replacing && source?.decline_reply ? (
        <Card>
          <ThemedText type="smallBold">What {creatorName} asked for</ThemedText>
          <ThemedText type="small">
            {source.decline_reply.type === 'dishes'
              ? `They'd rather feature: ${source.decline_reply.dishes.join(', ')}. Make a comp list with those dishes below.`
              : source.decline_reply.type === 'dates'
                ? `They're free ${formatDate(source.decline_reply.start)} – ${formatDate(source.decline_reply.end)}. The visit window starts there.`
                : source.decline_reply.type === 'bigger_comp'
                  ? 'A bigger comp.'
                  : 'Different terms.'}
          </ThemedText>
          {source.close_reason ? (
            <ThemedText type="small">Their note: “{source.close_reason}”</ThemedText>
          ) : null}
        </Card>
      ) : null}

      <Section title="What you'll comp">
        <ChipSelect
          options={menus.map(menuLabel)}
          selected={menu ? [menuLabel(menu)] : []}
          onChange={(next) => {
            const picked = next.find((n) => n !== menu?.name);
            setMenuId(menus.find((m) => m.name === picked)?.id ?? null);
            setOverBudget(null);
          }}
        />
        <Button label="+ Make a new comp list" variant="secondary" onPress={newCompList} />
        {menu && totals ? (
          <>
            <MenuItemGrid
              items={[...(menu.comp_menu_items ?? [])]
                .sort((a, b) => a.position - b.position)
                .map(snapshotOf)}
            />
            <ThemedText type="smallBold">Menu value: {formatMoney(totals.retail)}</ThemedText>
            <Card>
              <ThemedText type="smallBold">
                Cost to make: {formatMoney(totals.cost)} (only you see this)
              </ThemedText>
              {totals.missing ? (
                <ThemedText type="small" themeColor="textSecondary">
                  {totals.missing === 1 ? '1 dish has' : `${totals.missing} dishes have`} no cost
                  entered, so the real cost may be higher.
                </ThemedText>
              ) : null}
              <View style={styles.budget}>
                {budget.budget_cents === null ? (
                  <ThemedText type="small" themeColor="textSecondary">
                    No monthly budget set. You can set one in your profile.
                  </ThemedText>
                ) : (
                  <BudgetBar budget={budget} adding={totals.cost} />
                )}
              </View>
            </Card>
          </>
        ) : null}
      </Section>

      <Section title="Dates">
        <ThemedText type="smallBold">Visit window</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          Tap the first day the creator can visit, then the last.
        </ThemedText>
        <DateRangePicker start={windowStart} end={windowEnd} onChange={pickWindow} />
        <ThemedText type="smallBold">Video due by</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          Tap the due date. The visit window is greyed out: the video is due after it.
        </ThemedText>
        <DatePicker
          // Remount when the window moves so the calendar opens on the due date's month.
          key={lastVisitDay ?? 'none'}
          value={deadline}
          onChange={setDeadline}
          minDate={earliestDue > today ? earliestDue : today}
          blocked={{ start: windowStart, end: windowEnd ?? windowStart }}
          describe={(day) => `Due ${formatDate(day)}`}
        />
      </Section>

      <Section title="Collab terms (optional)">
        <ThemedText type="small" themeColor="textSecondary">
          Your own requirements for this collab, if any: video length, review style, what to
          show or mention, and anything to avoid. The creator reads these before accepting.
        </ThemedText>
        <RichTextEditor
          value={collabTerms}
          onChange={setCollabTerms}
          maxLength={COLLAB_TERMS_MAX}
          placeholder={
            'e.g. 30–60 second video. Show the burger being cut in half. Mention our happy hour. No profanity.'
          }
        />
      </Section>

      <Section title="Content terms">
        <TermsCard terms={terms} />
        <Button
          label={agreed ? '✓ You accept these terms' : 'I accept these terms'}
          variant={agreed ? 'primary' : 'secondary'}
          onPress={() => setAgreed((a) => !a)}
        />
      </Section>

      <ThemedText type="small" themeColor="textSecondary">
        Tier {pair?.tier ?? 1} · The creator sees the menu, your collab terms and the content
        terms before accepting.
        {pair ? '' : ' If they accept, you’re paired with them.'}
      </ThemedText>
      {message ? <Message>{message}</Message> : null}
      {overBudget ? (
        <Card style={[styles.warning, { borderColor: theme.danger }]}>
          <ThemedText type="smallBold" style={{ color: theme.danger }}>
            ⚠ Over your monthly budget
          </ThemedText>
          <ThemedText type="small">{overBudget} Do you still want to send this offer?</ThemedText>
          <View style={styles.row}>
            <View style={styles.flex}>
              <Button
                label={busy ? 'Sending…' : 'Send anyway'}
                disabled={busy}
                onPress={() => send(true)}
              />
            </View>
            <View style={styles.flex}>
              <Button
                label="Don't send"
                variant="secondary"
                disabled={busy}
                onPress={() => setOverBudget(null)}
              />
            </View>
          </View>
        </Card>
      ) : (
        <Button
          label={busy ? 'Sending…' : 'Send offer'}
          disabled={busy || !menuId || !agreed}
          onPress={() => send()}
        />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  budget: {
    marginTop: Spacing.two,
  },
  warning: {
    borderWidth: 2,
    gap: Spacing.two,
  },
  row: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  flex: {
    flex: 1,
  },
});
