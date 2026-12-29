# Part 8: Diners and the public pages

[← Back to the guide](README.md)

**Version 1.0 (December 2026). Subject to change.** This describes the app as it is today; later versions will record changes.

MeGoWeGo has a public side that anyone can use without an account: **Explore** and each restaurant's **public page**. Diners use the same pages, with one extra: they can mark the dishes they've had.

---

## Guests

A **guest** is anyone who isn't signed in. Guests can:

- Search and filter restaurants on **Explore**.
- Open any approved restaurant's public page: its Showcase videos and its public menu.
- See how many diners loved a dish, once at least 3 have.

Guests can't mark dishes, see creator profiles, or see anything about collabs. They see **Log in** at the top of Explore, a **"Join as a diner"** link above each menu, and an **"Are you a creator?"** card on restaurant pages.

---

## Explore

Explore is the home page for guests and the first tab for everyone signed in.

### Search

The search bar ("Search restaurants by name or city, state") matches restaurant names and cities. Closer name matches come first.

### Food and vibe filters

Two rows of tags sit under the search bar:

- **Food:** cuisines, such as Japanese, BBQ or Coffee & bakery.
- **Vibe:** the feel of the place, such as Date night, Patio or Quick bite.

The tags offered are the standard lists plus any a restaurant added itself. Tapping tags filters the results:

- Only restaurants matching **at least one** picked tag are listed.
- Each shows a **match percentage**: how many of the picked tags it has. For example, picking 2 foods and 2 vibes, a restaurant with 1 food and 2 vibes is a 75% match.
- Results are sorted best match first, then by how well the name matches the search, then alphabetically.
- **Clear all** removes the search and every filter.

Each result card shows the restaurant's picture, name, city, cuisines and match. Tapping it opens the restaurant's page.

### Coming soon

Below the results, Explore has spaces for a **featured photo**, **Photos**, **From the blog** and **Events**. They say "coming soon" for now.

---

## A restaurant's public page

Opened from Explore (or **View my public page** for the restaurant itself), it shows:

### The header

The restaurant's picture and name, how many videos and tags its Showcase has, its cuisines, vibe tags and city.

### The Showcase

- **Tag bubbles** across the top, most used first, with **All** to show everything. Tapping one shows only the videos with that tag. Dish tags use the dish's menu photo.
- A **grid of videos**. Tapping one opens it full size, with:
  - Its name and tags.
  - **"Made in collaboration with *creator*"**, with their photo and links to follow them on each platform, but only if the creator chose to be credited.
  - **In this video:** each dish featured, with its photo, description and allergy details, and a reminder to ask staff about allergies, since recipes may have changed since filming.

A restaurant with no videos yet shows "*Name* hasn't added any videos to its Showcase yet."

### The Menu

Every dish the restaurant has on **Show on menu** (see [Part 4](04-restaurants.md)):

- Name, photo, description, and **price** (a range when the dish has sizes or variants, which are listed).
- **"👍 *N* people loved this"**, once at least 3 diners have loved it. Below 3, no count shows, so a dish never looks unloved.
- Nothing private: no costs, margins, use-by dates, on-camera notes or private labels.

If the restaurant has no dishes showing, the Menu section doesn't appear.

---

## Diners

A **diner** is someone who signed up with **"I love food"**. They're approved straight away (see [Part 1](01-accounts-and-profiles.md)).

### Their tabs

**Explore · Food log · More.** More holds their Profile (name and photo) and Sign out. See [Part 3](03-getting-around.md).

### Marking dishes

On a restaurant's menu, each dish has two buttons for diners:

| Button | Means | Counts in public? |
|---|---|---|
| **Tried it** | "I've had this" | No |
| **👍 Love it** | "I loved this". Loving a dish also marks it tried | Yes, toward the love count |

- Tapping **✓ Tried it** again unmarks the dish entirely, love included.
- Tapping **👍 Loved it** again takes back just the love; the dish stays tried.
- There is **no thumbs down**. MeGoWeGo isn't a review site: dishes can only collect loves.

**Above the menu,** diners see: "Mark what you've had. Only you see your marks; dishes show how many diners loved them once 3 have."

### The food log

The **Food log** tab is the diner's private list of everything they marked:

- A summary: "*N* dishes tried · *N* loved. Only you see this."
- **Show:** All, or Loved only.
- Grouped by restaurant, most recent first, with a link to each restaurant's page.
- Each dish shows its photo, 👍 if loved, and the date it was loved or tried.
- If a dish has left the menu it's marked "No longer on the menu", and if the restaurant has left MeGoWeGo it's listed as "A restaurant no longer on MeGoWeGo". The entries stay in the log either way.
- **Remove** takes a dish off the log (and takes back its love).

### Privacy

- Nobody but the diner and admins can see their profile, marks or food log.
- Restaurants and creators only ever see the **total** love count on a dish, never who loved it.
- See [Part 2](02-who-can-see-what.md).

### Keeping loves honest

- Counts only show from **3 loves**, so one or two people can't put a number on a dish.
- Accounts **less than a week old** can make at most **50 marks a day**, so a burst of new accounts can't quickly move counts.
- Admins can see a diner's marks and **remove** them if they look fake (see [Part 9](09-admins.md)).
- Loves from suspended or deleted diners stop counting.

---

## Not finished yet, and suggested next steps

- **Explore's coming-soon spaces:** featured photo, Photos, From the blog and Events.
- **Searching by distance** ("near me") needs location data, which isn't stored yet.
- **Diners only mark dishes today.** Ideas for later, not planned: saving favorite restaurants, or hearing about a restaurant's new Showcase videos.
- The PRD parks "other customer types" for later; diners were added early, so their place in the roadmap should be agreed with Nikki.
