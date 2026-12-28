-- Creators who post somewhere not on the list pick "Other" and name the site or app
-- (Substack, Twitch, a blog...). The name is required for "Other" and only allowed there.
--
-- Existing "Other" rows saved before this have no name. The check is NOT VALID so they
-- stay as they are; the profile form saves platforms by deleting and reinserting them, so
-- the creator is asked for the name the next time they save.

alter table public.creator_platforms
  add column site_name text
    check (site_name is null or char_length(btrim(site_name)) between 1 and 60);

alter table public.creator_platforms
  add constraint creator_platforms_other_site_name
    check ((platform = 'Other') = (site_name is not null)) not valid;

-- One row per platform, but several "Other" sites as long as their names differ.
alter table public.creator_platforms
  drop constraint creator_platforms_creator_id_platform_key;

create unique index creator_platforms_creator_platform_site_key
  on public.creator_platforms (creator_id, platform, lower(btrim(coalesce(site_name, ''))));
