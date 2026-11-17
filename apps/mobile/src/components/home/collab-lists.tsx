import { CollabCard } from '@/components/collab-card';
import { Message } from '@/components/message';
import { Section } from '@/components/section';
import { isEnded, isWaitingOn } from '@/lib/collab-status';
import type { Collab, UserRole } from '@/lib/types';

/** The three dashboard groups from PRD 5.9: waiting on you, in progress, past. */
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
  const waiting = collabs.filter((c) => isWaitingOn(c, role));
  const active = collabs.filter((c) => !isEnded(c.status) && !waiting.includes(c));
  const past = collabs.filter((c) => isEnded(c.status));

  const card = (c: Collab) => (
    <CollabCard key={c.id} collab={c} role={role} otherName={names[otherSide(c)] ?? '…'} />
  );

  return (
    <>
      <Section title="Waiting on you">
        {waiting.length ? waiting.map(card) : <Message>Nothing right now.</Message>}
      </Section>
      <Section title="In progress">
        {active.length ? active.map(card) : <Message>No other active collabs.</Message>}
      </Section>
      {past.length ? <Section title="Past">{past.map(card)}</Section> : null}
    </>
  );
}
