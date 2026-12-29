# Part 4: Restaurants

[← Back to the guide](README.md)

**Version 1.0 (December 2026). Subject to change.** This describes the app as it is today; later versions will record changes.

A restaurant's tools, in the order it usually meets them: the **Menu**, **comp lists**, the **Offer builder**, the **Dashboard** for finding creators and running collabs, and the **Showcase**.

---

## The Menu

The **Menu** tab holds everything the restaurant sells, one entry per dish. It's the source for comp lists and for the public menu guests see.

### What each dish holds

| Field | Public? | Notes |
|---|---|---|
| Name | Yes | |
| Price | Yes | The menu price |
| Ingredients or description | Yes | Required |
| Allergens and allergy notes | Yes | Shown in red on every card |
| Dietary badges | Yes | GF (gluten free), GFO (gluten free option), V (vegetarian), VO (vegetarian option), VG (vegan) |
| Photo | Yes | Optional. Without one, the app draws a generic dish picture |
| Variants | Labels and prices only | Sizes or portions (for example Small and Large), each with its own price and cost. Up to 12 |
| **Show on menu** | — | On by default. Off hides the dish from the public menu; it can still go in comp lists |
| Cost to make | **No** | Used to show profit, margin and markup on the Menu tab |
| Tags | **No** | The restaurant's own labels, for filtering its Menu |
| Looks good on camera | **No** | The restaurant's note that a dish films well |
| Use by | **No** | An optional date if ingredients need using up. The Menu shows a colored warning as it gets close |

### On the Menu tab
- **Sort and filter** by name, price and more; by use-by date; by "Looks good on camera"; and by tags.
- Each dish shows its **profit** (or a red warning if it costs more to make than it sells for).
- Each dish shows **how many diners loved it**, including counts under 3, which aren't public yet. Dishes switched off are marked "Hidden from your public Menu".

### Editing a dish that's in a booked collab
A booked collab keeps its own copy of the dishes, so editing the Menu never silently changes a deal that's already agreed. If the restaurant renames or removes a dish (or a variant) that a booked collab uses, it's warned and offered a choice: swap comp items, keep serving the dish for that visit, or cancel the visit. Changing a dish's **allergens or ingredients** updates booked collabs automatically, and the creator is told. Details are in [How collabs end](collab-endings.md), case 18.

---

## Comp lists

A **comp list** is a saved set of dishes, with a quantity for each, that the restaurant offers creators. For example, "Date night for 2": two mains, one dessert and two drinks.

- Built from the Menu: **Add a dish**, pick a variant if it has them, set the quantity.
- Shows the total **menu value** (what the creator receives) and the **cost to make** (private).
- **Notes for the creator** (optional), for example "Drink can be any cocktail under $15".
- **View as: Creator** previews exactly what a creator will see, with no costs, budget, use-by dates or camera notes.
- Comp lists can be **archived** when they're no longer used.

---

## The Offer builder

The **Offer builder** tab lists the restaurant's comp lists, with **Build a comp list** to make a new one. Offers themselves are sent to a specific creator, from the Dashboard (below).

### Sending an offer

When the restaurant taps **Send offer** on a creator, it fills in:

| Part | What it is |
|---|---|
| **What you'll comp** | One of its comp lists, or **+ Make a new comp list** right there |
| **Visit window** | The days the creator may visit. Starts as today to 14 days from now |
| **Video due by** | The deadline for the video. Starts as 7 days after the window ends, and must be after it |
| **Collab terms** (optional) | The restaurant's own requirements: video length, review style, things to include or avoid |
| **Content terms** | MeGoWeGo's standard terms for using the video (shown, not edited) |

Once sent, the offer is fixed: later changes to the Menu or the comp list don't change it.

### The monthly budget

A restaurant can set an optional **monthly budget** in dollars: a limit on what its comps cost it to make each month (using its private costs).

| Situation | Counts toward the budget? |
|---|---|
| An offer waiting for an answer | Yes, every month until it's answered |
| An offer accepted | Yes, in the month it was accepted |
| Declined, withdrawn or expired offers | No |
| A no-show | No (no food was served) |
| A collab that ended after the visit | Yes (the food was served) |

- The budget is a **soft limit**: if an offer would go over it, the restaurant is warned and can send anyway. Admins see offers that went over.
- Months start in Hawaii time, like every date in the app.
- With no budget set, there are no warnings; the app suggests setting one.

---

## The Dashboard: finding creators

### Your collabs
At the top, the restaurant's collabs in three groups:
- **Waiting on you:** something the restaurant needs to do, such as confirm a visit or review a video.
- **In progress:** collabs waiting on the creator.
- **Most recent collabs:** finished ones.

It also shows the monthly budget used so far.

### Creators for you
Every approved creator the restaurant could work with, **most compatible first**.

- **Match percentage:** of the food types and platforms the restaurant picked in its profile, the share the creator also has. For example, if the restaurant picked 3 food types and 2 platforms, a creator matching 2 food types and 1 platform is a 60% match.
- Each card also shows the creator's city, platforms, followers, trust score, whether their free days overlap the restaurant's hours, and whether they're accepting offers.
- **Left out of the list:**
  - Creators below the restaurant's **minimum audience** (total followers). The list says how many are hidden.
  - Creators already in an open collab with this restaurant (one open collab per creator at a time).
  - Anyone either side said they wouldn't work with again (see [Part 7](07-trust-and-ratings.md)).
- Each card has **View profile and samples** and **Send offer**. Offers can't go to creators who haven't set their availability or have Accepting offers turned off.

### Past creators
Creators the restaurant said it would work with again get their own row, with its average rating of them and how many collabs they've done together. The restaurant can take someone off this row, which puts them back in the suggestions.

The restaurant and creator become a **pair** when the creator accepts their first offer. Admins can also pair them by hand.

---

## The Showcase

The **Showcase** (under More) is the restaurant's public page of featured collab videos.

1. When a collab's video is approved, the restaurant is asked whether to add it to its Showcase. "Not now" is remembered, so it isn't asked again.
2. Videos in the Showcase get **tags**: the dishes featured (automatic) plus the restaurant's own, such as "Popular" or "Meal under $20".
3. The creator is told their video is in a Showcase, and chooses whether guests see "Made with *them*" and their handles. Until they choose, no credit shows.
4. The restaurant can remove a video and add it back at any time.

**Keeping videos:** collab videos are normally deleted 30 days after they're delivered. Videos in a Showcase are kept for as long as they're there. Taking one off gives it 30 more days.

**View my public page** (under More) opens the restaurant's page exactly as guests see it: Showcase and public menu.

---

## Not finished yet, and suggested next steps

- **The budget is in dollars, not collabs.** The PRD asks restaurants to set how many collabs they want each month. The app sets a dollar limit on comp cost instead. Nikki should confirm which one, or both.
- **A library of every approved video.** The PRD asks for one. Today approved videos are reached through each collab, and files are deleted after 30 days unless they're in the Showcase. A library would need a decision on how long videos are kept.
- **Matching** uses food types, platforms, audience and city text. It doesn't use vibe or distance yet.
- **"Express interest".** The PRD lets either side express interest before an offer. Not built.
- **Tier 2 and 3 deals** (see the [PRD review](11-prd-review.md)).
