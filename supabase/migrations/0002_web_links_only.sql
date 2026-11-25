-- Only store http(s) links that other people will tap: portfolio samples and the
-- creator's post link. Blocks `javascript:` and other schemes from reaching viewers.
-- NOT VALID: existing rows aren't checked, so this applies cleanly to a live database.

alter table public.portfolio_samples
  add constraint portfolio_samples_url_is_web
  check (url ~* '^https?://') not valid;

alter table public.collabs
  add constraint collabs_creator_post_url_is_web
  check (creator_post_url is null or creator_post_url ~* '^https?://') not valid;
