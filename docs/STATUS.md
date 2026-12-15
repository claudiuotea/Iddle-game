# Status and next steps

Last updated: 2026-12-15 (M6b built, before its brief check). Updated at the end of every milestone.

## Resume here
**M5c (the Orbit capsule) is done and merged into `main`** (2026-12-12). Next:
**M5 is complete:** QA and final review passed (`docs/milestones/M5-review.md`), pushed to GitHub and the website.
1. **M6, starting with a plan** for the user's approval. It includes the one-raid change (below), moved there from M5 by the user (2026-12-12).

**M6b (defending) is built** on `m6-raids-defense` (2026-12-15, steps 1-11 of `docs/milestones/M6b.md`; "As built" there lists the deviations and
the open decisions). Next: the brief M6b check, then the full M6 check. **Theft rule changed by the user (2026-12-15), after the first report**
(Idle lost about 30% of its offline income): up to 3 raids per absence and per 24 h (shields included), no separate theft limit, and all thefts of
one absence take at most 20-30% of the deposit's coins (drawn once per absence). Only the deposit is stolen, never coins held or energy. Then
(user, 2026-12-15): the damage starts at the return, and "Welcome back" shows the whole absence in one theft card. Simulator
results in M6b "As built", "Rule change after the build"; 15% is no longer a hard target (user).
**The full M6 check is done and its fixes are built** (2026-12-15, M6b.md "As built: fixes after the full M6 check"): a visit is a collect or about
60 s of play (shorter glimpses continue the absence), thefts share one cap until the next collect, an open revenge raid survives its log entry
leaving the log, simulator checks for being raided, and the screen findings (raid count card, Too late for revenge, Need energy, Bag full amounts,
shields as loot, You again?!). Next: the architect's final review, then the merge.

**M6 started 2026-12-14 on branch `m6-raids-defense`, in two parts (user decision):** M6a = the player's own raid (one at a time, 2×/3× stake, rest);
M6b = defending (incoming raids, shields, damage and repair, raid log, revenge). Each part gets a brief check and stays on the branch; then one full
check of all of M6 (qa-tester, exploit-hunter, architect), then the merge. First step: the quick simulation, `docs/milestones/M6-sim.md`.
Packages (checked 2026-12-15, user: wait): Phaser 4.3.0, Vite 8.4.3, tsx 4.23.16, @types/node 26.6.12; 0 vulnerabilities. After the M6 merge: Phaser (about 12-24, alone, check the flicker), the small ones, and TypeScript 7 as a short task of its own.

