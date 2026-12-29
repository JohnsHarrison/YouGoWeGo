# How collabs end on MeGoWeGo

[← Back to the guide](README.md)

**Version 1.0 (December 2026). Subject to change.** This is the first full version of the rules for how collabs end early or go off track. Everything in it is built and live in the app; Part 7 records how it was built. Later versions will record any changes.

It belongs to [the MeGoWeGo guide](README.md): for a collab that goes to plan, see [Part 6](06-collab-walkthrough.md). This document explains every way a collab can end early, what each person sees, what they can do to keep it going, what happens with every choice they make, and how it affects their trust score. It's written for someone new to the system.

---

## Part 1: The basics

### What a collab is

MeGoWeGo matches **restaurants** with **food creators** (people who post food videos on TikTok, Instagram, YouTube and similar). A **collab** is one deal between them:

1. The restaurant sends the creator an **offer**: a list of dishes it will give the creator for free (the **comp**, short for complimentary), a range of days the creator can visit (the **visit window**), a date the video is due, and the terms for using the video.
2. The creator **accepts** and picks a visit day.
3. The creator **visits**, eats, and films.
4. The creator **uploads the video**.
5. The restaurant **reviews** it. It can approve it, or ask for one round of changes (a **revision**).
6. Once approved, the collab is **done**. The restaurant can download the video and feature it on its public **Showcase** page.

**Admins** are MeGoWeGo staff. They approve new accounts and step in when something goes wrong.

### The tracker

Every collab shows a progress bar with five steps:

**Offer → Visit → Video → Review → Done**

When a collab ends early, the bar stops at the step where it ended and changes color:

| Color | Meaning | Example |
|---|---|---|
| **Green** | Completed successfully | The video was approved |
| **Red** | Something went wrong | The creator didn't show up |
| **Grey** | It ended, but nobody did anything wrong | The creator politely declined the offer |

### The trust score

Every creator and restaurant has a **trust score** from 1.0 to 5.0, shown on their profile. It's how the other side judges whether they're reliable.

- It starts as the **average of the star ratings** they've received after collabs (5.0 if they have penalties but no ratings yet; shown as "New" if nothing has happened at all).
- **Penalties** are subtracted from it: usually **0.5** each, sometimes 0.25.
- It never goes below **1.0**.

Most of this document is about *when* a penalty applies and *who* decides.

### Who decides a penalty

There are two kinds of penalty:

- **Automatic:** the app applies it the moment something happens, because the facts are clear. Example: the video deadline passed and no video was uploaded.
- **Admins decide:** the situation could be anyone's fault, so it goes to an admin, who reviews what happened and chooses **no penalty** or **−0.5**, and **to whom**. Until they decide, nobody loses points.

---

## Part 2: The rules that apply everywhere

### Picking a reason

Whenever someone ends a collab, they pick a **reason** from a short list, such as "My schedule changed and I can't make the visit".

- Once a collab is under way (from the visit stage on), **a reason is required**. The button to end the collab stays disabled until one is picked.
- A reason is **optional** only when a creator **declines an offer** or a restaurant **withdraws an offer** (cases 1 and 2). Nothing has been agreed yet, so saying no should stay quick.
- When nobody chooses to end it (it expired, or someone deleted their account), the app records the reason itself.
- Every list ends with **Other** for anything that doesn't fit.

### Adding a note

Alongside the reason, people can write a **note** in their own words. A note is **required in only two situations**:

1. They picked **Other**, because the list doesn't explain it.
2. They picked a **safety reason** (below).

Every other note is optional.

### Safety reasons

Three reasons are about how someone was treated: case 4 reason 5, case 5 reason 6, and case 8 reason 6. When one is picked, the person sees a message such as:

> **We take the safety of our users very seriously. Tell us what went wrong.**
> Only MeGoWeGo admins see this. The restaurant won't.

The note is **required**, **only admins can read it** (the other side sees just the reason label), and **admins are alerted straight away**. Any penalty is the admins' decision.

### Suggested solutions

Many reasons come with a **suggested solution**: a way to fix the problem without ending the collab. The person always gets a choice between trying the suggestion and ending the collab anyway. Every choice, and its result, is laid out in Part 3.

Three rules decide the trust score:

