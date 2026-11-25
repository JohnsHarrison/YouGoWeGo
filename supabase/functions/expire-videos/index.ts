// Deletes video files whose 30 days are up (see migration 0004_video_expiry.sql).
//
// Called nightly by pg_cron with header `x-cron-secret: <CRON_SECRET>`. Deletes the files
// through the Storage API, then stamps `videos.deleted_at`; the rows stay as history.
//
// Secrets: CRON_SECRET. SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided automatically.
// Deploy with --no-verify-jwt: the cron secret is the check, not a user login.

import { createClient } from 'npm:@supabase/supabase-js@2';

const BUCKET = 'collab-videos';
const BATCH = 500; // Storage accepts up to 1000 paths per remove() call.
const MAX_BATCHES = 20;

const supabase = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
);

Deno.serve(async (req) => {
  const secret = Deno.env.get('CRON_SECRET');
  if (!secret || req.headers.get('x-cron-secret') !== secret) {
    return new Response('Unauthorized', { status: 401 });
  }

  let deleted = 0;
  for (let batch = 0; batch < MAX_BATCHES; batch++) {
    const { data: due, error } = await supabase
      .from('videos')
      .select('id, storage_path')
      .is('deleted_at', null)
      .lte('expires_at', new Date().toISOString())
      .order('expires_at')
      .limit(BATCH);
    if (error) return json({ deleted, error: error.message }, 500);
    if (!due || due.length === 0) break;

    // A file that's already gone isn't an error; the row still gets marked.
    const { error: removeError } = await supabase.storage
      .from(BUCKET)
      .remove(due.map((v) => v.storage_path));
    if (removeError) return json({ deleted, error: removeError.message }, 500);

    const { error: markError } = await supabase
      .from('videos')
      .update({ deleted_at: new Date().toISOString() })
      .in('id', due.map((v) => v.id));
    if (markError) return json({ deleted, error: markError.message }, 500);

    deleted += due.length;
    if (due.length < BATCH) break;
  }

  return json({ deleted });
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}
