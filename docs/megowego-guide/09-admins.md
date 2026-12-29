# Part 9: Admins

[← Back to the guide](README.md)

**Version 1.0 (December 2026). Subject to change.** This describes the app as it is today; later versions will record changes.

**Admins** are MeGoWeGo staff. They approve new creator and restaurant accounts, decide who (if anyone) is penalized when a collab ends early, and step in when something goes wrong. Admin accounts are set up by MeGoWeGo, not through sign-up.

Admins have three tabs: **Explore · Admin · More**. Everything below is on the **Admin** tab unless it says otherwise.

---

## The Admin tab, top to bottom

| Section | What it's for |
|---|---|
| **Waiting for approval** | Creators and restaurants who submitted their profile. "All caught up." when empty |
| **Approved accounts** | Every approved creator and restaurant, with **View profile** |
| **Suspended accounts** | Accounts currently suspended (only shown when there are any) |
| **Diners** | Every diner, with **View profile** |
| **Pair a restaurant with a creator** | Matching two accounts by hand |
| **Reviews to decide** | Collab endings waiting for a penalty decision, urgent ones first |
| **Needs a look** | Collabs that ended badly (no-show, closed, expired) and aren't already waiting for a review |
| **Sent over budget** | Offers a restaurant sent even though they went over its monthly budget |
| **Active collabs** | Every collab still in progress |

Admins can open any account or collab from these lists, and they see everything on it (see [Part 2](02-who-can-see-what.md)).

---

## Approving accounts

When a creator or restaurant submits their profile, admins get an email ("New account waiting for approval") and it appears under **Waiting for approval**.

1. Tap **Review profile** to see everything they entered: contact details, past work, platforms, food, city and availability for creators; address, hours, cuisine, specialties, vibe and what they're looking for for restaurants.
2. Choose:
   - **Approve:** they're emailed "You're approved" and can start using the app.
   - **Send back for changes:** a note is required. They're emailed "Your profile needs changes", see the note, fix their profile and resubmit.

Every decision is recorded on the account's history. Diners don't need approval.

---

## Pairing by hand

**Pair a restaurant with a creator** lets an admin pick one approved restaurant and one approved creator (with **View creator's profile** to check first) and **Pair them**. Both are emailed "You have a new match". Pairs normally form on their own when a creator accepts a first offer (see [Part 6](06-collab-walkthrough.md)).

If either side earlier said they wouldn't work with the other again, pairing is blocked, with **View the collab where this was said**.

---

## Deciding reviews

When a collab is closed, cancelled or withdrawn in a way that might be someone's fault, it goes to **Reviews to decide**, and admins are emailed ("A collab ending needs a decision"). Safety reports and day-of cancellations are marked **Urgent** and listed first, and a safety report also sends "Urgent: safety report".

On the collab, the admin reads what happened (the reasons and notes both sides gave) and picks one:

- **No penalty**
- **−0.5 to *the creator***
- **−0.5 to *the restaurant***

For a disputed no-show the choices are **Uphold the no-show** or **Overturn the no-show**. Both sides are emailed the result ("An admin reviewed your collab"), and the admin can **Change decision** later.

Which endings go to review, and which never cost anyone points, is listed case by case in [How collabs end](collab-endings.md).

---

## Account tools

Every account's page has **Account actions**:

| Action | What it does |
|---|---|
| **Warn** | Sends a message the person sees on their Dashboard (diners: on their Profile) until they tap "Got it". Shown as "Not seen yet" until then |
| **Turn off their Accepting offers** | For a creator: they stay visible but get no new offers. Suggested as a first step, before suspending |
| **Suspend this account** | They can't use the app, their open collabs are cancelled, and they're emailed. Asks **Yes, suspend** or **Don't suspend** first, and suggests **Warn instead** |
| **Unsuspend** | Their account works again, and they're emailed |

Each action needs a **reason**: Policy violation, Safety concern, Fake or fraudulent account, At the user's request, or Other, plus a message to the person (required for warnings and suspensions). Every action is listed on the account's history. What happens to a suspended account's collabs is in [How collabs end](collab-endings.md), case 15.

---

## Collab tools

On any active collab, **Step in on this collab** opens the admin tools. The admin says why (Dispute between both sides, Safety concern, Platform error, or Other), then picks:

| Tool | What it does |
|---|---|
| **Suggest cancel by agreement** | Asks both sides to cancel by agreement, so nobody loses points if they both agree. Suggested first; only possible while a visit is booked or a video is due |
| **Fix the dates** | Changes the visit window, visit day or video deadline, for example after a platform error. Both sides are told |
| **Fix the comp items** | Replaces the collab's dishes with one of the restaurant's comp lists (**Use this comp list**). Both sides are told |
| **Cancel this collab** | Ends it now. A description of what happened is required, and the admin chooses the **penalty**: No penalty, or −0.5 to one side |

Details are in [How collabs end](collab-endings.md), case 16.

---

## Diners and fake loves

Admins can open any diner's profile. Under **Dishes marked** they see every dish the diner marked, by restaurant, and can:

- **Remove** a single mark, or
- **Remove all their marks**, if they look fake (asked to confirm, with **Keep them** to back out).

Removed loves come off the dishes' public counts straight away. The 3-love minimum and the 50-marks-a-day limit for new accounts are described in [Part 8](08-diners-and-public-pages.md).

---

## Emails admins get

| Email | When |
|---|---|
| New account waiting for approval | Someone submitted their profile |
| A collab ending needs a decision | A collab went to review, including a disputed no-show |
| Urgent: safety report | Someone ended a collab with a safety concern |
| A collab was closed | A restaurant declined a revised video |
| A restaurant is closing collabs often | A restaurant closed 2 of its last 5 finished collabs |
| A cancel request was disputed | One side says the other asked to cancel, and the other side denies it |
| Visit marked as missed | A restaurant reported a no-show |
| A collab was closed as overdue | A video was never delivered and the collab was closed |

---

## Not finished yet, and suggested next steps

- **Measuring success.** The PRD lists how we'll know it works (content worth more than the food, Tier 1 leading to Tier 2, people coming back). There's no admin view of those numbers yet.
- **Admin accounts** are created by hand in the database.
- **Tier 2 and 3 deals** will need admin tools for disputes once they exist.