**For the M6 plan: one raid at a time (decided by the user, 2026-12-12).** Three raids in a row are too much. One raid, with an optional stake of 2× or 3×; without it a plain
raid. Safe, Bold and Reckless stay; an alarm loses everything; there is a minimum energy.
- **Decided by the user (2026-12-14), after the simulation in `docs/milestones/M6-sim.md`:** all numbers rough, tuned in M9.
  - **M6a:** every level costs 3 energy; 2× costs 6 and 3× costs 9, for 2× and 3× the loot, **scaled so every level pays the same per energy**. A rest of
    **1 hour** after the player's own raid; energy goes on refilling during it. (The user is also open to energy numbers that make the rest happen
    by themselves; look at that in M9.) Raids' share of income (2-10%, aim 10-25%) waits for M9.
  - **M6b:** at most **1** raid that steals per absence (main session's choice for engagement; tunable in M9); at most **2 raids a day** against the
    player, shielded ones included; repair costs **about 15 minutes of the player's income** (or an ad).
  - **Principle for M6b (user):** players who come back often are our special players and must never be the most punished. Being away long may cost
    a little, to make coming back worthwhile. Limits on being raided count per day and by time away, not per visit.
  - **Idea for M7 (user):** small bonuses that encourage coming back often (fits the daily login and missions).
- **Read the M6 notes in `docs/milestones/M5-review.md` first** (how to save the stake, the rest timer, incoming raids, the return screen).
- To solve in the plan: revenge shouldn't wait for the rest; what energy from ads (M8) and the Turbo card is worth during it; missions (M7) can't ask for several
  raids at once; long visits get less to do.

**The website** https://iddle-game.claudiuoteaogc.workers.dev (Cloudflare Workers) shows the **test build** of `main` (checked 2026-12-12: Turbo, raids, Test eras). Every push to `main`
updates it, about 4 minutes later. Anybody with the link can play; saves stay on each device.

**Trying any era:** Settings → Test eras, each with its own save (user decision, 2026-12-12). It is in `npm run dev` and in the test build (`npm run build:test`, `dist-test/`),
never in the release build, and the test build is never published as the real game.

## Dependencies (checked 2026-12-12, start of M4b)
0 known vulnerabilities. Phaser 4.3.0 is two days old: look at it from about 2026-12-24 (and at the flicker). TypeScript 7: wait. `@types/node` 26.6.12: tiny, no need.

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
- **M4a, six eras, era change, Blueprints, simulator for six eras:** merged into `main` on 2026-12-12, before a playtest by the user (user decision: not much time on
  that now). Final review: `docs/milestones/M4a-review.md`.
- **M4b, help for stuck players and the Turbo meter:** merged into `main` on 2026-12-12, before a playtest by the user. Plan, results and checks: `docs/milestones/M4b.md`.
- **M5a, energy and raids:** merged into `main` on 2026-12-12, before a playtest by the user. Plan, results and checks: `docs/milestones/M5a.md`.
- **M5b, the raid as a show and drawn Turbo cards:** merged into `main` on 2026-12-12, before a playtest by the user. Plan, results and checks: `docs/milestones/M5b.md`.
- **M5c, the Orbit capsule:** merged into `main` on 2026-12-12. Plan, results and checks: `docs/milestones/M5c.md`. Final review of all of M5: `docs/milestones/M5-review.md`.
- **Play it:** `npm run dev`, then open http://localhost:5173. `npm run sim` runs the simulator.

## Known issues (accepted for now)
- **Clock-rollback trick (must fix before real-player raids):** setting the device clock back more than 24 h,
  opening the game, then setting it to the real time pays a full deposit, repeatably (since M5 it also fills the energy and lands a capsule). Without a trusted clock this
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
- **M9, energy and raids (user, 2026-12-12):** balance the energy numbers with every source of energy in the game. The 20 minutes and the limit of 10 were only set at the start
  of the project and never compared with others: simulate refills of 10-60 minutes and limits of 5-20, **always together with the payout per energy** (twice the energy = about half the
  payout). Raids' share of income is 3-10% today (active players 9%); the aim in GDD §14 is 10-25%. All numbers: `raids` in `src/content/constants.ts`. After launch, change them only in the players' favour.
- **M9, the goal of the whole calibration (user, 2026-12-14):** tune for **engagement** of both players who come often and players who come rarely.
  Encourage coming back: rewards for coming often, some fear of missing out and small losses for staying away (never so big that a player quits).
  Tune across several player types (the simulator's six, plus how each one watches ads and buys), so ads and purchases bring money and a purchase
  makes the player feel special. Check every such idea against `docs/legal/legal-research.md` and the store rules (pressure to pay, offers with a timer,
  minors); energy is never sold (user decision).
- **M9 (a design question, not tuning):** neither the hint nor the rush order frees a player who never saves from the 9-minute stall.
- **M10:** full design pass over every screen, with the final art: all items in "Small UI follow-ups" below and in the UI reviews, and the simpler bicycle.
- **M10, saving:** use native storage and wait for the write after an era change (later also after purchases). Today a crash of the whole browser can lose the
  last minute, including an era change; nothing is doubled. **Must be fixed before real purchases exist.** Also tell the player when the
  device can't store the save.
- **M10, from the M4a final review:** "Next stop" in "Your journey" lies under the button that confirms the era change, so a slow second tap can change era. Watch for it in the playtest.
- **M10, from the M4a screen check:** the flying "+25%" starts on top of the coins; the message "Next: the Workshop!" covers a Level up button; the message for a
  locked deposit level covers its button; "New letters!" comes after letters are already visible in prices; waiting times like "51d 11h" early in an era
  are discouraging; empty space on the moving screen; the ✓ marks on the deposit ladder are faint; "van" is also said for rockets and Galaxy jumps;
  two fingers on two vehicles count as one tap.
- **M4a playtest, whenever the user has time:** the list in `docs/milestones/M4a-review.md`, "Before the merge" and "Not verified here". A "Get goal money" button for test games
  would make era changes quick to try (proposal, put off by the user).
- **M10, from the M4b checks:** the "−10%" mark on "Hire mechanic" covers the repair time above it; the effect row says "SALE −10%" even when what is left to save is small
  (idea: show the amount left); on very expensive things the sale saves little or nothing.
- **M4b playtest, whenever the user has time:** Settings → Test eras → Factory. Does the Turbo fill at a good pace, and do hint and rush order help or annoy?
- **M6, losing too much (user's worry, 2026-12-12):** handled in M6b, rule changed by the user on 2026-12-15: at most 3 raids per absence and per
  24 hours, and all thefts of one absence take at most 20-30% of the deposit's coins.
- **M9 (user, 2026-12-15):** adjust the theft cap per absence (now 20-30%) and the raids per absence/day; aim: rare players feel they were away,
  nobody quits. **The 30-50% draw never matters with a 20-30% cap:** the first theft of an absence always takes the whole cap, so either drop the
  per-theft draw or make the two ranges overlap.
  From the M6 simulator check (`docs/milestones/M6-sim.md`, last section): Idle loses 21-24% of offline income with a theft on 86-100% of returns,
  and its first Launch Pad is 15-18% longer; the Fix price (15 minutes of total income) doesn't match the damage (half of one line), so consider pricing
  it by the damaged line; revenge on blocked raids makes being raided slightly profitable for shielded frequent players (check again with daily shields
  in M7 and ad shields in M8); the Optimizer in Galaxy loses a bit more than Active and Impulsive (night inside a short era).
- **M7 and M10, the bottom bar is full:** Shop, Raid, Turbo, Capsule, Log (user's order, 2026-12-15; only the open ones, without gaps). The daily missions (M7) were meant for the capsule's place. The user wants the places arranged in M10, when everything is there
  (2026-12-12); until then M7 only needs a place that works.
- **M10, the capsule:** Orbit also has a vehicle called "Space capsule", so one of the two could get another name or a clearly different look.
  Its landing message can be gone before "Welcome back" is closed, and the moving screen doesn't say that the rest of a flight's reward is given up.
- **M10, from the user's test of M5a (2026-12-12):** the buttons seem too small; the settings, the deposit and the goal bar ("unlock") are too
  tight one to the other; energy should have a small lightning or something like it (today a battery, because the lightning is the
  Turbo's: the two must still look different); the pictures in the bottom bar could be bigger, without the text under them; the raid popup should open right away
  (ask the user what was meant: without the slide, or by itself).
- **M5a playtest, whenever the user has time:** Settings → Test eras → Workshop. Is it clear what is at risk, and is "one more" tempting?
- **From M6a (`docs/milestones/M6a.md` §3.6, §6, §7):**
  - **M6b:** revenge doesn't wait for the rest (the hook is `kind` in `startRaid`); decide whether a revenge raid starts a rest (recommendation: no).
    A line on "Welcome back" when the rest ended while away (screen choice C8 B). From the M6a review (`docs/milestones/M6a-review.md`): a revenge
    raid must not restart a running rest; a separate `startRevenge` instead of a fifth parameter; store the loot cap in the raid with save version 10.
  - **Before the full M6 check:** the "not enough energy" message takes the bag's energy from the view, not from the screen code (review finding 5).
  - **M6 full check (exploit-hunter):** bag size and rest tampering, the clock, and the biggest win of one raid (now capped at 15% of the era goal).
  - **M7:** a raid mission may not ask for several raids in one visit or in a row (at most 1 per hour is possible); count over the day, at most 2 raids a day;
    "a raid with a big bag" is allowed. Long visits now have less to do (a 2-hour visit has 2 raids instead of up to 10): the capsule and the missions fill it.
  - **M8:** an ad never skips or shortens the rest; GDD §12.1's "Out of energy: +3" is offered only below 3 energy and when no rest runs.
  - **M9:** the Turbo energy card's value (+1 is worth less now that a raid costs 3; maybe +3), Bold's energy safe (+3, times the bag size), the rest's
    length, the loot cap (15%), and the simulated players' bag sizes per type (all take the biggest today). The user's idea that the energy numbers might
    make the rest unnecessary. If levels get different costs, the bag row must stop taking them from the first level (review finding 4). Raids' share of income after M6a: Active 5.9%, Optimizer 9.2% (aim 10-25%).
  - **Playtest (user):** how does a Huge bag alarm on Reckless feel (9 energy lost)? Is "Pick a bag" every time annoying for players who always take the same size?
  - **M10:** the screen polish of `docs/ui/raid-stake-and-rest.md` left out of M6a (amounts that tick to the new size, the note's cross-fade and alarm lamp,
    the chosen bag's pressed-down face, the Zz art, the panel's collapse when the rest ends) and a catchier name for the bag from the game's world (C4).
    **"Bag full!"** in the running raid when the loot cap is reached (user, 2026-12-15): the rule and a plain screen (text, faded safes, only the stop
    button) are built in M6a; its art and animation wait for M10. Every amount shown is capped, so in the rare capped
    case a row's amounts can add up to more than one raid pays. The bag choice clears after every raid (user, 2026-12-15). See how all of it fits on the screen with the rest (M9/M10).
- **From M6b (`docs/milestones/M6b.md`, "As built"):**
  - **M9:** the limits of being raided (3 per absence and per 24 h), the stolen share (30-50%) and the cap per absence (20-30%), the damage (50%,
    from the return on since 2026-12-15, so its cost is now play income and fix prices, not offline income), the fix price (15 minutes of income), the
    shields at the start (2) and the max (3), the revenge bonus (+50%, coins only, user decision 2026-12-15) and its 24 hours; whether a theft from
    an empty deposit should still damage a line (kept for now, user decision 2026-12-15); the simulated players' choice of revenge.
  - **M10:** the animations of `docs/ui/defending.md` (§2.6 the raider taking the coins, the shield dome and BLOCKED stamp, the count-down of the
    deposit and the "−$" float; §2.8 the damaged card's shake and smoke after "Welcome back", the pips emptying; §3 the crack, tint and smoke on the
    stage, the sparks after a fix; §4.2 a found shield flying to the chip; §8 #11 the face in the revenge title); the revenge art (flames or a
    fist, user decision D7); a scrolling raid log (4 entries shown, 10 kept; with 3 raids per absence one return can fill most of it); short raider
    names ("Rex", "Rita") for the blocked row and messages (user decision 2026-12-15: M10); a REVENGE button
    on the blocked row of "Welcome back" (revenge on a blocked raid is allowed, from the log); the one-time hint after the first theft; the "Fix" price
    in the modal assumes the deposit is collected first (it is). Check every new screen at 320×568, 360×640 and 390×844 (not checked in a browser
    by the implementer).
  - **M9 (from the full M6 check):** revenge can pay far more than the theft it avenges (a Huge bag at +50% within the 15% loot cap, against a
    theft of 20-30% of a deposit); decide whether revenge should relate to what was stolen. The visit length (60 s, `defense.visitSeconds`) is rough.
  - **M10 (from the full M6 check):** the empty space under the theft card when the deposit is empty (and the empty "You were away" row after a
    reload); check the "Too late for revenge" chip, the "Need energy" rows and the button-font "Fix" in a browser.
  - **M8:** "Fix later" opens "Pay or watch an ad" (decision D5); shields from a rewarded ad.
  - **M7:** a daily shield from the login.
- **Before launch:** one full cheating check, and a full playtest from a new game by the user and by other people.

## Small UI follow-ups (from the M1 and M3 reviews)
- **Flicker (fixed in M3):** whole layers vanished for single frames on NVIDIA with OpenGL; `antialiasGL: false` in `src/main.ts` stops it.
  Check it on a real phone (Android test) and again when Phaser is updated.
- **M10:** buying in the Shop after a return could feel bigger, if the playtest shows it matters.
- **"Please update the game" screen (M10):** add an "Update" button once there is a store build.
- Coin pops of automated lines float into the empty row above the cards, and the "SPEED ×2!" banner covers the milestone label (M7, with the Turbo meter row).

## Large numbers (user decisions, 2026-12-10)
- **Done in M4a:** letters after trillions (K, M, B, T, aa, ab, …). Highest money in the 90-day simulation: 4.3e43, far below the limit of normal numbers (about 1e308).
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
- **Retuned in M5a:** about 5 minutes of income per energy instead of 16, at most 0.25% of the era goal per unit of loot, and boosts don't count (`docs/milestones/M5a.md` §3).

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
| M4a (**done**) | All 6 eras, era change (Blueprints), goal button, simulator for 6 eras |
| M4b | Help for stuck players, Turbo meter, short check that Turbo doesn't break the pace |
| M6 | One raid at a time with an optional 2× or 3× stake (moved from M5); defending: incoming raids, shields, damage and repair, raid log, revenge |
| M7 | Daily login, missions (the Turbo meter too, if it moves out of M4) |
| Android ad test (**moved to just before M8**, user decision 2026-12-10) | The game as an Android app in an emulator, with a rewarded test ad (Google's public test ids, no account). The real consent form and several ad networks need accounts, so they move to "Connect the accounts" (user decision 2026-12-12). One ad plugin only: AdMob first, LevelPlay as the backup if several networks don't work through AdMob. Pin its exact version; no copy in the repository unless we end up with LevelPlay (one maintainer). Java and the Android tools may be installed on the machine, outside the project folder, so other projects can use them (user decision; only these tools). Ask the user to accept the Android SDK licence before installing |
| M8 | Ads and purchases **without any account** (user decision 2026-12-12): simulated ads, purchases, consent and analytics behind the same interfaces the real ones will use, including failures (no ad, cancelled, pending, refunded, restored, offline) |
| M9 | **The careful balancing of the whole game** (90-day simulation, all systems in), starting from the "Put off" list |
| M10 | **The careful design pass,** final art, sound, polish, Android build, starting from the "Put off" list |
| Connect the accounts (after M10, before launch) | Google Play developer, AdMob and analytics accounts; real ids in place of the simulated parts; real consent form, ad networks, test purchases on a phone. A release build must refuse simulated purchases and test ad ids. Then Google Play's closed test |
The test build is online (see "Resume here"), so the user and others can play on a phone without the PC. A login in front (Cloudflare Access) is free under 50 users, but its setup asks for payment details; the user decides whether to use it. Saves stay per device.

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
- **After M10, not earlier (user decision, 2026-12-12):** a Google Play developer account (one-time fee), an AdMob account and an analytics account. Until then everything that needs them is simulated.
- Around M10: find at least 12 testers (friends, family) for Google Play's 14-day closed test.
- Before M10: art (cartoon 2D assets or an artist).
- **When the game is close to done: run the full `marketing-launch` agent again.** The early run in
  `docs/marketing/` (2026-12-10) only covers features the game needs for marketing and automation ideas;
  its prices, tools and platform rules must be re-checked, and the launch plan, budgets and store page are still to do.
  After that run, turn the approved automation agents in `docs/marketing/proposed-agents.md` (A1–A7) into
  `.claude/agents/` files. They are proposals only until then.

## The team (`.claude/agents/`)
architect, implementer, qa-tester, ui-designer, artist, balance-designer, exploit-hunter, monetization, marketing-launch.
All of them run on Opus 5.5 at medium effort. How they work together: `CLAUDE.md`.