1. **Ending the collab instead of trying the suggestion:** the case's normal penalty applies.
2. **Trying the suggestion and the other side agrees:** the collab continues with the change. No penalty.
3. **Trying the suggestion and the other side says no:** the collab is **not** closed. It continues on the **original** terms, and the person is asked again:

   > *Restaurant* said no to new dates. Your visit stays on **Fri, 3/12**.
   > **[Keep my visit]**  **[End the collab]**

   | Choice | Result | Trust score |
   |---|---|---|
   | Keep going | The collab continues as originally agreed | None |
   | End the collab | It ends where it is | **Admins decide.** They can also penalize the side that refused, if the refusal was unreasonable. |

**One exception: offers.** When a creator declines an offer (case 1), the offer is declined with *every* button. The suggestions just add an extra step, such as sending the restaurant a note.

---

## Part 3: Every case, one by one

In this part, **Result** says what happens straight after a choice, and **Trust score** says how that choice affects anyone's score.

### Offer stage

The restaurant has sent an offer; the creator hasn't accepted yet.

---

#### Case 1. The creator declines an offer

**What's happening:** the creator doesn't want this offer.

**Where it ends:** Offer, **grey**. Status: "Declined".

**Trust score:** no effect for any choice. Saying no to an offer is always allowed.

**Reason:** optional.

**Reason 1: Not my kind of food**

| Choice | Result |
|---|---|
| Decline and ask for different dishes | The offer is declined. The creator browses the restaurant's menu (names, photos, descriptions, dietary badges and prices, never the restaurant's costs), picks the dishes they'd rather feature and adds an optional note. The restaurant receives the request and can send a new offer. |
| Just decline | The offer is declined. The restaurant sees the reason. |

**Reason 2: The comp isn't enough for the work asked**

| Choice | Result |
|---|---|
| Decline and ask for a bigger comp | The offer is declined, and the restaurant receives the creator's note asking for more. It can send a new offer. |
| Just decline | The offer is declined. The restaurant sees the reason. |

**Reason 3: The dates don't work for me**

| Choice | Result |
|---|---|
| Decline and suggest other dates | The offer is declined, and the restaurant receives the dates the creator is free. It can send a new offer for those dates. |
| Decline and update my availability | The offer is declined, and the creator is taken to their availability settings, so future offers fit their schedule. |
| Just decline | The offer is declined. The restaurant sees the reason. |

**Reason 4: I don't agree with the terms or video rights**

| Choice | Result |
|---|---|
| Decline and say which terms | The offer is declined, and the restaurant receives the creator's note about which terms. It can adjust them and send a new offer. |
| Just decline | The offer is declined. The restaurant sees the reason. |

**Reason 6: I'm not taking collabs right now**

The creator sees:

> **Taking a break?** Turn off Accepting offers so restaurants can't send you new ones until you're ready. You can turn it back on any time in your profile.

| Choice | Result |
|---|---|
| Decline and turn off offers | The offer is declined, and **Accepting offers** is turned off. Restaurants can't send new offers until the creator turns it back on. |
| Just decline | The offer is declined. New offers still arrive. |

If the creator has other offers waiting, they're also asked:

> You have 2 other offers waiting.

| Choice | Result |
|---|---|
| Decline those too | Each waiting offer is declined with this same reason. |
| Keep them | The waiting offers stay open, and the creator can still accept them. |

**Reasons with no solution**

| Reason | Result |
|---|---|
| 5. Too far away | The offer is declined. (No solution for now.) |
| 7. Other (note required) | The offer is declined, and the restaurant sees the note. |

---

#### Case 2. The restaurant withdraws an offer

**What's happening:** the restaurant takes back an offer before the creator has answered.

**Where it ends:** Offer, **grey**. Status: "Withdrawn".

**Trust score:** no effect for any choice.

**Reason:** optional.

**Reason 2: I want to change the comp list or dates**

| Choice | Result |
|---|---|
| Edit and resend | The offer builder opens, filled in with this offer. When the restaurant sends the edited version, this offer is withdrawn and the new one replaces it in one step. |
| Just withdraw | The offer is withdrawn. |

**Reason 3: Our plans or budget changed**

*Background:* restaurants can set a **monthly budget** for what their comps cost them to make. The app warns them before an offer goes over it.

| Choice | Result |
|---|---|
| Raise my budget | A budget field appears right there. The restaurant raises or removes its budget, and the offer stays open. |
| Withdraw the offer | The offer is withdrawn. |

