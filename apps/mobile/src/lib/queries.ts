import { unwrap } from '@/hooks/use-load';
import { supabase } from '@/lib/supabase';
import type { Collab } from '@/lib/types';

/** Display names for a set of user ids, as a lookup map. */
export async function loadNames(ids: string[]) {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return {} as Record<string, string>;
  const rows = unwrap(
    await supabase.from('profiles').select('id, display_name').in('id', unique),
  ) as { id: string; display_name: string | null }[];
  return Object.fromEntries(rows.map((r) => [r.id, r.display_name ?? 'Unnamed'])) as Record<
    string,
    string
  >;
}

/** Every collab the caller can see (their own; all of them for admins), newest first. */
export async function loadCollabs(limit = 200) {
  const rows = unwrap(
    await supabase
      .from('collabs')
      .select('*')
      .order('offered_at', { ascending: false })
      .limit(limit),
  );
  return rows as Collab[];
}
