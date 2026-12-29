# Part 6: A collab from start to finish

[← Back to the guide](README.md)

**Version 1.0 (December 2026). Subject to change.** This describes the app as it is today; later versions will record changes.

This part follows one collab where everything goes to plan: the restaurant sends an offer, the creator visits, films, and delivers a video, and the restaurant approves it. For everything that can go differently (declines, cancellations, missed visits, late videos, disputes), see [How collabs end](collab-endings.md).

---

## The five steps at a glance

Every collab screen shows a progress bar: **Offer → Visit → Video → Review → Done**, with whose turn it is ("Step 2 of 5, Visit: *Name*'s turn").

| Step | Status shown | Whose turn | What they do | Deadline |
|---|---|---|---|---|
| 1. Offer | Offered | Creator | Accept and book a visit day, or decline | Before the visit window ends |
| 2. Visit | Booked | Creator, then restaurant | Creator visits; restaurant confirms it | Restaurant confirms within 3 days of the visit day |
| 3. Video | Visited · video due | Creator | Upload the finished video | The video deadline on the offer |
| 4. Review | Video delivered | Restaurant | Approve, or ask for one revision | 7 days after delivery |
| 5. Done | Approved | Both | Download, post, rate, add to Showcase | Ratings close 14 days after approval |

Each side's **Dashboard** lists the collab under **Waiting on you** when it's their turn, and under **In progress** when it's the other side's.

---

## Before it starts: the restaurant's setup

The restaurant needs:

- An approved profile, including its **opening hours** (the creator's calendar greys out the days it's closed).
- Dishes on its **Menu**, and a **comp list** to offer (it can make one while sending the offer). See [Part 4](04-restaurants.md).
- A creator, from **Creators for you** or **Past creators** on the Dashboard. The creator must have availability set and **Accepting offers** on, and can only have one open collab with this restaurant at a time.

---

## Step 1: The offer

### The restaurant sends it

The restaurant taps **Send offer** on the creator's card and fills in:

| Part | Starts as | Notes |
|---|---|---|
| **What you'll comp** | — | One of its comp lists, or a new one made right there |
| **Visit window** | Today to 14 days from today | The days the creator may come in |
| **Video due by** | 7 days after the window ends | Must be after the window |
| **Collab terms** | Empty | Optional: video length, things to include or avoid, and so on |

Once sent, the offer is fixed: later Menu changes don't alter it. The app checks the offer against the restaurant's monthly budget, if one is set (see [Part 4](04-restaurants.md)). Once sent, the restaurant sees a confirmation page with **Back to Dashboard**, and the creator gets an email ("New collab offer").

While the offer waits, the restaurant can **withdraw** it.

### The creator accepts it

The creator opens the offer and sees:

- Each dish, with its photo, description, allergy details and badges.
- The visit window and the video deadline.
- The collab terms (if any) and the content terms.

To accept, the creator:

1. **Picks a visit day** on the calendar inside the window. Days the restaurant is closed are greyed out, and the video deadline is marked in red.
2. Taps **"I accept the content terms below"** (or "...the collab terms and content terms below" when there are collab terms).
3. Taps **Accept and book**.

**What changes the moment it's accepted:**

