# YouGoWeGo — Creator × Restaurant Collabs

A matchmaking app where restaurants control the cost, creators get fresh content, and good
partnerships level up. See the PRD (v2), the build roadmap and the tech stack doc for the
why; this file covers the code.

App name is still a placeholder (PRD §9).

## Layout

| Path | What | Stack |
| --- | --- | --- |
| `apps/mobile` | The one app: creators, restaurants, and admin (admin runs on web) | Expo, React Native, Expo Router, TypeScript |
| `supabase/migrations` | Database schema, access rules, and every collab action | Postgres (Supabase) |
| `supabase/functions/send-notification` | Emails each notification | Supabase Edge Function + Resend |

## Running

```sh
npm run app       # Expo dev server: scan the QR code, or press w for web (admin uses web)
```

## Connecting the backend

1. Create a Supabase project (or use the linked one).
2. Run `supabase/migrations/0001_init.sql` in the SQL editor (or `supabase db push`).
   This replaces the earlier check-in/points schema; if that was applied to the project,
   reset the database first.
3. In `apps/mobile`, put the project URL and publishable key in `.env.local`
   (`EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`).
4. Make yourself admin: sign up in the app, then run
   `update profiles set role = 'admin', approval_status = 'approved' where id = '<your user id>';`
5. Large videos: raise the project's global upload size limit (Storage settings) to 2 GB.
   The free plan caps uploads at 50 MB.
6. Email (optional for local testing):
   - `supabase functions deploy send-notification`
   - `supabase secrets set RESEND_API_KEY=... EMAIL_FROM="Collabs <hi@yourdomain>" WEBHOOK_SECRET=... APP_URL=https://...`
   - Dashboard → Database → Webhooks: on `INSERT` into `public.notifications`, call the
     `send-notification` function with header `x-webhook-secret: <WEBHOOK_SECRET>`.

## Web hosting

The web app (used by admins, and the target of email links) is hosted on EAS Hosting at
**https://yougowego.expo.app** (Expo project `@jshar/yougowego`).

- **Automatic:** every push to `main` redeploys it, via `apps/mobile/.eas/workflows/deploy-web.yml`
  (Expo Workflows). Requires the GitHub repo to be linked on expo.dev with base directory `apps/mobile`.
- **By hand:** `cd apps/mobile && npx expo export --platform web && npx eas-cli deploy --prod`
- The build reads `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` from the
  project's environment variables on expo.dev (`npx eas-cli env:list`), not from `.env`.

## How it works

**Accounts.** Sign up → choose creator or restaurant → fill in the profile → submit →
an admin approves. Creators need at least 3 samples of past work to submit (the quality
bar). Restaurants are approved too.

**Tier 1 collab** (each step is a database function that checks who is calling and what
state the collab is in, so the app can't skip steps):

```
offered ──accept (terms + visit date)──▶ booked ──restaurant confirms──▶ visited
   │ decline / withdraw                    │ cancel / no-show              │ upload
   ▼                                       ▼                               ▼
declined / cancelled              cancelled / no_show       delivered ──approve──▶ approved
                                                               │ revise (once)
                                                               ▼
                                                     revision_requested ──upload──▶ delivered
                                                     (after the revision: approve, or decline → closed)
Overdue video: restaurant can extend the deadline once, or close → expired.
```

- The offer copies the comp menu's items and total, so later menu edits never change an
  offer and the creator can't swap items.
- Content terms are versioned. Each collab stores which version both sides accepted.
  Version 1 is a **draft**: broad license to the restaurant, and the creator may post too with
  disclosure. It's marked as draft in the app until a lawyer reviews it.
- Contact details (email, phone) are visible only to partners with an accepted collab.
- Videos live in a private storage bucket. Only the two sides and admins can read them.
- Monthly budget: accepted collabs this month plus open offers can't exceed the
  restaurant's number.
- Every step writes a row to `notifications`. The Edge Function emails it.

**Video retention.** Each video is kept for 30 days after it's delivered (uploaded), then
deleted. The collab screen shows "Available until …" and, after that, "Deleted …". The
`videos` row stays as history (`deleted_at` is set). A nightly `pg_cron` job (09:00 UTC)
calls the `expire-videos` Edge Function, which deletes the files through the Storage API.
Setup, once per project:

```sh
npx supabase secrets set CRON_SECRET=<random string>
npx supabase functions deploy expire-videos --no-verify-jwt
# then in the SQL editor:
#   select vault.create_secret('https://<project-ref>.supabase.co', 'project_url');
#   select vault.create_secret('<same random string>', 'cron_secret');
```

**Video upload.** On phones, the original file goes up through the OS upload session
(`expo-file-system` `UploadTask`), so it streams from disk and keeps going if the creator
switches apps. On web it uses TUS resumable uploads. See `apps/mobile/src/lib/upload-video*.ts`.

## Roadmap status

| Phase | Status |
| --- | --- |
| 0 · Setup | Done: stack, schema, auth, role-gated app |
| 1 · First real Tier 1 collab | Built: profiles, admin approval + manual pairing, comp menus, offer → accept → visit → upload → review → download, statuses, emails, privacy rules |
| 2 · Matching & dashboards | Partly: profile fields and the dashboard (waiting on you / in progress / past) exist. Still to do: ranked suggestions, express interest, video library, visit reminders, PostGIS distance |
| 3 · Feedback & tier unlocks | Not started (`pairs.tier` is in place) |
| 4 · Tier 2/3 deals | Not started |
| 5 · Pilot hardening | Partly: no-show, overdue and decline-and-close paths exist; admin sees flagged collabs |

## Decisions made (defaults from the roadmap; Nikki can change them)

- Creator bar: portfolio only, follower count optional.
- Restaurants are approved by an admin too.
- One login per restaurant.
- Who marks "visited": the restaurant, on or after the visit date.
- After the one revision, the restaurant can approve or decline and close (flagged to admin).
- Budget counts accepted collabs plus open offers. Declined or cancelled offers don't count.
- One open collab per pair at a time.
