# Part 3: Getting around the app

[← Back to the guide](README.md)

**Version 1.0 (December 2026). Subject to change.** This describes the app as it is today; later versions will record changes.

MeGoWeGo runs in two places, with the same features in both:

- **The website**, at megowego.expo.app, on computers and phones.
- **The iPhone and Android app.**

---

## Where people land

| Who | First screen |
|---|---|
| Guests | **Explore**: the public restaurant search |
| Signed-in creators, restaurants, diners and admins | **Explore** too, as their first tab |
| Someone still filling in their profile | Onboarding |
| A creator or restaurant waiting for approval | The "you're in review" screen |
| A suspended account | The "Your account is suspended" screen |

Explore is the same page for everyone: search restaurants by name or city, filter by food and vibe (with a match percentage), and open a restaurant to see its videos and menu. See [Part 8](08-diners-and-public-pages.md).

---

## The tabs each account type gets

| Account | Tabs |
|---|---|
| **Restaurant** | Explore · Dashboard · Menu · Offer builder · More |
| **Creator** | Explore · Dashboard · More |
| **Diner** | Explore · Food log · More |
| **Admin** | Explore · Admin · More |

- **Dashboard** is where creators and restaurants manage their collabs: what's waiting on them, what's in progress, and recent collabs. For admins it's the **Admin** panel.
- **Menu** and **Offer builder** are restaurant tools (see [Part 4](04-restaurants.md)).
- **Food log** is a diner's private list (see [Part 8](08-diners-and-public-pages.md)).

### More

More shows who's signed in (photo, name, email and account type), then the pages that aren't tabs, then **Sign out**:

| Page | Who has it |
|---|---|
| **Showcase** | Restaurants: manage the videos on their public page |
| **View my public page** | Restaurants: their page and menu, exactly as guests see them |
| **Profile** | Everyone: their details, photo, phone, and Delete account |

Pages opened from More stay inside the More tab, so the tab bar stays visible. A **‹ More** button goes back.

---

## Phones and computers

The website changes its layout with the screen's width:

| Screen | Tab bar |
|---|---|
| **Phone-sized** (under 760 pixels wide) | Along the **bottom**, with an icon and a short label for each tab. Pages under More are reached through More. |
| **Tablet or computer** | Across the **top**, next to the MeGoWeGo name. There's room for every page, so Showcase and Profile sit in the bar directly and there's no More button. |
| **iPhone and Android app** | Along the bottom, using the phone's own tab bar. Never more than 5 tabs, which is Android's limit. |

All three are drawn from one list of pages, so a page added later appears in every layout.

---

## Color palettes

Every screen has a palette picker in the top right corner. It changes the app's colors and title font. There are 17 palettes, from **Basic** (the plain look, with the standard font) to themed ones such as Memphis Diner, Outrun and Comic Book. The choice is saved on that phone or browser only, so it doesn't follow the person to another device. Most palettes have a light and a dark version that follows the device's own light or dark setting; a few, such as Outrun, are always dark.

---

## Not finished yet, and suggested next steps

- **Explore placeholders.** The featured photo, Photos, From the blog and Events spaces are "coming soon".
- **Palettes are saved per device.** They could be saved to the account so they follow people between devices.
- **Store apps.** The app runs on the web today. iPhone and Android store builds still need developer accounts and a store release.
- **Hands-on testing.** The new tab layout (Explore, Dashboard, More) should be tried on real phones by each account type.
