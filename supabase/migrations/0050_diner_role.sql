-- Diners (stage 1 of diner accounts): a fourth account type, for people who mark dishes
-- they loved or tried. On its own because a new enum value can't be used in the same step
-- that adds it; 0051 uses it.

alter type public.user_role add value if not exists 'diner';
