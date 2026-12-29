# Part 2: Who can see what

[← Back to the guide](README.md)

**Version 1.0 (December 2026). Subject to change.** This describes the app as it is today; later versions will record changes.

Privacy rules are enforced by the database itself, not just hidden in the app, so they can't be got around by a clever request. This part lists what each kind of person can see.

---

## At a glance

| Information | Guests | Diners | Creators | Restaurants | Admins |
|---|---|---|---|---|---|
| A restaurant's name, city, cuisine, vibe and picture | ✓ | ✓ | ✓ | ✓ | ✓ |
| A restaurant's Showcase videos | ✓ | ✓ | ✓ | ✓ | ✓ |
| A restaurant's public menu (dishes, prices, allergy details, badges) | ✓ | ✓ | ✓ | ✓ | ✓ |
| How many diners loved a dish (from 3 loves up) | ✓ | ✓ | ✓ | ✓ | ✓ |
| A restaurant's full profile (address, hours, what creators it wants) | | | ✓ | ✓ | ✓ |
| A creator's profile, samples and platforms | | | ✓ | ✓ | ✓ |
| Trust scores | | | ✓ | ✓ | ✓ |
| Someone's email and phone | | | Only partners on an accepted collab | Only partners on an accepted collab | ✓ |
| A collab's details and videos | | | Their own | Their own | ✓ |
| A diner's profile, food log and loves | | Only their own | | | ✓ |
| A restaurant's costs, margins, budget, use-by dates, camera notes and tags | | | | Only their own | ✓ (budget and offer costs) |

---

## Restaurant information

### Public (anyone)
- Name, city, cuisine, vibe tags and picture.
- The **Showcase**: collab videos the restaurant chose to feature, with tags. Each video can show "Made with *creator*" and their handles, but only if the creator agreed (see [Part 5](05-creators.md)).
- The **public menu**: every dish the restaurant left switched on with **Show on menu**, with its name, photo, price, description, ingredients, allergens, allergy notes and dietary badges (GF, GFO, V, VO, VG).
- Each dish's love count, once it reaches 3.

### Creators and other restaurants (signed in and approved)
Also see the full restaurant profile: street address, hours, specialties, the platforms and style it's looking for, and its minimum audience.

### Never shared outside the restaurant
These stay private to the restaurant itself (and are never copied onto an offer the creator can read):
- **Cost to make** each dish, and the margin and markup worked out from it.
- The **monthly budget**, and what each offer cost.
- **Use-by dates**.
- The **"Looks good on camera"** note.
- The restaurant's own **dish tags** (labels for filtering its menu).
- Dish **variants' costs** (each variant's price can be public; its cost never is).

When the restaurant previews a comp list "as the creator", it sees exactly what the creator will see, and none of the private fields appear.

---

## Creator information

- **Approved creators and restaurants** can see a creator's profile: name, photo, city, the food they love, platforms and handles, follower counts, samples, availability and bio.
- **Guests and diners** never see creator profiles. On the Showcase they only see a creator's name, photo and handles, and only if the creator chose to be credited.
- A creator's **phone and email** are shared only with a restaurant once that restaurant's offer has been accepted.

---

## Diner information

Diners are private by design:
- No public diner page exists.
- Creators and restaurants can't see diner profiles or find out who loved a dish.
- The public only ever sees **totals**: "18 people loved this", never who.
- Only **admins** can see a diner's profile and the dishes they marked, to spot and remove fake loves.

---

## Collab information

- A collab, its terms, its dates and its videos are visible only to **its creator, its restaurant and admins**.
- Videos are stored privately. Only those three can watch them, until the restaurant adds a video to its Showcase, which makes that video public.
- If a restaurant **closes** a collab after declining the revised video, it can no longer watch or download the videos. The creator keeps them.
- **Safety reports** (when someone picks a safety reason for ending a collab) are seen only by admins. The other side only sees the reason label.
- When an **admin cancels** a collab, neither side sees why.

---

## Trust scores and ratings

- Trust scores are visible to approved creators, restaurants and admins.
- A star rating stays hidden until both sides have rated, or until 14 days after the collab ended, so nobody can rate in retaliation. See [Part 7](07-trust-and-ratings.md).

---

## Not finished yet, and suggested next steps

- **Ratings visibility.** Ratings and trust scores are visible to approved creators, restaurants and admins, not the public. The PRD left this to Nikki, so it needs her sign-off.
- **Content terms** are still a draft until a lawyer reviews them, including the Showcase and public-page use.
- **A privacy policy** explaining all of this to users is needed before a public launch.
