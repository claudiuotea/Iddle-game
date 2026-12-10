# Art style

**Status: APPROVED by the user on 2026-12-10 (suite D, "A and C combined", with the sleeping cat). The palette is left to the artist, to suit every player.**
Examples: `art/samples/d-mix/`. Previews: `art/previews/suite-d.png`, `compare-acd.png`, `palette.png`.

In one sentence: chunky, glossy workshop machines with a clear dark outline, a bit beaten up, dry humor.

**Grown-up cartoon, not a children's look (legal reason: the game must not count as "made for children").**
Characters are clearly adults (stubble, wrinkles, gold tooth, tired eyes) with cheeky, dry humor. Never babies, children,
school or nursery themes, plush, toy blocks, smiling faces on vehicles, or pastel baby colors as the main look.
Every vehicle keeps real mechanical parts and visible wear (rust, plasters, dents); backgrounds show real tools.

## 1. Canvas and outline

| Drawing | Canvas | Outer outline | Inner outline | Smallest detail |
|---|---|---|---|---|
| Vehicle | 216×128, ground line y = 116, facing right | 3 | 2.4 (hubs, lamps, thin tubes 2.5) | 2 |
| Character bust | 256×256, cut at the bottom edge | 5 | 3.5 | 2.5 |
| Background | 720×1280 | 5, in the era's own dark color | 5 | 4 |

- Vehicle and character outline: `#2A1E2E` (the UI outline). Round caps and joins. Crossing tubes of one frame share one outline.
- Keep a vehicle inside x 4–212 and y 3–117. Only the ground shadow goes lower.
- A dark line takes space: if two parts are closer than 5 units, join them or drop one.

## 2. Shapes

- Exaggerated proportions: tyres about twice as fat as real ones, big seat, big lamp, small number of parts. Frames and panels are curved.
- No sharp corners, except on purpose (cat ears, torn cloth).
- 8–12 readable parts per vehicle. The lower half gets one engine shape, one exhaust, one frame tube.
- **Silhouette:** leave see-through gaps of at least 5 units: between spokes, between engine and front wheel, under the
  seat. Add one thing that breaks the outline (spanner in the basket, suitcase).
- **One joke per vehicle**, plus the **crossed plasters**: skin-colored strips with two dots at the ends and a light pad.
  Never a plain rectangle, because that looks like a label.
- Wear: one small rust mark (dash and dot, `#B5652F` on steel, `#7A3B1E` on paint) plus plasters or a dent. Keep it to 2–3 spots,
  so it stays readable on a phone.

## 3. Shading: only these recipes

| Recipe | How |
|---|---|
| **Volume** (every filled part) | One linear gradient, `x1=.2 y1=0 x2=.45 y2=1`, stops light 0, main .45, shade 1 |
| **Tube** (frames, forks, pipes) | Same path 3 times, no gradient: outline (width + 5 or 6), shade (width), tube color (70% of width, moved −0.7, −1), then gloss |
| **Gloss** (every large part) | White line at 75% near the top left edge, then a gap and **one dot** |
| **Tyre** | Ring with Rubber volume, light steel ring inside, plain spokes `#8E94B8`, white line and dot at the top left at 50% |
| **Ground shadow** | Radial `#2A1E2E` 38% to 0%, own group `shadow`, ry 7, at y 117 |
| **Glow** (backgrounds only) | Radial in the era's light color, 50% to 0% |

No blur, no filters, no other gradients. Light always comes from the top left.

## 4. Materials (same everywhere)

| Material | Light | Main | Shade |
|---|---|---|---|
| Rubber | `#A79FC6` | `#655D86` | `#3E3659` |
| Steel | `#FFFFFF` | `#CBD0E6` | `#7A80A8` |
| Leather | `#DC9C69` | `#A0613D` | `#673A2E` |
| Lamp | `#FFFFFF` | `#FFEFB0` | `#EDB255` |
| Skin (one of several to come) | `#FFD9B0` | `#F0A97C` | `#B8655A` |

Plaster: strips `#FFDDB0`, pad `#FFF6E5`, dots `#B8714E`. Tail light: `#DB4E22`.

## 5. Ten paints

Shades lean toward blue or purple instead of black, so they don't look dirty.