- The status becomes **Booked**.
- Each side can now see the other's **contact details** (email and phone) on the collab, so they can talk directly about the visit.
- The restaurant and creator become a **pair** (if they weren't already).
- The restaurant gets an email ("Your offer was accepted").
- The terms the creator accepted, and their version, are recorded on the collab.

If nobody answers, the creator is reminded 2 days before the window ends, and the offer expires on its own after that.

---

## Step 2: The visit

### Before the visit

- The creator can tap **Reschedule visit** to move to another day in the window, with **Save new date** or **Keep my current date**. The restaurant gets an email ("A visit was rescheduled").
- Either side can raise a request on the collab, such as a dish swap or a date change, which the other side accepts or declines. These are covered in [How collabs end](collab-endings.md).
- If the restaurant changes an item that's part of a booked comp (for example marks it unavailable), it's warned and asked how to handle the booked collabs first.

### The visit itself

The creator comes in on the chosen day, eats the comp, and films. The app doesn't take part in the visit.

### The restaurant confirms it

From the visit day on, the collab shows a check for the restaurant: did *creator* visit?

- **Yes, they visited:** the status becomes **Visited · video due**, and the creator gets an email ("Visit confirmed: your video is due").
- The other answers ("No: give them another day" and "No-show") lead off the happy path; see [How collabs end](collab-endings.md), cases 6 and 7.

**Deadline:** the restaurant should confirm within 3 days of the visit day. After that, a **missed deadline** ("Restaurant didn't confirm the visit within 3 days") is recorded against the restaurant's trust score (−0.5) and it's emailed. It can still confirm afterwards: the collab stays open.

---

## Step 3: The video

The creator opens the collab and uses **Deliver your video**:

1. **Choose video:** the final, full-quality file, up to 2 GB.
2. Read the reminder that a free meal for content counts as a sponsorship under US (FTC) rules, and tap **"Got it, I'll disclose it"**.
3. Tap **Upload and deliver**.

The status becomes **Video delivered** and the restaurant gets an email ("Your video is ready to review").

- **Until the restaurant reviews it,** the creator can swap in a different file with **Replace your video** → **Upload and replace**.
- **Reminders:** the creator is emailed the day before the video is due, and again if it becomes overdue.
- **Deadline:** a first video delivered after the deadline counts as a missed deadline ("Creator delivered the video late", −0.5).

---

## Step 4: The review

The restaurant watches the video on the collab and has 7 days to decide:

| Choice | What happens |
|---|---|
| **Approve** | The collab is done (step 5). The creator gets an email ("Your video was approved"). |
| **Request revision** | Allowed **once**, with a note saying what should change. The status becomes **Revision requested** and the creator gets an email. |

**After a revision request,** the creator uploads a revised video, with an optional **Note for the restaurant** explaining anything they couldn't change. The restaurant then approves it. (Declining a revised video leads off the happy path; see [How collabs end](collab-endings.md).)

**Reminders:** the restaurant is emailed when 2 days and 1 day are left to review.

**If the restaurant doesn't decide in 7 days,** the video is approved automatically. Nobody is penalized: the creator gets "Your video was approved" and the restaurant gets "Video approved automatically".

---

## Step 5: Done

Once the status is **Approved**:

### The restaurant

- **Download full quality** to get the original file for its own channels.
- **Add to Showcase:** the collab asks "Add this collab to your Showcase?". The restaurant tags the video (the dishes from the collab are already on), then taps **Add to Showcase**, or **Not now**. See [Part 4](04-restaurants.md).
- **Keep the file:** videos are deleted from MeGoWeGo **30 days after delivery**, unless they're in the Showcase (taking one off the Showcase gives it 30 more days). Download it before then.

### The creator

- **Posted it yourself? (optional):** if the creator posts the video on their own account, they can save the link (**Save link**). The content terms allow this, with a clear "gifted" or #ad label.
- If the restaurant adds the video to its Showcase, the creator is emailed and chooses whether to be credited (see [Part 5](05-creators.md)).

### Both sides

- **Rate each other:** 1 to 5 stars and an optional comment, or **Skip rating**. Neither sees the other's rating until both have rated, or until 14 days after the collab ended. See [Part 7](07-trust-and-ratings.md).
- **Work together again?** Each side answers **Yes** or **No**. The other side isn't told the answer. Yes keeps the creator in the restaurant's suggestions (and in **Past creators**); No means they won't be suggested to each other again. See [Part 7](07-trust-and-ratings.md).

---

## Who gets which email, in order

| When | Creator gets | Restaurant gets |
|---|---|---|
| Offer sent | New collab offer | — |
| 2 days before an unanswered offer runs out | An offer runs out in 2 days | — |
| Offer accepted | — | Your offer was accepted |
| Visit moved | — | A visit was rescheduled |
| Visit confirmed | Visit confirmed: your video is due | — |
| 3 days after the visit day, still not confirmed | — | Missed deadline: confirm the visit |
| Day before the video is due | Your video is due tomorrow | — |
| Day after the video was due, if it isn't in | Your video is overdue | — |
| Video delivered | — | Your video is ready to review |
| Revision requested | Revision requested | — |
| 2 days left to review | — | A video is waiting for your review |
| 1 day left to review | — | Last day to review a video |
| Video approved | Your video was approved | (Video approved automatically, if nobody reviewed it) |
| Video added to the Showcase | Your video is in a Showcase | — |

The full list of emails, with exact subjects, is in [Part 10](10-emails-and-automatic-steps.md).

---

## Not finished yet, and suggested next steps

- **Tier unlocks.** In the PRD, when both sides say yes to working again, the pair moves up to Tier 2. Today the answer is recorded but the pair stays at Tier 1.
- **An "upcoming visit" reminder** before the visit day.
- **The 3-day visit confirmation check uses UTC dates,** so the day turns over at about 2pm Hawaii time instead of midnight. A one-line fix.
- **The email service needs updating.** Some of the newer emails still arrive with the generic subject "Update on your collab" until it's redeployed.
