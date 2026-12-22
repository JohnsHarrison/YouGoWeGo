import { useState } from 'react';

import { Button } from '@/components/button';
import { CollabCard } from '@/components/collab-card';
import { Message } from '@/components/message';
import { Section } from '@/components/section';
import { closedAt, isEnded, isWaitingOn } from '@/lib/collab-status';
import type { Collab, UserRole } from '@/lib/types';

/** How many finished collabs show at first, and how many more each "Show more" adds. */
const PAGE = 5;

/** The three dashboard groups from PRD 5.9: waiting on you, in progress, most recent. */
export function CollabLists({
  collabs,
  role,
  names,
  otherSide,
}: {
  collabs: Collab[];
  role: UserRole;
  names: Record<string, string>;
  otherSide: (collab: Collab) => string;
}) {
  const [shown, setShown] = useState(PAGE);
  const waiting = collabs.filter((c) => isWaitingOn(c, role));
  const active = collabs.filter((c) => !isEnded(c.status) && !waiting.includes(c));
  // Finished collabs, the most recently closed first.
  const past = collabs
    .filter((c) => isEnded(c.status))
    .sort((a, b) => closedAt(b).localeCompare(closedAt(a)));

  const card = (c: Collab, showDates = false) => (
    <CollabCard
      key={c.id}
      collab={c}
      role={role}
      otherName={names[otherSide(c)] ?? '…'}
      showDates={showDates}
    />
  );

  return (
    <>
      <Section title="Waiting on you">
        {waiting.length ? waiting.map((c) => card(c)) : <Message>Nothing right now.</Message>}
      </Section>
      <Section title="In progress">
        {active.length ? active.map((c) => card(c)) : <Message>No other active collabs.</Message>}
      </Section>
      {past.length ? (
        <Section title="Most Recent Collabs">
          {past.slice(0, shown).map((c) => card(c, true))}
          {past.length > shown ? (
            <Button
              label={`Show more (${past.length - shown} left)`}
              variant="secondary"
              onPress={() => setShown((n) => n + PAGE)}
            />
          ) : null}
        </Section>
      ) : null}
    </>
  );
}