**Reasons with no solution**

| Reason | Result |
|---|---|
| 1. Sent by mistake | The offer is withdrawn. |
| 4. We're working with another creator for this | The offer is withdrawn. |
| 5. Other (note required) | The offer is withdrawn, and the creator sees the note. |

---

#### Case 3. The offer runs out of time

**What's happening:** the creator never answered, and the visit window has passed. Nobody chose to end it, so there are no choices.

**Where it ends:** Offer, **grey**. Status: "Offer expired".

**Trust score:** no effect.

**Details:**
- The creator gets a **reminder 2 days before** the offer runs out.
- Once it expires, it's **closed for good**. The restaurant can send a brand-new offer if it wants.
- An expired offer **stops counting toward the restaurant's monthly budget**.

---

### Visit stage

The creator has accepted and booked a visit day.

---

#### Case 4. The creator withdraws before the visit

**What's happening:** the creator can't or won't go.

**Where it ends (if withdrawn):** Visit, **red**. Status: "Withdrawn by the creator".

**Trust score if withdrawn:** **admins decide**, for every reason. There's no automatic penalty, even for last-minute withdrawals. Admins look at the timing and the reason.

**Reason:** required.

**Reason 1: My schedule changed and I can't make the visit**

| Choice | Result | Trust score |
|---|---|---|
| Move my visit | The creator picks another day within the visit window. The collab continues. | None |
| Ask for new dates | The restaurant is asked to extend the visit window. **If it agrees:** the creator picks a new day and the collab continues. **If it says no:** the visit stays on the original day, and the creator can keep it or end the collab. | None if it continues. Admins decide if the creator then ends it. |
| No, withdraw | The collab ends at Visit, red. | Admins decide |

**Reason 3: Health or personal emergency**

| Choice | Result | Trust score |
|---|---|---|
| Move my visit | As above. | None |
| Ask for new dates | As above. | None if it continues. Admins decide if the creator then ends it. |
| Cancel by agreement | The restaurant is asked to agree to cancel (case 13). **If it agrees:** the collab ends, grey. **If it says no:** the collab continues, and the creator can keep the visit or withdraw. | None if agreed. Admins decide if the creator then withdraws. |
| No, withdraw | The collab ends at Visit, red. | Admins decide |

**Reason 4: The restaurant asked me to cancel**

| Choice | Result | Trust score |
|---|---|---|
| Cancel by agreement | The restaurant is asked to confirm. **If it confirms:** the collab ends, grey. **If it says it didn't ask:** the collab continues, and admins are flagged. | None if confirmed. Admins decide otherwise. |
| No, withdraw | The collab ends at Visit, red. | Admins decide |

**Reasons with no solution**

