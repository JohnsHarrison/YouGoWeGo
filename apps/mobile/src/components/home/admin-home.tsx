import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { ChipSelect } from '@/components/chip-select';
import { CollabCard } from '@/components/collab-card';
import { AdminDiners } from '@/components/home/admin-diners';
import { LoadView } from '@/components/load-view';
import { Message } from '@/components/message';
import { Screen } from '@/components/screen';
import { Section } from '@/components/section';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { errorMessage, unwrap, useLoad } from '@/hooks/use-load';
import { useTheme } from '@/hooks/use-theme';
import { formatDate, formatMoney, isEnded } from '@/lib/collab-status';
import { loadAdminNames, loadCollabs, loadNames } from '@/lib/queries';
import { rpc, RpcError, supabase } from '@/lib/supabase';
import type { Collab, Profile } from '@/lib/types';
import { useAuth } from '@/providers/auth-provider';

type AccountRow = Profile & { submitted_at: string | null; reviewed_at: string | null };

/** The latest approval of each account: who approved it and when. */
type Approval = { reviewerId: string | null; at: string };

/** An offer sent over the restaurant's monthly budget (collab_costs, 0036). */
type OverBudgetRow = { collab_id: string; over_budget_cents: number; budget_cents: number | null };

/** Simple admin view (PRD 4): approvals, manual pairing (roadmap Phase 1), all collabs. */
export function AdminHome() {
  const theme = useTheme();
  const { session, profile } = useAuth();
  // Admins often have no display name set, so fall back to their email.
  const signedInAs = profile?.display_name?.trim() || session?.user.email || 'Unknown';

  const { state, reload } = useLoad(async () => {
    const [accounts, collabs, reviews, overBudgetRows, reviewRows] = await Promise.all([
      supabase
        .from('profiles')
        .select('id, role, approval_status, display_name, review_note, submitted_at, reviewed_at')
        .in('role', ['creator', 'restaurant'])
        .is('deleted_at', null)
        .order('submitted_at', { ascending: true }),
      loadCollabs(100),
      supabase
        .from('account_reviews')
        .select('user_id, reviewer_id, created_at')
        .eq('approved', true)
        .order('created_at', { ascending: false }),
      // Offers restaurants sent over their monthly budget (0036), newest first.
      supabase
        .from('collab_costs')
        .select('collab_id, over_budget_cents, budget_cents')
        .not('over_budget_cents', 'is', null)
        .order('created_at', { ascending: false })
        .limit(50),
      // Endings waiting for an admin to decide any penalty (0044): urgent ones first.
      supabase
        .from('collab_reviews')
        .select('urgent, kind, created_at, collabs(*)')
        .eq('status', 'open')
        .order('urgent', { ascending: false })
        .order('created_at'),
    ]);
    const toDecide = (
      unwrap(reviewRows) as unknown as { urgent: boolean; kind: string; collabs: Collab }[]
    ).filter((r) => r.collabs);
    const rows = unwrap(accounts) as AccountRow[];

    // Newest first, so the first approval seen per account is its latest.
    const approvals: Record<string, Approval> = {};
    for (const r of unwrap(reviews) as {
      user_id: string;
      reviewer_id: string | null;
      created_at: string;
    }[]) {
      approvals[r.user_id] ??= { reviewerId: r.reviewer_id, at: r.created_at };
    }

    const [names, reviewerNames] = await Promise.all([
      loadNames(
        [...collabs, ...toDecide.map((r) => r.collabs)].flatMap((c) => [
          c.restaurant_id,
          c.creator_id,
        ]),
      ),
      loadAdminNames(
        Object.values(approvals).flatMap((a) => (a.reviewerId ? [a.reviewerId] : [])),
      ),
    ]);
    const overBudget = unwrap(overBudgetRows) as OverBudgetRow[];
    return { accounts: rows, collabs, names, approvals, reviewerNames, overBudget, toDecide };
  });

  return (
    <Screen title="Admin" subtitle={`Signed in as ${signedInAs}`}>
      <LoadView state={state}>
        {({ accounts, collabs, names, approvals, reviewerNames, overBudget, toDecide }) => {
          const pending = accounts.filter((a) => a.approval_status === 'pending');
          const approved = accounts.filter((a) => a.approval_status === 'approved');
          const suspended = accounts.filter((a) => a.approval_status === 'suspended');
          // Collabs that ended badly, for follow-up.
          const flagged = collabs.filter((c) => ['no_show', 'closed', 'expired'].includes(c.status));
          // Anything already in the review list isn't repeated under "Needs a look".
          const reviewing = new Set(toDecide.map((r) => r.collabs.id));
          const otherFlagged = flagged.filter((c) => !reviewing.has(c.id));
          const collabById = new Map(collabs.map((c) => [c.id, c]));

          return (
            <>
              <Section title={`Waiting for approval (${pending.length})`}>
                {pending.length === 0 ? <Message>All caught up.</Message> : null}
                {pending.map((a) => (
                  <Card key={a.id}>
                    <ThemedText type="smallBold">{a.display_name ?? 'Unnamed'}</ThemedText>
                    <ThemedText type="small" themeColor="textSecondary">
                      {a.role === 'creator' ? 'Creator' : 'Restaurant'}
                    </ThemedText>
                    <Button
                      label="Review profile"
                      onPress={() => router.push(`/account/${a.id}`)}
                    />
                  </Card>
                ))}
              </Section>

              <Section title={`Approved accounts (${approved.length})`}>
                {approved.length === 0 ? <Message>None yet.</Message> : null}
                {[...approved]
                  .sort(
                    (a, b) =>
                      (a.role ?? '').localeCompare(b.role ?? '') ||
                      (a.display_name ?? '').localeCompare(b.display_name ?? ''),
                  )
                  .map((a) => {
                    const approval = approvals[a.id];
                    const by = approval?.reviewerId ? reviewerNames[approval.reviewerId] : null;
                    const when = formatDate(approval?.at ?? a.reviewed_at);
                    return (
                      <Card key={a.id}>
                        <ThemedText type="smallBold">{a.display_name ?? 'Unnamed'}</ThemedText>
                        <ThemedText type="small" themeColor="textSecondary">
                          {a.role === 'creator' ? 'Creator' : 'Restaurant'} ·{' '}
                          {by
                            ? `Approved by ${by} on ${when}`
                            : `Approved on ${when} (approver not recorded)`}
                        </ThemedText>
                        <Button
                          label="View profile"
                          variant="secondary"
                          onPress={() => router.push(`/account/${a.id}`)}
                        />
                      </Card>
                    );
                  })}
              </Section>

              {suspended.length ? (
                <Section title={`Suspended accounts (${suspended.length})`}>
                  {suspended.map((a) => (
                    <Card key={a.id}>
                      <ThemedText type="smallBold">{a.display_name ?? 'Unnamed'}</ThemedText>
                      <ThemedText type="small" themeColor="textSecondary">
                        {a.role === 'creator' ? 'Creator' : 'Restaurant'} · Suspended
                      </ThemedText>
                      <Button
                        label="View profile"
                        variant="secondary"
                        onPress={() => router.push(`/account/${a.id}`)}
                      />
                    </Card>
                  ))}
                </Section>
              ) : null}

              <AdminDiners />

              <PairForm
                restaurants={approved.filter((a) => a.role === 'restaurant')}
                creators={approved.filter((a) => a.role === 'creator')}
                onPaired={reload}
              />

              {toDecide.length ? (
                <Section title={`Reviews to decide (${toDecide.length})`}>
                  <ThemedText type="small" themeColor="textSecondary">
                    Collabs that were closed, cancelled or withdrawn. Open each one, read what
                    happened and decide whether anyone loses 0.5. Urgent ones (safety reports
                    and day-of cancellations) are first.
                  </ThemedText>
                  {toDecide.map(({ collabs: c, urgent }) => (
                    <View key={c.id} style={styles.flaggedItem}>
                      {urgent ? (
                        <ThemedText type="smallBold" style={{ color: theme.danger }}>
                          Urgent
                        </ThemedText>
                      ) : null}
                      <CollabCard
                        collab={c}
                        role="admin"
                        otherName={`${names[c.restaurant_id]} × ${names[c.creator_id]}`}
                      />
                    </View>
                  ))}
                </Section>
              ) : null}

              {otherFlagged.length ? (
                <Section title="Needs a look">
                  {otherFlagged.map((c) => (
                    <CollabCard
                      key={c.id}
                      collab={c}
                      role="admin"
                      otherName={`${names[c.restaurant_id]} × ${names[c.creator_id]}`}
                    />
                  ))}
                </Section>
              ) : null}

              {overBudget.some((o) => collabById.has(o.collab_id)) ? (
                <Section title="Sent over budget">
                  <ThemedText type="small" themeColor="textSecondary">
                    Offers restaurants chose to send even though they went over their monthly
                    budget. Creators never see this.
                  </ThemedText>
                  {overBudget.map((o) => {
                    const c = collabById.get(o.collab_id);
                    if (!c) return null;
                    return (
                      <View key={o.collab_id} style={styles.flaggedItem}>
                        <ThemedText type="small" style={styles.overText}>
                          {formatMoney(o.over_budget_cents)} over a{' '}
                          {formatMoney(o.budget_cents ?? 0)} monthly budget ·{' '}
                          {formatDate(c.offered_at)}
                        </ThemedText>
                        <CollabCard
                          collab={c}
                          role="admin"
                          otherName={`${names[c.restaurant_id]} × ${names[c.creator_id]}`}
                        />
                      </View>
                    );
                  })}
                </Section>
              ) : null}

              <Section title="Active collabs">
                {collabs.filter((c) => !isEnded(c.status)).length === 0 ? (
                  <Message>None yet.</Message>
                ) : null}
                {collabs
                  .filter((c) => !isEnded(c.status))
                  .map((c) => (
                    <CollabCard
                      key={c.id}
                      collab={c}
                      role="admin"
                      otherName={`${names[c.restaurant_id]} × ${names[c.creator_id]}`}
                    />
                  ))}
              </Section>
            </>
          );
        }}
      </LoadView>
    </Screen>
  );
}

