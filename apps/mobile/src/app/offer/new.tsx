import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { Button } from '@/components/button';
import { ChipSelect } from '@/components/chip-select';
import { LoadView } from '@/components/load-view';
import { Message } from '@/components/message';
import { Screen } from '@/components/screen';
import { Section } from '@/components/section';
import { TermsCard } from '@/components/terms-card';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { errorMessage, unwrap, useLoad } from '@/hooks/use-load';
import {
  addDays,
  DATE_PLACEHOLDER,
  formatDate,
  formatMoney,
  parseDate,
  todayIso,
} from '@/lib/collab-status';
import { loadNames } from '@/lib/queries';
import { rpc, supabase } from '@/lib/supabase';
import type { CompMenu, ContentTerms, Pair } from '@/lib/types';

/** Restaurant sends a Tier 1 offer (PRD 5.5): comp menu, visit window, deadline, terms. */
export default function NewOfferScreen() {
  const { pair: pairId } = useLocalSearchParams<{ pair: string }>();

  const { state } = useLoad(async () => {
    const [pair, menus, terms] = await Promise.all([
      supabase.from('pairs').select('*').eq('id', pairId).single(),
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
    ]);
    const pairRow = unwrap(pair) as Pair;
    const names = await loadNames([pairRow.creator_id]);
    return {
      pair: pairRow,
      creatorName: names[pairRow.creator_id],
      menus: unwrap(menus) as CompMenu[],
      terms: unwrap(terms) as ContentTerms,
    };
  }, [pairId]);

  return (
    <Screen variant="stack">
      <LoadView state={state}>{(data) => <OfferForm {...data} />}</LoadView>
    </Screen>
  );
}

function OfferForm({
  pair,
  creatorName,
  menus,
  terms,
}: {
  pair: Pair;
  creatorName: string;
  menus: CompMenu[];
  terms: ContentTerms;
}) {
  const today = todayIso();
  const [menuId, setMenuId] = useState<string | null>(menus.length === 1 ? menus[0].id : null);
  // Typed as MM/DD/YYYY; converted to YYYY-MM-DD when sending.
  const [windowStart, setWindowStart] = useState(formatDate(today));
  const [windowEnd, setWindowEnd] = useState(formatDate(addDays(today, 14)));
  const [deadline, setDeadline] = useState(formatDate(addDays(today, 21)));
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
      const [start, end, due] = [windowStart, windowEnd, deadline].map(parseDate);
      if (!start || !end || !due) {
        throw new Error(`Use dates like ${formatDate(today)} (${DATE_PLACEHOLDER}).`);
      }
      const collabId = await rpc('send_offer', {
        pair: pair.id,
        menu: menuId,
        window_start: start,
        window_end: end,
        deadline: due,
        accepted_terms_version: terms.version,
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
          <ThemedText type="small" themeColor="textSecondary">
            {(menu.comp_menu_items ?? []).map((i) => i.name).join(', ')} ·{' '}
            {formatMoney(
              (menu.comp_menu_items ?? []).reduce((sum, i) => sum + i.retail_value_cents, 0),
            )}{' '}
            retail
          </ThemedText>
        ) : null}
      </Section>

      <Section title="Dates">
        <TextField
          label="Visit window opens"
          placeholder={DATE_PLACEHOLDER}
          keyboardType="numbers-and-punctuation"
          value={windowStart}
          onChangeText={setWindowStart}
        />
        <TextField
          label="Visit window closes"
          placeholder={DATE_PLACEHOLDER}
          keyboardType="numbers-and-punctuation"
          value={windowEnd}
          onChangeText={setWindowEnd}
        />
        <TextField
          label="Video due by"
          placeholder={DATE_PLACEHOLDER}
          keyboardType="numbers-and-punctuation"
          value={deadline}
          onChangeText={setDeadline}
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
        Tier {pair.tier} · The creator sees the menu and terms before accepting.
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
