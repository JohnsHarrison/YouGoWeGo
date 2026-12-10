-- Creators pick the days they're free, each either "all day" or a time range:
--   {"0": {"all_day": true}, "6": {"start": "11:00", "end": "15:00"}}
-- Keys are days of the week, 0 = Sunday ... 6 = Saturday. Times are 24-hour "HH:MM"
-- ("24:00" = midnight at the end of the day). The old free-text `availability` column
-- stays, as optional notes.

alter table public.creator_profiles
  add column weekly_availability jsonb not null default '{}'::jsonb
    check (jsonb_typeof(weekly_availability) = 'object');
