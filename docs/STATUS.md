# Status and next steps

Last updated: 2026-12-12 (M4a reviewed, before its playtest). Updated at the end of every milestone.

## Resume here
**M4a (six eras, the era change, Blueprints, 6-era simulator) is built, checked and fixed** on branch `m4-eras` (plan and decisions:
`docs/milestones/M4a.md`). Left, in this order:
1. The architect's final review is done (2026-12-12): **nothing blocks the merge.** Findings and document updates: `docs/milestones/M4a-review.md`.
   Finding 1 (an era change could wipe a future saved field that starts empty) is fixed. Finding 3 waits for M10 (user decision). Findings 2 and 4 (small) are open.
2. **The user's playtest** at http://localhost:5173 (`npm run dev`); what to look at is in the review, "Before the merge". **Settings → Test eras** starts any era, each with its
   own save (user decision, 2026-12-12). It is in the development version and in the test build (`npm run build:test`, `dist-test/`), never in the release build.
   The full, realistic run comes when most of the game is done (M9 simulation, and the playtest from a new game before launch).
3. Merge into `main`, then put the **test build** (`dist-test/`) on Cloudflare with the user, so other people can test too (see "Next milestones"). Never publish it as the real game.
4. Plan M4b (help for stuck players, Turbo meter); the user approves the plan before any code.

## Dependencies (checked 2026-12-10, start of M4)
0 known vulnerabilities. Phaser 4.3.0 came out today: wait about two weeks, then look at it (and at the flicker). TypeScript 7: wait. `@types/node`: tiny, no need.

## Where we are
- **Done:** M0 project setup. **M1, the Garage economy** (tapping, vehicle lines, mechanics, levels ×1/×10/Max,
  Shop, goal bar, versioned saving with backups), merged into `main` on 2026-12-10. All checks passed
  (qa-tester, ui-designer, exploit-hunter); architect's final review: `docs/milestones/M1-review.md`.
- **M2, offline earnings and the deposit** (time away, the "Welcome back" screen, deposit chip and cap upgrades, clock
  rules, analytics interface, another-tab banner), merged into `main` on 2026-12-10. Final review:
  `docs/milestones/M2-review.md`.
- **M3, simulator v1 and the tuned Garage:** merged into `main` on 2026-12-10. The user played
  a little and found it not too slow, and chose to merge before a full 20-minute playtest; the stretch after the Motorbike is untested by a person.
  Final review: `docs/milestones/M3-review.md`.
- **Play it:** `npm run dev`, then open http://localhost:5173. `npm run sim` runs the simulator.

## Known issues (accepted for now)
- **Clock-rollback trick (must fix before real-player raids):** setting the device clock back more than 24 h,
  opening the game, then setting it to the real time pays a full deposit, repeatably. Without a trusted clock this
  can't be told apart from an honest player whose clock was wrong, so the user decided (2026-12-10) to leave it open
  while the game is single player: it gains no more than editing coins. **Fix it with server time when the backend
  for real-player raids is built** (the clock is behind `src/game/clock.ts`, so only that file changes).
  Test: `it.fails` in `src/core/offline.exploit.test.ts`.

