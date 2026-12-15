# Garage to Galaxy

Mobile idle tycoon game with raids. Design: `docs/GDD.md`. Commands and folder rules: `README.md`.

## Agents (`.claude/agents/`)
- `architect`: plans a milestone into `docs/milestones/M<n>.md`, reviews the finished work. Doesn't write code.
- `implementer`: builds from the approved plan, with unit tests.
- `qa-tester`: independent checks against the acceptance criteria, extra `*.qa.test.ts` tests, plays the game in Chrome.
- `balance-designer`: numbers in `src/content/`, simulator in `src/sim/`, keeps `docs/GDD.md` current.
- `ui-designer`: screens, style guide and game feel in `docs/ui/`, reviews the game in Chrome.
- `artist`: draws the game's art as SVG in `art/`; the `ui-designer` reviews it. Never edits `src/`.
- `exploit-hunter`: tries to cheat and break the game (saves, clock, taps, economy; later raids, ads, purchases); adds `*.exploit.test.ts`.
- `monetization`: researches and proposes in-game ads, offers and events in `docs/monetization/`; never edits code, content or UI files.
- `marketing-launch`: after the game is done, plans launch, store page, channels, budgets and especially automation in `docs/marketing/`; proposes new automation agents. Nothing is posted, sent or paid without the user's approval each time.

## Workflow
**Milestones** use the full pipeline:
1. `architect` (+ `ui-designer` for screens, `balance-designer` for numbers) writes the plan.
2. **The user approves the plan** before any code is written.
3. `implementer` builds it.
4. The checkers that the milestone needs check it in parallel, each to the depth given in "How deep to check" below.
5. Fixes go back to `implementer`, then `architect` does the final review.
6. Commit locally on the milestone's branch, and update `docs/STATUS.md`.

**Small fixes** are done directly in the main session, without the pipeline.

`monetization` proposals go to `docs/monetization/`; the main session passes them to `ui-designer` (layout) and `balance-designer` (numbers), and the user approves them.

Give agents the plan file and the requirements, not another agent's reasoning, so their checks stay independent.

### How deep to check (user decision, 2026-12-10)
**What the next milestone will change anyway waits; what gets more expensive to fix later is checked now.**
- `qa-tester`: every milestone, in full. Mistakes in money or saves end up under everything built later.
- **A milestone built in parts** (user decision, 2026-12-14, from M6 on): each part gets only a brief check (tests, typecheck, build, a short
  `qa-tester` play of what is new, a short `architect` review) and stays on its branch. The full checks above run once on the whole milestone, then it
  is merged. Most things are refined later (M9, M10), so checks look for what is broken, not for polish.
- These rules are not rigid: when a better way shows up, the main session proposes it and the user decides.
  **Small, low-risk steps that are clearly good** (e.g. a tooling update that passed its waiting time, a tiny fix, a process tweak) the main session
  just does and reports, with the reason (user, 2026-12-15). Real decisions (game rules, scope, plans, trade-offs) still go to the user first.
- `architect`: plan and final review every milestone; short plans for small milestones.
- `balance-designer`: rough numbers until M9. Each milestone gets one short simulator check, and only serious problems are fixed: a player
  who gets stuck, a trick that pays, an era or a visit with nothing to do, or a broken rule. Targets missed by a little wait. The fine
  tuning happens once, in M9, with all systems in the game.
- `ui-designer`: designs before the build as before. The check after it reports only what is broken or confusing; polish waits for M10.
- `exploit-hunter`: only new and risky parts (M4a era change and saves, M5, M6, M8), and one full check before launch.
- `artist`: nothing new until M10. `monetization`: before M8. `marketing-launch`: when the game is done.
- Everything put off goes into the "Put off" list in `docs/STATUS.md`, with the milestone that handles it.
- **The careful final pass is promised to the user and can't be skipped:** M9 balances the whole game once, with all systems in it, and M10
  does the same for design, art, texts and feel. The M9 and M10 plans start from the "Put off" list, and **nothing launches while an item on it is
  open**, unless the user drops that item.

