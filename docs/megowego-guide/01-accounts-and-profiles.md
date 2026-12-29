# Part 1: Accounts and profiles

[← Back to the guide](README.md)

**Version 1.0 (December 2026). Subject to change.** This describes the app as it is today; later versions will record changes.

Every account on MeGoWeGo is one of four types. The type is picked once, when the account is created, and can't be changed afterwards.

| Account type | Who it's for | Needs admin approval? |
|---|---|---|
| **Restaurant** | A restaurant (one login per restaurant) | Yes |
| **Creator** | Someone who makes food videos | Yes |
| **Diner** | Anyone who loves food and wants a private log of what they ate | No |
| **Admin** | MeGoWeGo staff | Set up by MeGoWeGo, not through sign-up |

People who aren't signed in are **guests**. They can still explore restaurants (see [Part 8](08-diners-and-public-pages.md)).

---

## Signing up

1. On the sign-up page, the person picks what describes them: **"I'm a creator"**, **"I run a restaurant"** or **"I love food"** (diner).
2. They enter an email and a password.
3. If email confirmation is on, they confirm their email, then sign in.
4. They're taken to **onboarding**, where they fill in their profile (below).

If someone picked the wrong type, they can change it during onboarding, up until their profile is saved. After that the type is fixed.

---

## Approval (creators and restaurants)

Creators and restaurants are reviewed by hand before they go live, to keep quality high.

1. **Draft:** the person fills in their profile. They can save as often as they like.
2. **Submitted:** they press submit. The app checks the required fields first (below) and says exactly what's missing. Admins get an email: "New account waiting for approval".
3. **Waiting for review:** the person sees a "Thanks, you're in review" screen. They can keep editing their profile while they wait.
4. **Decision:** an admin either:
   - **Approves** it. The person gets "You're approved" by email and can start using the app.
   - **Sends it back for changes**, with a note. The person sees the note at the top of their profile and can fix it and submit again.

Every decision is recorded with the admin's name and date, so the history stays even if someone is sent back and then approved.

### What's required before submitting

| Creators must add | Restaurants must add |
|---|---|
| The food they love (at least one type) | Restaurant name |
| Their city | Cuisine |
| At least one platform and handle (for example TikTok @name) | Street address and city |
| At least **3 samples** of past work (links to their videos) | Hours of operation |

### Diners

Diners skip review entirely. They enter the name they'd like to be called and go straight in. They can add a photo later from their profile.

---

## What each profile holds

### Creator profile

| Field | Notes |
|---|---|
| Name and photo | The photo is optional. Without one, the app draws a generic picture in colors picked for that person |
| Food you love | Cuisine types, plus optional notes |
| City | Used to show where they're based |
| Where you post | Each platform, handle and (optionally) follower count. "Other" sites need a name, such as Substack |
| Past work | Links to videos, each with an optional caption. At least 3 are needed to submit |
| Availability | The days they're free each week, all day or a time range, plus optional notes. Optional to submit, but restaurants can't send offers until it's set |
| Accepting offers | A switch. When off, restaurants can't send new offers (see [Part 5](05-creators.md)) |
| About you | An optional bio |
| Phone | Optional. Shared only with partners on an accepted collab |

### Restaurant profile

| Field | Notes |
|---|---|
| Name and picture | The picture is optional; without one the app draws a generic restaurant picture |
| Cuisine and specialties | What they serve and what people come back for |
| Street address and city | Shown on the public page as the city only |
| Hours of operation | Required. Creators can't book a visit on a day the restaurant is closed |
| Vibe | Tags such as Date night or Patio, plus notes |
| Creators you're looking for | Platforms wanted, content style, and an optional minimum audience (total followers) |
| Monthly budget | Optional. See [Part 4](04-restaurants.md) |
| Phone | Optional. Shared only with partners on an accepted collab |

### Diner profile

Just a name and an optional photo. Diner profiles are private: no one but the diner (and admins) ever sees them.

---

## Suspended accounts

An admin can suspend a creator, restaurant or diner account (see [Part 9](09-admins.md)).

- The person can still sign in, but only sees a **"Your account is suspended"** screen with the date, the reason and any message from the admin. From there they can check again, sign out or delete their account.
- Their profile disappears from everywhere else in the app.
- For creators and restaurants, every open collab is cancelled. The other side sees "Cancelled by MeGoWeGo" and their trust score isn't affected.
- For diners, their loves stop counting on dishes.
- The person gets an email: "Your account is suspended".

An admin can unsuspend the account at any time, and the person is emailed: "Your account is active again".

---

## Deleting an account

Creators, restaurants and diners can delete their own account from their profile. They type **DELETE** to confirm. Admin accounts can't be deleted this way.

**If they have open collabs**, the app first lists them and asks **"Finish or cancel these first?"**:

| Choice | Result |
|---|---|
| Finish or cancel these first | Nothing is deleted. They're taken to their dashboard. |
| Delete anyway | They go on to the DELETE confirmation. |

**What deleting does:**

| Account | What happens |
|---|---|
| Creator or restaurant | Every open collab is cancelled and the other side is told. Their email, phone, name, photo and profile details are wiped (for restaurants, also the address and menu). Finished collabs, ratings and delivered videos stay for the other side, shown as from a "Deleted creator" or "Deleted restaurant". A restaurant's Showcase is taken down; a creator's name comes off any Showcase videos. |
| Diner | Their name, email, photo and food log are removed, and their loves come off every dish's count. |

In every case the sign-in itself is deleted, so the same email can sign up again later as a brand-new account.

---

## Not finished yet, and suggested next steps

- **Free-text food and vibe tags.** Creators and restaurants pick cuisines and vibes from fixed lists. The PRD asks for free text as well, so people can add their own.
- **Restaurant photos.** A restaurant has one profile picture. The PRD asks for photos of the venue.
- **One login per restaurant.** Staff can't have their own logins yet. Worth adding if restaurants ask.
- **Admin accounts** are set up by hand in the database. Fine while there are only a few.
- **Before an app store launch:** a privacy policy, a way to report or block someone, and a lawyer's review of the content terms.
