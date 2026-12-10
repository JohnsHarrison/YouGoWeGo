-- "Today" in the database is the UTC date, which is already tomorrow on a US evening
-- (e.g. after 4pm in California). So an offer whose visit window starts today was
-- rejected as "in the past", and a creator couldn't pick today's visit or accept an offer
-- on the window's last evening.
--
-- These two functions now read today's date in Hawaii time, the latest US time zone,
-- so the server's "today" is never ahead of any US user's own date. The app's calendars
-- still stop people picking days that are past in their own time zone.

alter function public.send_offer(uuid, uuid, date, date, date, integer)
  set timezone = 'Pacific/Honolulu';

alter function public.respond_to_offer(uuid, boolean, date, integer)
  set timezone = 'Pacific/Honolulu';