### Rules for parallel work
- Agents run in parallel only when they don't change the same files and don't depend on each other's results.
  The implementer always works alone; one implementer does all fixes.
- During checks, every checker only adds its own test files (`*.qa.test.ts`, `*.exploit.test.ts`) or reports.
  The `ui-designer` reports only (and may update `docs/ui/`); it doesn't edit `src/` during checks.
- Browser checks share one dev server (started by the main session) but each checker gets its **own address**,
  so each has its own saved game: qa-tester `http://localhost:5173`, ui-designer `http://127.0.0.1:5173`,
  exploit-hunter `http://<LAN IP>:5173`. Each agent uses its own tab and closes it when done.
- **Privacy rule for the user's Chrome (Claude in Chrome extension):** only use tabs you created yourself in your own
  tab group. Never list, switch to, read, screenshot or act on the user's own tabs, and never read browsing history,
  bookmarks, cookies or saved data of other sites. Close your tabs when done. In the user's Chrome, don't use
  `http://localhost:5173` (the user plays there and has a saved game); use the LAN address or `127.0.0.1` instead.
- The Claude in Chrome extension is usually **not available to background agents**. Their fallback is headless
  Chrome driven through the DevTools protocol, with a separate profile per run in `.tmp/` (git-ignored, inside the
  project; delete it afterwards), at their own address. The implementer never uses a browser.
  The project path contains spaces: pass the profile folder as a plain quoted path, never URL-encoded (`%20`), or Chrome
  creates a stray folder outside the project (happened twice in M6).
- Make a checkpoint commit after the implementer finishes and before checks start, so checker additions stay separate.
- **Restart the dev server before checks start** (Vite once kept serving a stale file after a large rewrite), and
  confirm a changed file is served, e.g. `curl -s http://localhost:5173/<changed file> | grep -c <new code>`.

### Decisions recorded from the user
- **The user takes the decisions.** Agents may run (research, plans, checks, approved work), but they and the main
  session only recommend. Before each real decision (architecture, trade-offs, milestone plans, scope, game rules,
  balance targets), the main session gives the user a short brief and waits for the answer:
  what is happening now, the options with pros and cons, and a recommendation.
  Agents report open decisions with their pros and cons; they don't settle them.
  Routine steps need no question: committing, merging a finished and checked milestone into `main`, and starting
  to plan the next one.
- **English only,** in the game, the documents and the conversation with the user. If the user writes in another language, remind them
  briefly, show their message in English, and answer in English (the user asked for this).
- **Stay inside this folder:** the main session and all agents read and write only inside the project folder.
  Temporary files go in `.tmp/`, not in `/tmp` or a scratchpad. This comes on top of the Chrome privacy rule above.
- **Only stop processes you started yourself, by their process id.** Never `pkill`, `killall` or anything else that matches by name: on 2026-12-11 an
  agent's `pkill -x -f "cat"` also hit two helper processes of the user's Chrome.
- **All project agents use Opus 5.5 at medium effort** (`model` and `effort` in each `.claude/agents/*.md` file).
  New agents get the same two lines; don't override them when starting an agent.
- Marketing work starts after the game is done; only the automation research (features the game needs and
  automation agents) is done earlier. See `docs/marketing/`, which notes what must be re-run before launch.
- The GitHub repository should be **private** (it holds the agents). If the code ever goes public, move
  `.claude/` to a private submodule **before** the first public push.

### Dependency updates
- Versions stay pinned. At the start of every milestone (after launch: once a month), the main session runs `npm outdated` and
  `npm audit` and gives the user a short list: what is new, pros and cons, update or wait. Once the Android build exists,
  this includes the ad plugin, the ad networks' SDKs and Google Play's required Android version.
- Take only stable releases that have been out for about two weeks, one at a time, with all tests and a test ad passing.
  Security fixes and Google Play deadlines don't wait.

## Git
- Commit locally at the end of each milestone and after meaningful fixes. The remote is GitHub (`origin`).
- One branch per milestone (`m1-garage-economy`, …), merged into `main` after the final review.
- Never commit secrets (`.env`, keys).
