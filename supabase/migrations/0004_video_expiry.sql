-- Videos expire 30 days after they're delivered to the restaurant (the upload), and a
-- nightly job deletes the file. The `videos` row stays, marked with `deleted_at`, so the
-- collab history still shows that a video was delivered.
--
-- Files can't be deleted from SQL (Supabase blocks direct deletes on storage.objects), so
-- pg_cron calls the `expire-videos` Edge Function, which deletes through the Storage API.
-- The schedule reads two Vault secrets at run time, set once per project:
--   select vault.create_secret('https://<project-ref>.supabase.co', 'project_url');
--   select vault.create_secret('<random string>', 'cron_secret');
-- and the function needs the same value: supabase secrets set CRON_SECRET=<random string>

alter table public.videos
  add column expires_at timestamptz default (now() + interval '30 days'),
  add column deleted_at timestamptz;

update public.videos set expires_at = created_at + interval '30 days' where expires_at is null;
alter table public.videos alter column expires_at set not null;

create index videos_expiring_idx on public.videos (expires_at) where deleted_at is null;

create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

-- Every night at 09:00 UTC (early morning across the US).
select cron.schedule(
  'expire-videos',
  '0 9 * * *',
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url')
           || '/functions/v1/expire-videos',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
  $$
);