function PairForm({
  restaurants,
  creators,
  onPaired,
}: {
  restaurants: AccountRow[];
  creators: AccountRow[];
  onPaired: () => void;
}) {
  const [restaurant, setRestaurant] = useState<string | null>(null);
  const [creator, setCreator] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  // Set when pairing was refused because one side said no after this collab.
  const [blockingCollab, setBlockingCollab] = useState<string | null>(null);

  const label = (a: AccountRow) => `${a.display_name ?? 'Unnamed'} · ${a.id.slice(0, 4)}`;
  const byLabel = (list: AccountRow[], text: string) => list.find((a) => label(a) === text)?.id;
  const pick = (list: AccountRow[], set: (id: string | null) => void, current: string | null) =>
    (next: string[]) => {
      const picked = next.find((n) => byLabel(list, n) !== current);
      set(picked ? byLabel(list, picked) ?? null : null);
    };

  async function pair() {
    setMessage(null);
    setBlockingCollab(null);
    try {
      await rpc('admin_create_pair', { restaurant, creator });
      setMessage('Paired. Both sides were notified.');
      setRestaurant(null);
      setCreator(null);
      onPaired();
    } catch (error) {
      setMessage(errorMessage(error));
      // The database names the collab where one of them said no (migration 0020).
      if (error instanceof RpcError && error.hint) setBlockingCollab(error.hint);
    }
  }

  return (
    <Section title="Pair a restaurant with a creator">
      {restaurants.length === 0 || creators.length === 0 ? (
        <Message>Approve at least one restaurant and one creator first.</Message>
      ) : (
        <Card>
          <ChipSelect
            label="Restaurant"
            options={restaurants.map(label)}
            selected={restaurants.filter((a) => a.id === restaurant).map(label)}
            onChange={pick(restaurants, setRestaurant, restaurant)}
          />
          <ChipSelect
            label="Creator"
            options={creators.map(label)}
            selected={creators.filter((a) => a.id === creator).map(label)}
            onChange={pick(creators, setCreator, creator)}
          />
          {creator ? (
            <Button
              label="View creator's profile"
              variant="secondary"
              onPress={() => router.push(`/account/${creator}`)}
            />
          ) : null}
          <Button label="Pair them" disabled={!restaurant || !creator} onPress={pair} />
        </Card>
      )}
      {message ? <Message>{message}</Message> : null}
      {blockingCollab ? (
        <Button
          label="View the collab where this was said"
          variant="secondary"
          onPress={() => router.push(`/collab/${blockingCollab}`)}
        />
      ) : null}
    </Section>
  );
}

const styles = StyleSheet.create({
  flaggedItem: {
    gap: Spacing.one,
  },
  overText: {
    fontWeight: 600,
  },
});
