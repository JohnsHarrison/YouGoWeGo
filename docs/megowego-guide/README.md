# The MeGoWeGo guide

**Version 1.0 (December 2026). Subject to change.** This guide describes MeGoWeGo as it works today, at megowego.expo.app and in the iPhone and Android app. It's written for someone learning the system for the first time: a new team member, a partner, or anyone who needs to understand what each person can do and see. Later versions will record changes.

---

## What MeGoWeGo is

MeGoWeGo connects three groups of people around local food:

- **Restaurants** want short videos that show off their food.
- **Food creators** (people who post food videos on TikTok, Instagram, YouTube and similar) want great meals and content to post.
- **Diners** want to find good places to eat and remember what they loved.

The core of the app is the **collab**: one deal between a restaurant and a creator. The restaurant gives the creator a meal for free (the **comp**), the creator visits, films and delivers a video, and the restaurant can use that video on its own channels and on its public page.

Around that, MeGoWeGo is also a place to **explore restaurants**: anyone, signed in or not, can search restaurants, watch the videos creators made there, and browse their menus. Diners can mark the dishes they tried and loved, and dishes show how many diners loved them.

**This is not a review app.** Nobody can leave a bad review of a dish or a restaurant in public. Dishes only collect "loves", and the stars people give each other after a collab are about how reliable they were to work with, not about the food.

---

## How this guide is organized

Read the parts in order the first time. Each file stands on its own after that.

| Part | File | What it covers |
|---|---|---|
| 1 | [Accounts and profiles](01-accounts-and-profiles.md) | The four account types, signing up, approval, what each profile holds, suspended and deleted accounts |
| 2 | [Who can see what](02-who-can-see-what.md) | Privacy: what is public, what each account type can see about the others, what stays private |
| 3 | [Getting around the app](03-getting-around.md) | Explore, the tabs each account type gets, phones versus computers, color palettes |
| 4 | [Restaurants](04-restaurants.md) | The menu, comp lists, the offer builder, the monthly budget, finding creators, the Showcase |
| 5 | [Creators](05-creators.md) | The creator profile, availability, Accepting offers, the dashboard, video credits |
| 6 | [A collab from start to finish](06-collab-walkthrough.md) | Every step of a collab that goes to plan, who does what, and every deadline |
| 7 | [Trust scores and ratings](07-trust-and-ratings.md) | Star ratings, the trust score, penalties, "Would you work with them again?" |
| 8 | [Diners and the public pages](08-diners-and-public-pages.md) | Guests, Explore, restaurant pages, public menus, loves and the food log |
| 9 | [Admins](09-admins.md) | Approving accounts, deciding reviews, account and collab tools, spotting fake loves |
| 10 | [Emails, reminders and automatic steps](10-emails-and-automatic-steps.md) | Every email the app sends, and everything that happens on a timer |
| 11 | [The PRD compared with the app](11-prd-review.md) | What matches the product requirements, what's different, where we are on the roadmap, and what's next |
| — | [How collabs end](collab-endings.md) | Every way a collab can end early or go off track, and what happens to trust scores (its own detailed document) |

---

## Words used in this guide

| Term | Meaning |
|---|---|
| **Collab** | One deal between a restaurant and a creator: food in exchange for a video |
| **Comp** | The dishes the restaurant gives the creator for free (short for "complimentary") |
| **Comp list** | A saved set of dishes, with quantities, that a restaurant reuses across offers |
| **Offer** | A collab the restaurant has sent but the creator hasn't accepted yet |
| **Visit window** | The range of days the creator may visit |
| **Revision** | A round of changes the restaurant asks for after seeing a video |
| **Showcase** | A restaurant's public page of featured collab videos |
| **Menu** | Everything a restaurant sells. Part of it is public; costs and notes stay private |
| **Accepting offers** | A creator switch. When off, restaurants can't send them new offers |
| **Monthly budget** | An optional limit a restaurant sets on what its comps cost it to make each month |
| **Trust score** | A 1.0 to 5.0 score combining star ratings and penalties |
| **Love** | A diner's thumbs up on a dish. Counts show in public from 3 loves up |
| **Food log** | A diner's private list of the dishes they tried and loved |
| **Pair** | A restaurant and creator who have worked together (or were matched by an admin) |
| **Tier** | The level of a partnership. Today every collab is Tier 1: food for a video |
| **Admin** | MeGoWeGo staff who approve accounts and step in when something goes wrong |

---

## What isn't built yet

A few things you may hear about are planned but don't exist yet:

- **Tiers 2 and 3** (bigger deals: features, sponsored posts, signature dishes, events and so on). Every collab today is Tier 1, and pairs don't move up a tier yet.
- **Distance-based matching.** Creators and restaurants are matched by food, platforms and city text, not by distance.
- **Photos, blog posts and events** on the Explore page. Their spaces say "Coming soon".
- **The content terms are a draft.** The app shows them with a "draft" banner until a lawyer reviews them.

Each part ends with a **"Not finished yet, and suggested next steps"** section for its own area.

---

## Suggested next steps

The full list, in order, is in [Part 11](11-prd-review.md#whats-next). In short:

1. Quick fixes: redeploy the email service, and make the 3-day visit check use Hawaii time.
2. Product decisions for Nikki: budget unit, ratings visibility, launch city and time zone, name, business model.
3. Run the first real Tier 1 collab.
4. Finish matching: suggestions for creators, express interest, a visit reminder.
5. Tier unlocks, then Tier 2 and 3 deals.