## Put off (with the milestone that handles it)
How deep each milestone is checked: `CLAUDE.md`, "How deep to check" (user decision, 2026-12-10).
**This list must be empty before launch** (user, 2026-12-11: balance everything once and carefully towards the end, design included, and don't forget it).
- **M9:** fine tuning of all eras. The list is in `docs/milestones/M4-numbers.md` §12: waiting once before leaving the Garage still pays (Optimizer 7%, Active 3%;
  a Blueprint limit of 8 or 7 instead of 10 would fix it, to settle **before launch**), empty visits of Active and Idle players in the Workshop and
  of Impulsive players in Orbit and Galaxy, and repeated Galaxy runs that get shorter than planned.
- **Repeated Galaxy runs (research 2026-12-10):** most known games have no fixed goal; the player chooses when to reset and the formula gives
  less and less for staying ([Pecorella, 2017](https://gamedeveloper.com/design/the-math-of-idle-games-part-iii)). One developer found a fixed
  goal repetitive and gave every run other requirements
  ([devlog](https://meapps.itch.io/terminal-colony-deep-core/devlog/1111944/prestige-requirements-redesign)). **User decision:** keep the goal
  rising by 15% of the first one, and later give each Galaxy its own twist that is shown before the jump. Design the twists after M6.
- **M4b (a design question, not tuning):** neither the hint nor the rush order frees a player who never saves from the 9-minute stall.
- **M10:** full design pass over every screen, with the final art: all items in "Small UI follow-ups" below and in the UI reviews, and the simpler bicycle.
- **M10, saving:** use native storage and wait for the write after an era change (later also after purchases). Today a crash of the whole browser can lose the
  last minute, including an era change; nothing is doubled. **Must be fixed before real purchases exist.** Also tell the player when the
  device can't store the save.
- **M10, from the M4a final review:** "Next stop" in "Your journey" lies under the button that confirms the era change, so a slow second tap can change era. Watch for it in the playtest.
- **M10, from the M4a screen check:** the flying "+25%" starts on top of the coins; the message "Next: the Workshop!" covers a Level up button; the message for a
  locked deposit level covers its button; "New letters!" comes after letters are already visible in prices; waiting times like "51d 11h" early in an era
  are discouraging; empty space on the moving screen; the ✓ marks on the deposit ladder are faint; "van" is also said for rockets and Galaxy jumps;
  two fingers on two vehicles count as one tap.
- **Before launch:** one full cheating check, and a full playtest from a new game by the user and by other people.

## Small UI follow-ups (from the M1 and M3 reviews)
- **Flicker (fixed in M3):** whole layers vanished for single frames on NVIDIA with OpenGL; `antialiasGL: false` in `src/main.ts` stops it.
  Check it on a real phone (Android test) and again when Phaser is updated.
- **M4:** income on screen doesn't move when a line without a mechanic gets better (after unlocking Scooter), so the goal's waiting time
  is too long as well. Needs a value from core.
- **M4:** with all upgrades bought nothing pulls the player on until the goal button exists, and the deposit's green "+" invites buying the
  next era's cap.
- **M4 or M9:** level buttons can't be compared between lines; "+$X/s" on automated lines would help players who buy the cheapest thing.
- **M10:** buying in the Shop after a return could feel bigger, if the playtest shows it matters.
- **"Please update the game" screen (M10):** add an "Update" button once there is a store build.
- Coin pops of automated lines float into the empty row above the cards, and the "SPEED ×2!" banner covers the milestone label (M7, with the Turbo meter row).

## Large numbers (user decisions, 2026-12-10)
- **M4:** after trillions, use letters: K, M, B, T, aa, ab, ac, … (replaces Qa, Qi, … Dc in `src/game/format.ts`).
- **M4:** the game is mostly endless, and normal numbers stop at about 1e308 (then "infinity"). Measure in the 90-day simulation how
  high money gets, also for the fastest players and repeated Galaxy runs. If it can get close, the `architect` brings the
  options (a big-number format, or a design that slows the growth) to the user before the later eras are tuned.
- **M10:** a setting "Scientific numbers" (1.4e15), off by default, used on every screen.

## Art and sound (user decisions, 2026-12-10)
- **Images:** we draw them ourselves as vector graphics (the `artist` agent, files in `art/`). No image generator or paid MCP for now;
  Recraft's MCP is the first one to look at if our own drawings aren't good enough (account, cost and licence terms need the user's approval).
- **Style:** a mix of samples A (chunky cartoon) and C (toy-like), because C is funnier and more appealing. **Suite D is approved** (`art/STYLE.md`,
  `art/previews/`), with the sleeping cat. The color palette is left to us, to suit every player (so the motorbike is plum, because
  yellow means coins). To do: a simpler bicycle at phone size. The full set (18 vehicles, 6
  backgrounds, raiders, app icon, store picture) comes in M10.
- **Sound (proposal, not decided yet):** free packs with clear commercial licences; the user picks from a short list.

## Language and cheating (user decisions, 2026-12-10)
- **English only.** No translations and no language system; layouts are made for English text.
- **Honest players first.** The tap limit stays at 10 per second and nothing is added against auto-clickers while the game is single player.
- **Before real-player raids** (backend milestone), the plan must cover: the server decides raids, rewards and purchases and uses its own
  clock; it runs the same `src/core/` rules; it checks whether progress is possible in the time played; and what happens to progress made
  offline before that, because local saves can be edited. Until then, keep all rules in `src/core/` (no screen or browser code).

## Raids and introducing features (2026-12-10)
- **User decision: features arrive step by step,** one at a time, so players learn by doing and always have something new. Raids are not in
  the Garage; they unlock in the Workshop (era 2). The M4 and M5 plans include the full unlock order.
- **User decision: loot is based on the raider's own income,** never on how rich the target is. Not on coins held (that would reward hoarding).
- **Why it needs retuning in M5:** GDD §8.2 pays about 16 minutes of income for a Safe raid, close to a whole 20-minute Garage, and 10 energy
  would give over 2 hours. Proposal to test in the simulator: different minutes per era, a highest payout per raid as a share of the era
  goal, and temporary boosts don't count toward loot. The numbers go to the user with the M5 plan.

## Tapping (user decision, 2026-12-10)
- The whole card above its buttons taps that vehicle, so it's easy on small phones. One tap never moves all vehicles: choosing what to
  speed up is part of the game, and mechanics would be worth less.
- First playtest impression (short, not the full 20 minutes): not too slow.

## Era change (2026-12-10, for the M4 plan)
- **User decision: leftover money moves with the player up to a limit,** the same whether it is in coins or still in the deposit. All of it counts
  for Blueprints. Nobody should be frustrated, and nobody should get everything at once. This replaces the deposit rule in GDD §5.
- **User decision: at most 10 Blueprints per era change in eras 1-5, no limit in Galaxy.** All M4a decisions: `docs/milestones/M4a.md` §12.
- **User decision: two parts.** M4a: the 6 eras, the era change, goal button, simulator for 6 eras. M4b: help for stuck players and the Turbo
  meter. Each has its own checks and save version.

## Help for stuck players and the Turbo meter (2026-12-10, both for M4b)
- **User decision: visible help, the same rules for everyone,** never hidden changes to prices or income. First a hint on the goal strip after
  about 3 minutes without a meaningful purchase ("Save up: 2 minutes to go!"), then a "rush order": a well-paid repair the player accepts with
  a tap. It always pays less than waiting on purpose costs, with a pause between orders. Numbers are first guesses to test.
- The simulator gets a "never saves" player type (about 52 minutes for the M3 Garage, stalls of about 9 minutes) to check this help.
- **User idea: the Turbo meter (GDD §10) comes earlier, in M4 instead of M7, if it isn't too much.** Our answer: yes, in M4b. Its boosts change the pace, so it should exist before the later eras are tuned.
- **User decision: every era has something of its own,** so the Turbo meter doesn't share the Workshop with raids.
  Order (approved by the user): Garage = basics and the deposit; Workshop = raids; Factory = Turbo meter;
  Launch Pad = being raided, shields and revenge; Orbit = a capsule sent away for 2, 4 or 8 hours that returns with a fixed
  reward shown before; Galaxy = endless era changes. Login rewards start early
  and belong to no era.
- **Proposals for that plan (not decided):** first cards are
  double income, a coin bag and a discount; energy and shield cards join in M5 and M6; the GDD's coin bag (5 minutes of income, 3 times
  an hour) is probably too big for short eras; the discount is short, has a highest value and doesn't work on the era goal.

## Legal research (2026-12-10)
`docs/legal/legal-research.md`: summary, design options, publishing from Romania, rollout by country, checklist. Research, not legal advice. Its
other recommendations are **not decided yet**; each is brought to the user before the milestone it affects.
- **User decision: energy is never sold,** also not in bundles, the starter pack or the ad-free pass (GDD §7). It comes from time, play and ads.

## Next milestones
| # | Milestone |
|---|---|
| M4a | All 6 eras, era change (Blueprints), goal button, simulator for 6 eras |
| M4b | Help for stuck players, Turbo meter, short check that Turbo doesn't break the pace |
| M5 | Energy, raids, the safe-cracking minigame, revenge |
| M6 | Defending: incoming raids, shields, damage and repair, raid log |
| M7 | Daily login, missions (the Turbo meter too, if it moves out of M4) |
| Android ad test (**moved to just before M8**, user decision 2026-12-10) | The game as an Android app in an emulator, with a rewarded test ad, the consent form and several ad networks. One ad plugin only: AdMob first, LevelPlay as the backup if several networks don't work through AdMob. Pin its exact version; no copy in the repository unless we end up with LevelPlay (one maintainer). Java and the Android tools may be installed on the machine, outside the project folder, so other projects can use them (user decision; only these tools). Ask the user to accept the Android SDK licence before installing |
| M8 | Ads and purchases (test mode first) |
| M9 | **The careful balancing of the whole game** (90-day simulation, all systems in), starting from the "Put off" list |
| M10 | **The careful design pass,** final art, sound, polish, Android build, starting from the "Put off" list |
After M4a (user decision, 2026-12-10; the test build since 2026-12-12): put the test build (`dist-test/`) on a free web host so the user can play on the phone without the PC. Recommended:
Cloudflare Pages with a login in front (the user has an account and uploads `dist-test/` by drag and drop; not before M4a is done). The login
(Cloudflare Access) is free under 50 users, but its setup asks for payment details; the user decides whether to use it. Saves stay per device.

Full list and "done when" criteria: `docs/GDD.md` §15.

## What you can run
Run these in a terminal in the project folder.

| Command | What it does |
|---|---|
| `npm run dev` | Starts the game. Open http://localhost:5173 in the browser, or `http://<this computer's IP>:5173` on your phone (same Wi-Fi). Stop it with Ctrl+C. |
| `npm test` | Runs all automated tests |
| `npm run sim` | Runs the balance simulator: 1,000 players of each type against the pacing targets (options in `README.md`) |
| `npm run typecheck` | Checks the TypeScript code for type errors |
| `npm run build` | Builds the game for release into `dist/` |
| `git log --oneline` | Shows the saved steps (commits) |

Testing tips: in the game, **Settings → Reset save** starts over (from M1). In the browser's developer tools
(F12 → Application → Local Storage) the save is under `g2g.save`.

## Things for you (none block the work now)
- Answer the open questions in `docs/GDD.md` §16 when you like.
- Before M8: a Google Play developer account (one-time fee) and an AdMob account.
- Around M8: find at least 12 testers (friends, family) for Google Play's 14-day closed test.
- Before M10: art (cartoon 2D assets or an artist).
- **When the game is close to done: run the full `marketing-launch` agent again.** The early run in
  `docs/marketing/` (2026-12-10) only covers features the game needs for marketing and automation ideas;
  its prices, tools and platform rules must be re-checked, and the launch plan, budgets and store page are still to do.
  After that run, turn the approved automation agents in `docs/marketing/proposed-agents.md` (A1–A7) into
  `.claude/agents/` files. They are proposals only until then.

## The team (`.claude/agents/`)
architect, implementer, qa-tester, ui-designer, artist, balance-designer, exploit-hunter, monetization, marketing-launch.
All of them run on Opus 5.5 at medium effort. How they work together: `CLAUDE.md`.
