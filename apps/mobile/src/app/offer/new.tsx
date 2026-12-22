import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { Button } from '@/components/button';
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
import { errorMessage, unwrap, useLoad } from '@/hooks/use-load';
import { addDays, formatDate, formatMoney, todayIso } from '@/lib/collab-status';
import { loadNames } from '@/lib/queries';
import { rpc, supabase } from '@/lib/supabase';
import type { CompMenu, ContentTerms, Pair } from '@/lib/types';

/** Same limit as the database (migration 0019). */
const COLLAB_TERMS_MAX = 2000;

/** Restaurant sends a Tier 1 offer (PRD 5.5): comp menu, visit window, deadline, terms. */
export default function NewOfferScreen() {
  const { creator: creatorId } = useLocalSearchParams<{ creator: string }>();

  const { state } = useLoad(async () => {
    const [pair, menus, terms, lastTerms] = await Promise.all([
      // Set if an admin paired them or they've worked together; otherwise none yet.
      supabase.from('pairs').select('*').eq('creator_id', creatorId).maybeSingle(),
      supabase
        .from('comp_menus')
        .select('*, comp_menu_items(*)')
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
    ]);
    const names = await loadNames([creatorId]);
    return {
      creatorId,
      pair: unwrap(pair) as Pair | null,
      creatorName: names[creatorId],
      menus: unwrap(menus) as CompMenu[],
      terms: unwrap(terms) as ContentTerms,
      lastCollabTerms: (unwrap(lastTerms) as { collab_terms: string } | null)?.collab_terms ?? '',
    };
  }, [creatorId]);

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
  terms,
  lastCollabTerms,
}: {
  creatorId: string;
  pair: Pair | null;
  creatorName: string;
  menus: CompMenu[];
  terms: ContentTerms;
  lastCollabTerms: string;
}) {
  const [collabTerms, setCollabTerms] = useState(lastCollabTerms);
  const today = todayIso();
  const [menuId, setMenuId] = useState<string | null>(menus.length === 1 ? menus[0].id : null);
  // All three dates come from calendars, as YYYY-MM-DD.
  const [windowStart, setWindowStart] = useState<string | null>(today);
  const [windowEnd, setWindowEnd] = useState<string | null>(addDays(today, 14));
  const [deadline, setDeadline] = useState<string | null>(addDays(today, 21));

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
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  if (menus.length === 0) {
    return (
      <>
        <Message>Create a comp menu first, so you control exactly what this collab costs.</Message>
        <Button label="Create a comp menu" onPress={() => router.replace('/menu/new')} />
      </>
    );
  }

  const menu = menus.find((m) => m.id === menuId);
  const menuLabel = (m: CompMenu) => m.name;

  async function send() {
    setBusy(true);
    setMessage(null);
    try {
      const [start, end] = [windowStart, windowEnd];
      if (!start || !end) throw new Error('Pick the first and last day of the visit window.');
      const due = deadline;
      if (!due || due <= end) throw new Error('Pick a due date after the visit window.');
      const collabId = await rpc('send_offer_to_creator', {
        creator: creatorId,
        menu: menuId,
        window_start: start,
        window_end: end,
        deadline: due,
        accepted_terms_version: terms.version,
        collab_terms: collabTerms.trim() || null,
      });
      router.replace(`/collab/${collabId}`);
    } catch (error) {
      setMessage(errorMessage(error));
      setBusy(false);
    }
  }

  return (
    <>
      <ThemedText type="subtitle">Offer for {creatorName}</ThemedText>

      <Section title="What you'll comp">
        <ChipSelect
          options={menus.map(menuLabel)}
          selected={menu ? [menuLabel(menu)] : []}
          onChange={(next) => {
            const picked = next.find((n) => n !== menu?.name);
            setMenuId(menus.find((m) => m.name === picked)?.id ?? null);
          }}
        />
        {menu ? (
          <>
            <MenuItemGrid
              items={[...(menu.comp_menu_items ?? [])].sort((a, b) => a.position - b.position)}
            />
            <ThemedText type="smallBold">
              Total retail value:{' '}
              {formatMoney(
                (menu.comp_menu_items ?? []).reduce((sum, i) => sum + i.retail_value_cents, 0),
              )}
            </ThemedText>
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
      <Button
        label={busy ? 'Sending…' : 'Send offer'}
        disabled={busy || !menuId || !agreed}
        onPress={send}
      />
    </>
  );
}