| Paint | Light | Main | Shade | Tube color |
|---|---|---|---|---|
| Tomato | `#FF9F6B` | `#DB4E22` | `#A52F31` | `#E46234` |
| Mint | `#9AEFCB` | `#45C2A4` | `#1F7D84` | `#5ACDAE` |
| Plum | `#E0A2E8` | `#994BA3` | `#5E3280` | `#AB61B4` |
| Ice | `#E6F7FC` | `#A9D8EA` | `#6796BE` | `#B8E0EE` |
| Moss | `#CBD86C` | `#93A63C` | `#566F31` | `#A1B248` |
| Cherry | `#E0627A` | `#A82848` | `#651B43` | `#B63654` |
| Mustard | `#F8CD6A` | `#D79A2B` | `#A3621F` | `#DFA73B` |
| Petrol | `#62BFC6` | `#23788A` | `#174A68` | `#338A99` |
| Denim | `#7C9BDA` | `#3D5A9E` | `#283A70` | `#4D6AAD` |
| Ivory | `#FFFBEF` | `#F4E6C8` | `#C6A98F` | `#F7EBD2` |

Rules, checked by calculation:
- Every main color is clearly different from every meaning color in `docs/ui/style-guide.md` §2.2 (CIEDE2000 difference
  of about 12 or more; the closest are Tomato/danger, Mustard/coin and Ice/energy).
- A vehicle has **one** main paint. A second paint covers at most about a fifth of it (Ivory trim, Mustard basket).
- The 3 vehicles of an era differ in lightness as well as hue, and stay apart in the three color-blindness simulations
  (difference 20 or more; the exception is Shuttle/Starship with 12, where the shape has to help).

## 6. Vehicles and eras

| Era | Background mood | Light | Box behind vehicle / its floor | Line 1 | Line 2 | Line 3 |
|---|---|---|---|---|---|---|
| Garage | Night indigo `#34366B` | Lamp light `#FFC46B` | `#D6DBF2` / `#B9C0E2` | Bicycle: Tomato | Scooter: Mint | Motorbike: Plum |
| Workshop | Deep sea green `#24545C` | Morning sun `#FFE3A6` | `#CFE6E6` / `#AFD0D1` | Hatchback: Ice | Pickup truck: Moss | Sports car: Cherry |
| Factory | Ember brown `#5C3040` | Furnace glow `#FF9A5C` | `#F1DACE` / `#DDBDAE` | Bus: Mint | Truck: Petrol | Excavator: Mustard |
| Launch Pad | Dawn blue `#365488` | Sunrise peach `#FFB59A` | `#CFE2F7` / `#AFC9E6` | Prop plane: Tomato | Jet: Denim | Test rocket: Ivory |
| Orbit | Midnight blue `#1A2350` | Planet glow `#7FD8D2` | `#DBDDF0` / `#BCC0DE` | Satellite: Mustard | Space capsule: Ice | Station module: Petrol |
| Galaxy | Nebula violet `#4B2A78` | Star dust pink `#F3A6D8` | `#E6D8F2` / `#CDB9E2` | Shuttle: Ivory | Starship: Mint | Warp cruiser: Plum |

**Behind the vehicle:** one pale box per era, same for its 3 cards, floor strip 30 high, no gradient. Cream made the light
parts (Ivory, plasters, lamps, steel) fade into the card; strong per-vehicle boxes compete with the vehicle and look
like buttons. Locked: dark box as now, vehicle as a black shape **without** the `shadow` group.

## 7. Backgrounds

- Calm and dark: the mood color, one step darker, one step lighter. White text and cream cards need contrast of 7 or more
  on the mood color, the green income text 4.5 or more.
- Outline in the era's own dark (Garage `#1D1B40`), never the vehicle outline. Objects are muted versions of the paints.
- Objects are flat with a gloss line; gradients only for wall, floor, glow and at most one object color.
- Keep y 40–340 quiet in the middle (money and goal). Put jokes at the sides and on the floor; cards cover the rest.

## 8. Characters

- Big head (about two thirds of the height), big nose, uneven eyes, one strong shape on the head. Made from garage things
  (colander helmet, tyre collar).
- Each feeling is one group with mouth, eyes and brows: `face-grin`, `face-shocked`. Show one, hide the others.
- Brows are drawn over hats and masks. Must be readable at 64×64.

## 9. Groups that move

- `wheel-back-spin`, `wheel-front-spin`: parent group is moved to the hub, so they turn around 0,0. The light on the tyre is
  outside and stands still.
- `pedal-near`, `pedal-far` (around the pedal axle), `body` (bounce), `shadow` (stays on the ground).
- Later: `propeller`, `flame`, `arm`, built the same way.

## 10. Check before a drawing is done

1. Large: no gaps, no floating parts, no stray dark corners.
2. 216 wide and 119 wide (real phone size) on its era box.
3. Black shape without shadow: recognisable without the name?
4. Next to the other two vehicles of its era.
