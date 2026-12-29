# Part 11: The PRD compared with the app

[← Back to the guide](README.md)

**Version 1.0 (December 2026). Subject to change.** This compares the app as it is today with the product requirements document, *Creator × Restaurant Collabs, PRD v2* (November 2, 2026). It covers what matches, what's different, where we are on the roadmap, and what's next.

**Key:** ✅ done · 🟡 partly done, or done differently · ❌ not built

---

## The short version

- **The Tier 1 collab is complete,** and goes well beyond the PRD: every way a collab can end early has rules, reminders and admin tools ([How collabs end](collab-endings.md)).
- **Profiles, comp menus, content terms, emails and admin approval** are done.
- **Matching is one-sided.** Restaurants get ranked creator suggestions; creators don't get restaurant suggestions, and nobody can "express interest" yet.
- **The Collab Ladder hasn't started.** Every pair is Tier 1. "Would you work with them again?" is asked and recorded, but doesn't unlock anything, and there are no Tier 2 or 3 deals.
- **The app added things the PRD didn't ask for:** a public Explore page, public restaurant pages with a Showcase and menu, diner accounts with loves and a food log, trust scores with penalties, and a full restaurant menu with private costs.

---

## Section by section

### 5.1 Creator profile

| Requirement | Status | Notes |
|---|---|---|
| Cuisines and food types (multi-select plus free text) | 🟡 | Multi-select only. No free text |
| Platforms with handles; follower count optional | ✅ | "Other" platforms are allowed too |
| At least 3 samples of past work, required to join | ✅ | |
| City or area, and general availability | ✅ | Availability is by weekday, all day or a time range |
| Can edit the profile anytime | ✅ | |
| *Nikki decides: minimum follower count?* | ✅ Decided | Portfolio only. Restaurants can set their own minimum audience instead |

### 5.2 Restaurant profile

| Requirement | Status | Notes |
|---|---|---|
| Cuisine and specialties, address, photos | 🟡 | One profile picture, no photo gallery. Menu dishes have photos |
| Venue vibe (tags plus free text) | 🟡 | Tags only. No free text |
| What it's seeking: platforms, content style, minimum audience | ✅ | |
| Can edit the profile anytime | ✅ | |

### 5.3 Comp menus

| Requirement | Status | Notes |
|---|---|---|
| One or more comp menus: items, retail value, total | ✅ | Called **comp lists**, built from the restaurant's full **Menu**, which also holds private costs and margins |
| Each Tier 1 offer is tied to a comp menu; the creator can't swap items | ✅ | The restaurant can propose a swap, which the creator accepts or declines |
| Restaurant sets how many collabs it wants per month | 🟡 Different | The app uses a **dollar budget** on what the comps cost to make, not a number of collabs. It's a soft limit: going over gives a warning |
| Creator sees the menu before accepting | ✅ | With photos, descriptions and allergy details |

### 5.4 Matching

| Requirement | Status | Notes |
|---|---|---|
| Each side sees suggested matches ranked by fit | 🟡 | **Restaurants only.** Ranked by food types and platforms. Location is city text only; vibe isn't used |
| Restaurant can view a creator's profile and samples first | ✅ | |
| Either side can express interest; only the restaurant sends offers | 🟡 | Only restaurants send offers ✅. "Express interest" ❌ |
| Simple scoring is fine | ✅ | A match percentage: the share of the restaurant's food types and platforms the creator also has |

### 5.5 Tier 1 collab

| Requirement | Status | Notes |
|---|---|---|
| Offer: comp menu, visit window, deadline, content terms | ✅ | Plus optional collab terms |
| Creator accepts or declines; agrees to terms; visit date set | ✅ | The creator picks the day; closed days are blocked |
| Creator uploads the final video in the app | ✅ | Up to 2 GB, uploads keep going in the background |
| Approve, or one revision with a note | ✅ | Auto-approved after 7 days |
| Download the full-quality file | ✅ | |
| Clear status for both sides | ✅ | Status labels plus a five-step progress bar |
| *Open question: what if a creator no-shows or a video never arrives?* | ✅ Answered | Fully covered in [How collabs end](collab-endings.md) |

### 5.6 Feedback and tier unlocks

| Requirement | Status | Notes |
|---|---|---|
| Both sides rate and answer "Would you work with them again?" | ✅ | Ratings stay hidden until both rate, or 14 days |
| If both say yes, the pair unlocks the next tier | ❌ | Answers are recorded; the pair stays at Tier 1 |
| Ratings feed into profiles | 🟡 | Into the **trust score** on each profile ✅. Suggestions aren't ranked by it yet |
| A "no" doesn't punish the other publicly | ✅ | The other side is never told. The two just stop being suggested to each other |
| *Nikki decides: ratings public or private?* | 🟡 Chosen, needs sign-off | Visible to approved creators, restaurants and admins; never to guests or diners |

### 5.7 Content rights

| Requirement | Status | Notes |
|---|---|---|
| Both sides accept plain-language terms before the visit | ✅ | |
| Accepted terms saved with the collab | ✅ | With the version number |
| Terms say whether the creator can post too | ✅ | They can, with a "gifted" or #ad label |
| *Nikki decides: ownership or license? Lawyer review* | 🟡 | A broad license; the creator keeps ownership. **Still a draft:** the lawyer review hasn't happened |

### 5.8 Tier 2 and Tier 3 deals

