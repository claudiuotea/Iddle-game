# Status and next steps

Last updated: 2026-12-10 (end of M1). Updated at the end of every milestone.

## Resume here (paused 2026-12-10, on branch `m2-offline-deposit`)
M2 is built, checked and approved by the architect ("ready to merge", `docs/milestones/M2-review.md`).
Left to do before merging M2 into `main`:
1. Done: the ui-designer's browser re-check passed all 8 checks. It found small visual polish items, listed in
   `docs/ui/deposit-and-return.md` §11.1 (the chip's shine drawn outside the chip, jar minimum fill looking thinner
   than 15%, chip glass too grey, float start position, chip bar end, return-screen refresh replaying its intro).
   Decide whether to fix them before the merge (small, visual only) or with M3.
2. Small cleanup: `src/game/scenes/GarageScene.ts` reset seed uses `Date.now()`; route it through
   `src/game/clock.ts` and make `src/architecture.test.ts` allow `Date.now(` only in `clock.ts`.
3. Merge-time doc updates listed at the end of `docs/milestones/M2-review.md` (M2.md status line, this file's known
   issues and UI follow-ups, GDD §6/§13 rules, the "5 minutes" left in `docs/ui/deposit-and-return.md`,
   M1-review.md's M2 section marked done).
4. Commit, merge `m2-offline-deposit` into `main`, then plan M3 with the M3 notes in `M2-review.md`.

## Where we are
- **Done:** M0 project setup. **M1, the Garage economy** (tapping, vehicle lines, mechanics, levels ×1/×10/Max,
  Shop, goal bar, versioned saving with backups), merged into `main` on 2026-12-10. All checks passed
  (qa-tester, ui-designer, exploit-hunter); architect's final review: `docs/milestones/M1-review.md`.
- **Next: M2, offline earnings and the deposit.** The architect plans it first, using the M2 notes in
  `docs/milestones/M1-review.md` (time handling, the game-time limit known issue, deposit math, analytics interface).
- **Play it:** `npm run dev`, then open http://localhost:5173. The Garage pacing is still far too fast on purpose
  (placeholder numbers, tuned in M3).

## Known issues (accepted for now)
- **Game time at the save limit (M2):** a save edited to `elapsedSeconds` = 1e12 (about 31,700 years of game time,
  unreachable in normal play) loads, but after a second of play it is over the limit and the next start rejects it.
  Freezing game time at the limit is not a fix: tap times would never age out and tapping would stay blocked.
  Solve it in M2, where time handling is redesigned. Test: `it.fails` in `src/core/save.exploit.test.ts`.

- **Clock-rollback trick (must fix before real-player raids):** setting the device clock back more than 24 h,
  opening the game, then setting it to the real time pays a full deposit, repeatably. Without a trusted clock this
  can't be told apart from an honest player whose clock was wrong, so the user decided (2026-12-10) to leave it open
  while the game is single player: it gains no more than editing coins. **Fix it with server time when the backend
  for real-player raids is built** (the clock is behind `src/game/clock.ts`, so only that file changes).
  Test: `it.fails` in `src/core/offline.exploit.test.ts`.

## Small UI follow-ups (from the M1 reviews)
- **Another-tab warning (M2):** after the 5 s toast, show a small permanent banner "Not saving: open in another tab · Reload".
- **"Please update the game" screen (M10):** add an "Update" button once there is a store build.
- Coin pops of automated lines float into the empty row above the cards, and the "SPEED ×2!" banner covers the milestone label (M7, with the Turbo meter row).

## Next milestones
| # | Milestone |
|---|---|
| M2 | Offline earnings and the deposit |
| M3 | Simulator v1: tune the Garage to about 20 minutes |
| M4 | All 6 eras and prestige (Blueprints) |
| M5 | Energy, raids, the safe-cracking minigame, revenge |
| M6 | Defending: incoming raids, shields, damage and repair, raid log |
| M7 | Turbo meter, daily login, missions |
| M8 | Ads and purchases (test mode first) |
| M9 | Long-run balancing (90-day simulation) |
| M10 | Art, sound, polish, Android build |
Full list and "done when" criteria: `docs/GDD.md` §15.

## What you can run
Run these in a terminal in the project folder.

| Command | What it does |
|---|---|
| `npm run dev` | Starts the game. Open http://localhost:5173 in the browser, or `http://<this computer's IP>:5173` on your phone (same Wi-Fi). Stop it with Ctrl+C. |
| `npm test` | Runs all automated tests |
| `npm run sim` | Runs the balance simulator and prints pacing (first mechanic, coins at 20 min, …) |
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
architect, implementer, qa-tester, ui-designer, balance-designer, exploit-hunter, monetization, marketing-launch.
How they work together: `CLAUDE.md`.
