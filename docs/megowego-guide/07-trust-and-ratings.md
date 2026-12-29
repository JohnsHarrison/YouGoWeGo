# Part 7: Trust scores and ratings

[← Back to the guide](README.md)

**Version 1.0 (December 2026). Subject to change.** This describes the app as it is today; later versions will record changes.

After a collab, the restaurant and creator rate each other, and every rating, missed deadline and penalty feeds into one **trust score** per account. Trust scores are about **how reliable someone is to work with**, not about the food or the video's style.

---

## Ratings

### Who can rate, and when

- A collab can be rated once it has ended **after a visit**, or with a missed visit: **Approved**, **Closed**, **Expired** (no video delivered) or **No-show**. Collabs that ended before a visit (declined, withdrawn, cancelled) can't be rated.
- Each side has **14 days** from the end of the collab to rate.

### What a rating is

- **1 to 5 stars**, plus an optional comment.
- Or **Skip rating**. Someone who skipped can still change their mind with **Rate anyway** until the 14 days are up.

### When ratings become visible

Neither side sees the other's rating until **both have rated**, or until **14 days** after the collab ended, whichever comes first. This stops people rating in retaliation.

After that, both ratings (stars and comments) show on the collab, to the two sides and admins. Ratings aren't shown to guests or diners.

---

## The trust score

### How it's worked out

| Part | Effect |
|---|---|
| **Star ratings** | The average of every revealed rating the account has received. With no ratings yet, the starting point is 5.0 |
| **Missed deadline** | −0.5 each |
| **Review decided against them** | −0.5 each, when an admin rules that an early ending was their fault |
| **Extra closes** (restaurants) | −0.25 for each close beyond the first among its last 5 finished collabs |

The score is rounded to one decimal and **never goes below 1.0**.

**Example:** a creator with ratings of 5, 4 and 5 (average 4.7) and one late video has a trust score of 4.2.

### "New"

An account with no ratings and no penalties has no score yet. It shows as **"Trust score: new, no ratings yet"**.

### Missed deadlines

| Deadline | Counts against | When |
|---|---|---|
| **Creator didn't come in for the visit** | Creator | The restaurant reports a no-show. The creator can dispute it within 7 days, and an admin decides |
| **Creator delivered the video late** | Creator | The first video arrives after the video deadline |
| **Restaurant didn't confirm the visit within 3 days** | Restaurant | Counted once, 3 days after the visit day |

A restaurant not reviewing a video in 7 days is **not** a missed deadline: the video is simply approved for it.

How early endings and admin rulings affect the score is laid out case by case in [How collabs end](collab-endings.md).

### Colors

The score is colored so problems stand out:

| Score | Shown as |
|---|---|
| 4.0 and up | Green |
| 3.0 to 3.9 | Normal text |
| 2.5 to 2.9 | ⚠ Yellow |
| 2.0 to 2.4 | ⚠ Orange |
| Below 2.0 | ⚠ Red |

### Where it shows

- **Their own profile** (More → Profile): the score with a breakdown, for example "4.2 ★ · 3 ratings (average 4.7) · 1 missed deadline", and a list of the missed deadlines.
- **Their profile as others see it**, opened from a collab or a creator card.
- **Creator cards** on a restaurant's Dashboard.

Trust scores are visible to approved creators, restaurants and admins only.

---

## "Work together again?"

After a collab ends, each side is asked: *How was your experience with them? Would you like to work with them again in the future?* The other side **isn't told the answer**.

| Answer | For a restaurant | For a creator |
|---|---|---|
| **Yes** | The creator joins its **Past creators** row and stays in its suggestions | Stays open to more offers from that restaurant |
| **No** | They won't be suggested to each other again, and the restaurant can't send that creator offers | They won't be suggested to each other again |

Either side can **Change my answer** later. A restaurant can also take a creator off its Past creators row, which puts them back in the regular suggestions.

---

## Not finished yet, and suggested next steps

- **Tier unlocks.** "Work together again?" should unlock the next tier when both sides say yes (PRD 5.6). Not built.
- **Ratings visibility** needs Nikki's sign-off (members only today).
- **Matching doesn't use ratings yet.** Trust scores show on creator cards, but suggestions aren't ranked by them. The PRD wants ratings to affect future matches.