| Requirement | Status |
|---|---|
| Either side proposes a deal: type, description, what each gives, value, dates | ❌ |
| The other side accepts, declines or counters | ❌ |
| Accepted deals saved as a record | ❌ |
| Content in a deal uses the in-app delivery and approval | ❌ (the Tier 1 delivery flow could be reused) |

### 5.9 Notifications and dashboard

| Requirement | Status | Notes |
|---|---|---|
| Emails: new offer, acceptance, video delivered, revision, approval | ✅ | About 50 kinds in all ([Part 10](10-emails-and-automatic-steps.md)) |
| Email: upcoming visit | ❌ | Video and review reminders exist, but no visit reminder |
| Email: new tier unlocked | ❌ | Waits on tier unlocks |
| Home view: active, waiting on them, past | ✅ | The Dashboard: Waiting on you, In progress, Most recent |
| Restaurant library of all approved videos | 🟡 | The **Showcase** holds the videos it chooses. Others are reachable per collab but deleted after 30 days |

### 6. Things to get right

| Item | Status | Notes |
|---|---|---|
| 6.1 Quality bar | ✅ | Portfolio required, admin approval, samples before offers, one revision, ratings |
| 6.2 Money stays outside the app | ✅ | No payments anywhere. Tier 1 is food only |
| 6.3 FTC disclosure reminder on upload | ✅ | The creator taps "Got it, I'll disclose it" before uploading |
| 6.4 Privacy | ✅ | Contact details only after acceptance; videos private to the two sides and admins; the database enforces who can read what |

### 7. Scope

| PRD said | The app |
|---|---|
| Native iOS/Android apps are optional | One Expo app that runs on the web today, and can be built for iPhone and Android |
| In-app chat: not in v1 | Not built. Contact details are shared instead ✅ |
| Other customer types: later | **Diners were added early:** private accounts that mark dishes, with public love counts |
| Payments, ticket sales, analytics: later | Not built ✅ |

### 8. How we'll know it works

None of these are measured in the app yet. The data exists for some: ratings, menu prices and costs (for "worth more than the food"), and repeat collabs. A simple admin report would answer most of them.

### 9. Open questions for Nikki

| Question | Where it stands |
|---|---|
| Name | **MeGoWeGo** is in use (the PRD's name was a placeholder). Needs confirming as final |
| Business model | **Open.** Nothing in the app charges anyone |
| Rights | Broad license, creator may post. Draft, needs a lawyer |
| Creator bar | Portfolio only |
| Ratings | Members only, not public. Needs sign-off |
| Launch area | **Different:** the PRD suggests Austin, but every date in the app runs on **Hawaii time**. If launching in Austin, the time zone should change. Invite-only isn't built; admin approval does the same job |
| Disputes | Answered in full by [How collabs end](collab-endings.md) |

---

## Added beyond the PRD

| Addition | Why it matters |
|---|---|
| **Collab endings** | Every early ending has reasons, suggested fixes, agreements and admin rulings |
| **Trust scores and penalties** | Missed deadlines and unfair endings cost points, so reliability shows |
| **Full Menu with private costs** | Restaurants see margin and cost per comp, which powers the dollar budget |
| **Showcase and public restaurant pages** | Approved videos work for the restaurant inside the app too |
| **Explore** | Anyone can search restaurants by name, city, food and vibe |
| **Diner accounts, loves and the food log** | An early start on "people bringing more people", without reviews |
| **Admin tools** | Warn, suspend, pause offers, cancel or fix collabs, remove fake loves |
| **Palettes** | 17 color themes |

---

## Where we are on the roadmap

These are the phases from the build roadmap, as the project README records them. (The roadmap itself isn't in the repo; the README's table was last updated early on, so this is the up-to-date view.)

| Phase | Status | What's left |
|---|---|---|
| 0 · Setup | ✅ Done | |
| 1 · First real Tier 1 collab | ✅ Done | A real restaurant and creator completing one: the PRD's "first slice" goal |
| 2 · Matching and dashboards | 🟡 Mostly done | Creator-side suggestions, express interest, a video library, a visit reminder, distance matching |
| 3 · Feedback and tier unlocks | 🟡 Half done | Ratings, trust scores and "work again" are built. Unlocking Tier 2 when both say yes isn't |
| 4 · Tier 2/3 deals | ❌ Not started | Everything in PRD 5.8 |
| 5 · Pilot hardening | 🟡 Mostly done | Collab endings, reminders and admin tools are built. Still to do: redeploy the email service, the UTC date fix, lawyer review, privacy policy, report/block, store builds |

---

## What's next

A suggested order. Each step is small enough to show Nikki on its own.

1. **Quick fixes.** Redeploy the email service and fix the UTC date check.
2. **Decisions for Nikki.** The budget unit (dollars or number of collabs), ratings visibility, launch city and time zone, the app's name, the business model, and where diners fit.
3. **Run the pilot.** One real restaurant and one real creator complete a Tier 1 collab: the PRD's first goal.
4. **Finish Phase 2.** Restaurant suggestions for creators, express interest, a visit reminder, and a decision on a video library.
5. **Tier unlocks (Phase 3).** When both say yes, the pair moves to Tier 2, with a "new tier unlocked" email.
6. **Tier 2 and 3 deals (Phase 4).** Proposals with a type from the tier's list, description, what each side gives, value and dates; accept, decline or counter; a saved record; and the existing video delivery when content is part of the deal. Money stays outside the app.
7. **Measure it.** A simple admin report for the PRD's success measures.
8. **Before a public launch.** Lawyer review of the terms, a privacy policy, report/block, and store releases.