| Reason | Result | Trust score |
|---|---|---|
| 2. I changed my mind about working with this restaurant | The collab ends at Visit, red. | Admins decide |
| 5. Concerns about the restaurant (conduct, safety, or the offer isn't what was agreed). **Safety reason:** the creator sees "We take the safety of our users very seriously. Tell us what went wrong." Note required, and admins only. | The collab ends at Visit, red. Admins are alerted straight away. | Admins decide |
| 6. Other (note required) | The collab ends at Visit, red. | Admins decide |

---

#### Case 5. The restaurant cancels before the visit

**What's happening:** the restaurant can't or won't host the creator.

**Where it ends (if cancelled):** Visit, **red**. Status: "Cancelled by the restaurant".

**Trust score if cancelled:** **admins decide**, for every reason, including cancelling on the visit day. Day-of cancellations are marked so admins see them first, because the creator may have set the day aside.

**Reason:** required.

**Reason 1: We're closed that day (holiday, private event, repairs)**

| Choice | Result | Trust score |
|---|---|---|
| Propose new visit dates | The restaurant offers new dates. **If the creator picks one:** the visit moves and the collab continues. **If the creator says no:** the visit stays on the original day, and the restaurant can host it or cancel. | None if it continues. Admins decide if the restaurant then cancels. |
| No, cancel the visit | The collab ends at Visit, red. | Admins decide |

**Reason 2: We can't serve the comp items anymore**

| Choice | Result | Trust score |
|---|---|---|
| Swap comp items | The restaurant picks replacement dishes, and the creator reviews the change (see Part 4). | See Part 4 |
| No, cancel the visit | The collab ends at Visit, red. | Admins decide |

**Reason 3: We're short-staffed or too busy that day**

| Choice | Result | Trust score |
|---|---|---|
| Propose new visit dates | As in reason 1. | None if it continues. Admins decide if the restaurant then cancels. |
| No, cancel the visit | The collab ends at Visit, red. | Admins decide |

**Reason 4: Our budget or plans changed: we're pausing creator collabs**

| Choice | Result | Trust score |
|---|---|---|
| Raise my budget | A budget field appears right there. The restaurant raises or removes its budget, and the visit goes ahead. | None |
| Cancel the visit | The collab ends at Visit, red. | Admins decide |

**Reason 5: The creator asked us to cancel**

| Choice | Result | Trust score |
|---|---|---|
| Cancel by agreement | The creator is asked to confirm. **If they confirm:** the collab ends, grey. **If they say they didn't ask:** the collab continues, and admins are flagged. | None if confirmed. Admins decide otherwise. |
| No, cancel the visit | The collab ends at Visit, red. | Admins decide |

**Reasons with no solution**

| Reason | Result | Trust score |
|---|---|---|
| 6. Concerns about the creator (conduct, messages, or something on their profile). **Safety reason:** the restaurant sees "We take the safety of our creators very seriously. Tell us what happened." Note required, and admins only. | The collab ends at Visit, red. Admins are alerted straight away. | Admins decide |
| 7. Other (note required) | The collab ends at Visit, red. | Admins decide |

---

#### Case 6. The booked day becomes a closed day

**What's happening:** the restaurant edits its opening hours, and a creator's booked day is now a day it's closed. This isn't an ending by itself.

Before the hours are saved, the restaurant sees a warning naming the affected visit:

| Choice | Result | Trust score |
|---|---|---|
| Propose new visit dates | The new hours are saved, and the creator is offered new dates, as in case 5 reason 1. | None if it continues |
| Keep the visit | The new hours are saved, but the restaurant still hosts the creator on the booked day. | None |
| Cancel the visit | The new hours are saved, and this becomes case 5 with reason 1 already picked. | Admins decide |

---

#### Case 7. The creator doesn't show up (no-show)

**What's happening:** the visit day has passed, and the restaurant says the creator never came in.

**Where it ends (if reported):** Visit, **red**. Status: "No-show".

**The restaurant's choice:**

| Choice | Result | Creator's trust score |
|---|---|---|
| Give them another day | The creator rebooks a day within the window. **If they come in:** the collab continues as normal. **If they miss the new day too:** it ends as a no-show. | None if they come in. −0.5 (automatic) if they miss the new day. |
| Report a no-show | The collab ends at Visit, red. The restaurant can add an optional note. | −0.5 (automatic) |

**The creator's choice after a no-show is reported** (available for 7 days):

| Choice | Result |
|---|---|
| This isn't right | The creator disputes it, picking a reason: (1) I came in and was served, (2) I came in but was turned away, (3) The visit date had been changed, (4) Other (note required). It goes to admins. |
| Leave it | The no-show stands. |

**The admin's choice on a dispute:**

| Choice | Result | Trust score |
|---|---|---|
| Uphold the no-show | Nothing changes. | The creator keeps the −0.5 |
| Overturn the no-show | The no-show is removed from the record. | The creator's −0.5 is removed, and the restaurant gets −0.5 |

---

### Video stage

The visit happened, and the creator now owes the video: either the first version or a revision.

---

#### Case 8. The creator withdraws after the visit

**What's happening:** the creator already received the free meal but won't deliver the video.

**Where it ends (if withdrawn):** Video, **red**. Status: "Withdrawn by the creator". Any video already uploaded stays with the creator.

**Trust score if withdrawn:** **−0.5** to the creator (automatic), because the restaurant gave the comp and got nothing back. **Admins decide** instead for reason 6, or if the creator tried a suggestion and the restaurant refused it.

**Reason:** required.

**Reason 1: I can't meet the agreed deadline**

| Choice | Result | Trust score |
|---|---|---|
| Ask for more time | The restaurant is asked to extend the deadline (each restaurant can extend a deadline once per collab, so this is only offered if it hasn't been used). **If it agrees:** the deadline moves and the collab continues. **If it says no:** the original deadline stands, and the creator can still deliver or withdraw. | None if it continues. Admins decide if the creator then withdraws. |
| No, withdraw | The collab ends at Video, red. | −0.5 to the creator |

**Reason 2: I can't make the requested changes** *(only after a revision request)*

| Choice | Result | Trust score |
|---|---|---|
| Deliver what I can | The creator uploads a version with a note explaining what they couldn't change. The restaurant reviews it as normal and may approve it. | None |
| No, withdraw | The collab ends at Video, red. | −0.5 to the creator |

**Reason 3: My footage didn't turn out or was lost**

| Choice | Result | Trust score |
|---|---|---|
| Ask to come back and film again | The restaurant is asked for a second visit day. **If it agrees:** the creator picks the day, the deadline moves with it, and the collab continues. **If it says no:** the original deadline stands, and the creator can still deliver or withdraw. | None if it continues. Admins decide if the creator then withdraws. |
| No, withdraw | The collab ends at Video, red. | −0.5 to the creator |

**Reason 5: Health or personal emergency**

| Choice | Result | Trust score |
|---|---|---|
| Ask for more time | As in reason 1. | None if it continues. Admins decide if the creator then withdraws. |
| Cancel by agreement | The restaurant is asked to agree to cancel (case 13). **If it agrees:** the collab ends, grey. **If it says no:** the collab continues, and the creator can deliver or withdraw. | None if agreed. Admins decide if the creator then withdraws. |
| No, withdraw | The collab ends at Video, red. | −0.5 to the creator |

**Reasons with no solution**

| Reason | Result | Trust score |
|---|---|---|
| 4. I changed my mind about working with this restaurant | The collab ends at Video, red. | −0.5 to the creator |
| 6. Concerns about the restaurant (how I was treated, or the comp wasn't as offered). **Safety reason:** the creator sees "We take the safety of our users very seriously. Tell us what happened during your visit." Note required, and admins only. | The collab ends at Video, red. Admins are alerted straight away. | Admins decide |
| 7. Other (note required) | The collab ends at Video, red. | −0.5 to the creator |

---

#### Case 9. The video is never delivered

**What's happening:** the deadline passed with no video.

**Before it gets there:** the creator gets a "**Video due tomorrow**" reminder and a "**Video overdue**" reminder.

**The restaurant's choice once the deadline has passed:**

| Choice | Result | Creator's trust score |
|---|---|---|
| Extend the deadline (shown first, only if the restaurant hasn't used its one extension) | The restaurant picks a new deadline. The collab continues. | None, as long as the video arrives by the new deadline |
| Close the collab | It ends at Video, red. Status: "Expired: no video delivered". | −0.5 (automatic) |

---

#### Case 10. The restaurant wants out after the visit

**What's happening:** the restaurant has hosted the visit but no longer wants the video.

**The rule:** the restaurant **can't cancel** at this point, because it already received the visit and the creator is doing the work. Its options are:

| Choice | Result | Trust score |
|---|---|---|
| Cancel by agreement | The creator is asked to agree (case 13). **If they agree:** the collab ends, grey. **If they say no:** the collab continues. | None |
| Wait for the video | The restaurant reviews the video when it arrives and approves or declines it (case 11). | None |

---

### Review stage

The creator has uploaded a video, and the restaurant is reviewing it.

---

#### Case 11. The restaurant declines the revised video

**Background:** the restaurant can always ask for **one revision**, with a note saying what to change. This case is about the *revised* video still not being right.

**Reason:** required. The restaurant picks one, then chooses what to do.

| # | Reason |
|---|---|
| 1 | The revision didn't address my notes |
| 2 | The food or restaurant isn't shown well |
| 3 | Video or audio quality |
| 4 | Missing required content (tags, mentions, length) |
| 5 | Content we can't use (music, branding, anything inappropriate) |
| 6 | Other (note required) |

**The restaurant's choice:**

| Choice | Result | Trust score |
|---|---|---|
| Give one more chance | The creator gets one final revision, with a new note from the restaurant. The collab goes back to the video stage. If the restaurant declines that final version too, **Close the collab** is the only option left. | None |
| Close the collab | It ends at Review, red. Status: "Closed: no final video agreed". The restaurant can no longer watch or download the videos; they stay with the creator. | No penalty until an admin rules (below) |

Before closing, the restaurant sees: "Closing doesn't lower anyone's trust score unless an admin finds it unfair."

**What each side sees after a close:**
- Restaurant: "You declined the revised video, so this collab is closed. The video won't be added to your account and can't go in your Showcase."
- Creator: "*Restaurant* didn't approve your revised video, so this collab is closed. They can't download or use the video."

**The admin's choice on every close** (after watching both versions):

| Choice | Result | Trust score |
|---|---|---|
| Close was fair | The ruling is recorded, and both sides are told. | −0.5 to the creator |
| Close was unfair | The ruling is recorded, and both sides are told. | −0.5 to the restaurant |
| (No ruling yet) | The close waits in the admins' list. | None |

Admins can change a ruling later.

**Restaurants that close often:** if a restaurant closes 2 or more of its last 5 finished collabs, it loses **0.25** for each close after the first (automatic), and admins are told. This stops restaurants from collecting videos and then rejecting them.

---

#### Case 12. The video is approved automatically

**What's happening:** the restaurant didn't review the video within 7 days of it being uploaded, so the app approves it automatically. This is a **success**: the creator did their part. There are no choices.

**Where it ends:** Done, **green**.

**Trust score:** **no penalty** for anyone.

**Details:** the restaurant is reminded **2 days and 1 day** before its 7-day review deadline.

---

### Any stage

---

#### Case 13. Both sides agree to cancel

**What's happening:** something came up that isn't anyone's fault, and both sides would rather end it. It can be proposed while a visit is booked or while the video is due.

**Where it ends (if agreed):** the current step, **grey**. Status: "Cancelled by agreement".

**Trust score:** no effect for either side, whatever happens.

**Step 1: the proposer picks a reason.** Where a fix exists, it's suggested first:

| Reason | Choice | Result |
|---|---|---|
| 1. Scheduling didn't work out | Propose new visit dates | The other side picks a new date (as in case 5 reason 1). The collab continues. |
| | Continue to cancel | Goes to step 2. |
| 2. Restaurant closure or emergency | Propose new visit dates for after reopening | As above. |
| | Continue to cancel | Goes to step 2. |
| 3. Personal emergency | Ask for more time, or new dates | As in case 8 reason 1, or case 4 reason 1. |
| | Continue to cancel | Goes to step 2. |
| 4. The comp items aren't available | Swap comp items | The creator reviews the change (Part 4). |
| | Continue to cancel | Goes to step 2. |
| 5. Other (note required) | Continue to cancel | Goes to step 2. |

**Step 2: the other side answers.** Until they do, nothing changes.

| Choice | Result |
|---|---|
| Agree | The collab ends at the current step, grey. |
| Keep the collab | The collab continues as normal. |

---

#### Case 14. Someone deletes their account mid-collab

**What's happening:** a creator or restaurant deletes their MeGoWeGo account while collabs are still open.

Before deleting, they see their open collabs: "Finish or cancel these first?"

| Choice | Result | Trust score |
|---|---|---|
| Finish or cancel these first | They're taken to their open collabs, and nothing is deleted. | None |
| Delete anyway | The account is deleted. Every open collab ends at its current step, grey. Status: "Cancelled: account deleted", and the other side is told "*Name* deleted their account." Finished collabs, ratings and videos stay for the other side, shown as from a "Deleted creator" or "Deleted restaurant". | No effect on the other side |

---

#### Case 15. An admin suspends an account

**What's happening:** an admin removes an account from the platform.

**If suspended:** all of that account's open collabs end at their current step, **red**. The other side sees "This collab was cancelled by MeGoWeGo", but not why, which protects everyone's privacy. The account is hidden from discovery. **No effect** on the other side's trust score.

**Reason (admins only):**

**Reason 1: Policy violation**

| Choice | Result |
|---|---|
| Warn instead | The user gets a warning message. The account and its collabs carry on. |
| Suspend the account | As described above. |

**Reason 4: At the user's request**

| Choice | Result |
|---|---|
| *Creator:* Turn off their Accepting offers instead | New offers stop, and the account and its open collabs carry on. |
| *Restaurant:* (no switch exists) | The admin is told: "Suggest they stop sending offers. Suspend only if they want to be hidden from guests too." |
| Suspend the account | As described above. |

**Reasons with no solution**

| Reason | Result |
|---|---|
| 2. Safety concern | The account is suspended. |
| 3. Fake or fraudulent account | The account is suspended. |
| 5. Other (note required) | The account is suspended. |

---

#### Case 16. An admin cancels a single collab

**What's happening:** an admin ends one collab without suspending anyone, for example when both sides complain about each other.

**If cancelled:** it ends at the current step, **red**. Status: "Cancelled by MeGoWeGo". The admin then picks the penalty: **none**, **−0.5 to the creator**, or **−0.5 to the restaurant**.

**Reason 1: Dispute between both sides**

| Choice | Result |
|---|---|
| Suggest cancel by agreement | Both sides are sent the case 13 proposal. If both agree, it ends grey with no penalty. Otherwise the collab continues, and the admin can still cancel it later. |
| Cancel now | The collab ends as above. |

**Reason 3: Platform error**

| Choice | Result |
|---|---|
| Fix the collab | The admin corrects the dates, or swaps in another of the restaurant's comp lists. The fix applies straight away (the creator doesn't review it, because it's a correction), both sides are told, and the collab continues. |
| Cancel now | The collab ends as above. |

**Reasons with no solution**

| Reason | Result |
|---|---|
| 2. Safety concern | The collab ends as above. |
| 4. Other (note required) | The collab ends as above. |

---

### Profile and menu changes that affect collabs

---

#### Case 17. A creator turns off Accepting offers while offers are waiting

**What's happening:** a creator turns off **Accepting offers** in their profile while they still have offers waiting.

> Decline your 2 waiting offers too?

| Choice | Result | Trust score |
|---|---|---|
| Decline those too | New offers stop, and each waiting offer is declined with the reason "I'm not taking collabs right now". | None |
| Keep them | New offers stop, but the waiting offers stay open and can still be accepted. | None |

---

#### Case 18. A restaurant changes or removes a dish that's in a booked collab

**Background:** when an offer is sent, the collab keeps its own copy of the dishes, so editing the menu never silently changes a deal that's already been agreed. But the restaurant might no longer be able to serve that dish.

When the restaurant edits or removes a dish that's part of a booked collab, or one where the video is still due, it sees:

> *Creator*'s visit on 3/12 includes **Spicy Ramen**.

| Choice | Result | Trust score |
|---|---|---|
| Swap comp items | The menu change is saved. The restaurant picks replacements for this collab, and the creator reviews them (Part 4). | See Part 4 |
| I'll still serve it for this visit | The menu change is saved, and this collab keeps the dish as agreed. If the creator later finds it wasn't served, they can report "the comp wasn't as offered" (case 4 reason 5, or case 8 reason 6), and admins rule. | None |
| I can't serve it: cancel the visit | The menu change is saved, and this becomes case 5 reason 2, marked "restaurant changed the comp". | Admins decide |

**Allergy changes:** if the restaurant edits a dish's **allergens or ingredients** and keeps serving it, the creator is told: "*Restaurant* updated the allergy details for Spicy Ramen." The booked collab shows the new details, for the creator's safety.

---

## Part 4: Swapping comp items

When a restaurant wants to change the dishes in a booked collab (case 5 reason 2, case 13 reason 4, or case 18), the **creator gets the final say**. They see the old and new comp side by side:

> *Restaurant* wants to change your comp for 3/12:
> ~~Spicy Ramen ($16)~~ → **Miso Ramen ($15)**
> Comp value: $42 → $41

| Creator's choice | Result | Trust score |
|---|---|---|
| Accept the change | The comp is updated, and the visit goes ahead. | None |
| Keep the original | The swap is refused. The restaurant must serve the original comp, or cancel. | None if it serves the original. **Admins decide** if the restaurant cancels. |
| Withdraw from the collab | It ends at Visit, **grey**. Status: "Withdrawn: comp changed". The restaurant changed the deal, so the creator isn't at fault. | **No penalty** for the creator |

- Until the creator answers, **the original comp stands**.
- If they haven't answered by the visit day, the restaurant serves the original or cancels, under case 5's rules.

---

## Part 5: Penalties at a glance

| Case | Who | How much |
|---|---|---|
| 4: Creator withdraws before the visit | Creator | Admins decide |
| 5: Restaurant cancels before the visit (including on the day) | Restaurant | Admins decide |
| 7: No-show without a reschedule, or a missed reschedule | Creator (restaurant if a dispute is overturned) | −0.5 |
| 8: Creator withdraws after the visit | Creator | −0.5 (admins decide for reason 6, or after a refused suggestion) |
| 9: Video never delivered | Creator | −0.5 |
| 11: Close ruled fair or unfair | Creator or restaurant | −0.5 |
| 11: Frequent closes | Restaurant | −0.25 per extra close |
| 16: Admin cancels one collab | Admins' choice | Admins decide |
| Part 4: Creator withdraws because the comp was changed | Creator | None |
| Part 4: Restaurant cancels after the creator kept the original comp | Restaurant | Admins decide |
| Any case: collab ends after a refused suggestion | Admins' choice, including the side that refused | Admins decide |

**No effect on trust scores:** cases 1, 2, 3, 6, 10, 12, 13, 14, 15, 17 and 18.

---

## Part 6: Words used in this document

| Term | Meaning |
|---|---|
| **Collab** | One deal between a restaurant and a creator: food in exchange for a video |
| **Comp** | The dishes the restaurant gives the creator for free |
| **Comp list** | A saved set of dishes a restaurant reuses across offers |
| **Visit window** | The range of days the creator can visit |
| **Revision** | A round of changes the restaurant asks for after seeing a video |
| **Showcase** | The restaurant's public page of featured videos |
| **Accepting offers** | A creator setting. When off, restaurants can't send them new offers. |
| **Monthly budget** | An optional limit a restaurant sets on what its comps cost it to make each month |
| **Trust score** | A 1.0–5.0 score combining star ratings and penalties |
| **Admin** | MeGoWeGo staff who review accounts and rule on disputes |
| **Ruling** | An admin's decision on whether a penalty applies, and to whom |

---

## Part 7: How it was built

**Live before this plan was written:**
- **Case 11 (partly):** close reasons, the "Closed because" box, admin fair/unfair rulings, the restaurant losing video access after closing, the frequent-close penalty, the admins' list of closes to rule on (now part of "Reviews to decide"), and the updated closed-collab messages and tracker (stops at Review, red).
- **Case 14 (partly):** deleting an account cancels its open collabs, wipes personal details, and keeps history for the other side as "Deleted creator" or "Deleted restaurant".
- **Case 9 (partly):** the restaurant can extend a deadline once, and can close an overdue collab, which takes 0.5 off the creator.
- **Case 7 (partly):** the restaurant can report a no-show, which takes 0.5 off the creator.
- **Building blocks used by the plan:** the creator can move their visit day within the window; creators have the Accepting offers switch; restaurants have a monthly budget; the tracker shows red for collabs that stopped early.

**Built in stages 1 to 4:**
1. Reasons, notes, safety messages and admin reviews for cases 1, 2, 4, 5, 8 and 11, the grey and red tracker colors, and removing the auto-approval penalty (case 12).
2. Suggested solutions: moving the visit, asking for or proposing new dates, asking for more time, filming again, swapping comp items with the creator review (Part 4), give one more chance, edit and resend, the offer replies in case 1 (including turning off Accepting offers), the inline budget field (cases 2 and 5), deliver what I can, and the hours, dish and allergy warnings (cases 6 and 18). A refused request sends any later ending to the admins.
3. Cancel by agreement (case 13, and its options in cases 4, 5, 8 and 10), giving a creator another day after a missed visit, the no-show note and disputes (case 7), and declining waiting offers (cases 1 and 17).
4. Reminders, sent once each by an hourly job: the offer runs out in 2 days (case 3), the video is due tomorrow or overdue (case 9), and the review is due in 2 days and in 1 day (case 12). The same job closes offers nobody answered (case 3: grey, no penalty). Admin account tools (case 15): warn, suspend (a suspended screen; open collabs end red as "Cancelled by MeGoWeGo" with no penalty to the other side), unsuspend, and turning off a creator's Accepting offers at their request (restaurants get a hint instead). Admin collab tools (case 16): cancel one collab and pick the penalty, suggest cancelling by agreement for a dispute, or fix the dates or comp items after a platform error. The "Finish or cancel these first?" step before deleting an account (case 14).

Every case in this document is built and live.

---

## Not finished yet, and suggested next steps

- **Tier 2 and 3 deals** will need their own ending rules when they're built.
- **The email service needs redeploying** so the newer endings and admin emails go out with their own subjects.
- See the [PRD review](11-prd-review.md) for the overall roadmap.
