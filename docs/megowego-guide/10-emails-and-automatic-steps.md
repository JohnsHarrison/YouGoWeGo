# Part 10: Emails, reminders and automatic steps

[← Back to the guide](README.md)

**Version 1.0 (December 2026). Subject to change.** This describes the app as it is today; later versions will record changes.

MeGoWeGo emails people whenever something needs their attention, and a few things happen on their own on a timer. This part lists all of them.

---

## How emails work

- Each email has a short subject, one line saying what happened, and an **Open the app** link (straight to the collab, when there is one).
- Emails go to the address on the account. Diners get emails only about their own account (warnings and suspensions).
- Each reminder is sent **once**: nobody gets the same reminder twice for the same date.
- Dates follow **Hawaii time**, like every date in the app.

---

## Every email

### Accounts

| Subject | Sent to | When |
|---|---|---|
| New account waiting for approval | Admins | A creator or restaurant submits their profile |
| You're approved | The account | An admin approves the profile |
| Your profile needs changes | The account | An admin sends it back, with a note |
| A warning about your account | The account | An admin sends a warning |
| Your account is suspended | The account | An admin suspends it (open collabs are cancelled) |
| Your account is active again | The account | An admin unsuspends it |
| Accepting offers is turned off | The creator | An admin turns off their Accepting offers at their request |

### Offers and matches

| Subject | Sent to | When |
|---|---|---|
| You have a new match | Both | An admin pairs them by hand |
| New collab offer | Creator | A restaurant sends an offer |
| An offer runs out in 2 days | Creator | 2 days before the visit window ends, if still unanswered |
| An offer ran out of time | Both | The window passed with no answer. Nobody is penalized |
| Your offer was accepted | Restaurant | The creator accepts and books a day |
| Your offer was declined | Restaurant | The creator declines |
| An offer was withdrawn | Creator | The restaurant withdraws an offer |
| Allergy details changed on your offer | Creator | The restaurant changes the ingredients or allergens of a dish in their comp |

### The visit

| Subject | Sent to | When |
|---|---|---|
| A visit was rescheduled | Restaurant | The creator moves their visit day |
| Visit confirmed: your video is due | Creator | The restaurant confirms the visit |
| Missed deadline: confirm the visit | Restaurant | 3 days after the visit day, still not confirmed |
| You missed your visit | Creator | The restaurant gives them another day |
| Visit marked as missed | Creator and admins | The restaurant reports a no-show |
| A creator disputed a no-show | Restaurant | The creator disputes the no-show (admins get "A collab ending needs a decision") |

### The video and review

| Subject | Sent to | When |
|---|---|---|
| Your video is due tomorrow | Creator | The day before the video deadline |
| Your video is overdue | Creator | The day after the deadline, if no video is in |
| Deadline extended | Creator | The restaurant gives more time |
| Your video is ready to review | Restaurant | The creator delivers a video |
| A video is waiting for your review | Restaurant | 2 days left to review |
| Last day to review a video | Restaurant | 1 day left to review |
| Revision requested | Creator | The restaurant asks for a revision |
| Your video was approved | Creator | The restaurant approves it, or it's approved automatically |
| Video approved automatically | Restaurant | Nobody reviewed it in 7 days |
| Your video is in a Showcase | Creator | The restaurant features it, so they can choose about credit |

### Changes and requests during a collab

| Subject | Sent to | When |
|---|---|---|
| A change was requested on your collab | The other side | New dates, more time, a different comp and so on |
| Your request was accepted | The one who asked | The other side says yes |
| Your request was declined | The one who asked | The other side says no |
| Cancel a collab by agreement? | The other side | One side asks to cancel by agreement |
| A cancel request was disputed | Admins | One side says the other asked to cancel, the other denies it |

### Endings and rulings

| Subject | Sent to | When |
|---|---|---|
| A creator withdrew from your collab | Restaurant | The creator withdraws |
| Your visit was cancelled | Creator | The restaurant cancels before the visit |
| A collab was cancelled | The other side | Someone deletes their account mid-collab |
| A collab was closed | Creator and admins | The restaurant declines the revised video |
| A collab was closed as overdue | Creator and admins | The restaurant closes a collab whose video never came |
| A restaurant is closing collabs often | Admins | A restaurant has closed 2 of its last 5 finished collabs |
| A collab ending needs a decision | Admins | An ending goes to review |
| Urgent: safety report | Admins | Someone ends a collab with a safety concern |
| An admin reviewed your collab | Both | An admin decides a review |
| An admin reviewed a closed collab | Both | An admin rules on a close |

### Admin tools

| Subject | Sent to | When |
|---|---|---|
| A collab was cancelled by MeGoWeGo | Both | An admin cancels a collab |
| MeGoWeGo suggests cancelling by agreement | Both | An admin suggests it |
| A collab's dates were updated | Both | An admin fixes the dates |
| A collab's comp items were updated | Both | An admin fixes the comp |

---

## Automatic steps

These run on their own, without anyone pressing a button.

| Job | How often | What it does |
|---|---|---|
| **Collab reminders** | Every hour (at :30) | Sends the offer, video and review reminders above, and closes offers whose visit window has passed with no answer |
| **Restaurant deadlines** | Every hour (at :15) | Records a missed deadline for visits not confirmed within 3 days, and approves videos not reviewed within 7 days |
| **Video clean-up** | Every night | Deletes video files 30 days after delivery, unless they're in a Showcase. The collab still shows a video was delivered |

### Rules that apply without a job

Some things happen the moment they're checked, rather than on a timer:

- **Ratings** are revealed once both sides have rated, or once 14 days have passed since the collab ended ([Part 7](07-trust-and-ratings.md)).
- **Trust scores** are worked out fresh every time they're shown, so they always reflect the latest ratings and penalties.
- **Monthly budgets** are added up fresh each time, from the offers waiting and accepted that month ([Part 4](04-restaurants.md)).

### What doesn't happen automatically

- A **late video** doesn't end the collab on its own. Once the deadline passes, the restaurant chooses to **Extend deadline** (once) or **Close collab**. See [How collabs end](collab-endings.md), case 9.
- An **unconfirmed visit** stays open: the restaurant can still confirm it after the missed deadline is recorded.

---

## Not finished yet, and suggested next steps

- **Redeploy the email service** so every email above goes out with its own subject. Until then, some newer ones arrive as "Update on your collab".
- **The 3-day visit confirmation check uses UTC dates** instead of Hawaii time. A one-line fix.
- **Missing emails the PRD asks for:** an upcoming visit reminder, and "new tier unlocked" (once tiers exist).
- **Text or push notifications** can come later; the PRD says email is fine for now.
