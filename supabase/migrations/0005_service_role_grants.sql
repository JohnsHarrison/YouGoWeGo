-- Server-side Edge Functions (send-notification, expire-videos) connect as service_role.
-- Newer Supabase projects don't grant service_role table access by default, and 0001 only
-- granted the app's `authenticated` role, so those functions got "permission denied".
-- service_role is server-only (its key never ships in the app) and bypasses RLS by design.

grant usage on schema public to service_role;
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;

-- Tables added by later migrations get the same access.
alter default privileges in schema public
  grant select, insert, update, delete on tables to service_role;
alter default privileges in schema public
  grant usage, select on sequences to service_role;
