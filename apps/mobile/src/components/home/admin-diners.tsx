import { router } from 'expo-router';
import { useState } from 'react';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { LoadView } from '@/components/load-view';
import { Message } from '@/components/message';
import { Section } from '@/components/section';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { unwrap, useLoad } from '@/hooks/use-load';
import { formatDate } from '@/lib/collab-status';
import { supabase } from '@/lib/supabase';

type DinerRow = {
  id: string;
  display_name: string | null;
  approval_status: string;
  reviewed_at: string | null;
};

const SHOWN = 20;

/** Diner accounts, for admins: they need no approval, but can be warned or suspended. */
export function AdminDiners() {
  const [search, setSearch] = useState('');
  const { state } = useLoad(async () => {
    return unwrap(
      await supabase
        .from('profiles')
        .select('id, display_name, approval_status, reviewed_at')
        .eq('role', 'diner')
        .is('deleted_at', null)
        .order('reviewed_at', { ascending: false }),
    ) as DinerRow[];
  });

  return (
    <LoadView state={state}>
      {(diners) => {
        const term = search.trim().toLowerCase();
        const matches = diners.filter(
          (d) => !term || (d.display_name ?? '').toLowerCase().includes(term),
        );
        return (
          <Section title={`Diners (${diners.length})`}>
            {diners.length === 0 ? <Message>None yet.</Message> : null}
            {diners.length > SHOWN ? (
              <TextField placeholder="Search diners by name" value={search} onChangeText={setSearch} />
            ) : null}
            {matches.slice(0, SHOWN).map((d) => (
              <Card key={d.id}>
                <ThemedText type="smallBold">{d.display_name ?? 'Unnamed'}</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  Diner
                  {d.approval_status === 'suspended'
                    ? ' · Suspended'
                    : d.reviewed_at
                      ? ` · Joined ${formatDate(d.reviewed_at)}`
                      : ''}
                </ThemedText>
                <Button
                  label="View profile"
                  variant="secondary"
                  onPress={() => router.push(`/account/${d.id}`)}
                />
              </Card>
            ))}
            {matches.length > SHOWN ? (
              <ThemedText type="small" themeColor="textSecondary">
                Showing the newest {SHOWN} of {matches.length}. Search to find others.
              </ThemedText>
            ) : null}
          </Section>
        );
      }}
    </LoadView>
  );
}
