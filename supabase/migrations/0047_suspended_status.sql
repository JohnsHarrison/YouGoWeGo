-- Accounts an admin suspends (docs/collab-endings.md case 15). Its own migration: a new
-- enum value can't be used in the same step that adds it, and 0048 uses it.
--
-- Every check that needs an approved account (discovery, offers, browsing, the public
-- Showcase) already leaves out anything that isn't 'approved', so a suspended account is
-- hidden and can't act. Unsuspending sets it back to 'approved'.

alter type public.approval_status add value if not exists 'suspended';
