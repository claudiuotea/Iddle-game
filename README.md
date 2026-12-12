# Garage to Galaxy

Mobile idle tycoon game with raids. Design: [docs/GDD.md](docs/GDD.md). **Status, next steps and what you can run: [docs/STATUS.md](docs/STATUS.md).**

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Starts the game at http://localhost:5173 (also reachable from a phone on the same Wi-Fi) |
| `npm test` | Runs the tests |
| `npm run typecheck` | Checks TypeScript types |
| `npm run sim` | Runs the balance simulator in Node (see below) |
| `npm run build` | Type-checks and builds the game into `dist/` (the release, without the test menu) |
| `npm run build:test` | Builds the test version into `dist-test/`: the same game plus Settings → Test eras. Never publish it as the real game |

### Simulator

Simulated players play with the real game rules: the Garage, or all six eras with repeated Galaxy runs. The report shows how long
they take, where they stall and which pacing targets hold. For several or later eras it shows one table per era and the serious problems
(a stuck player, a trick that pays, nothing to do, a broken rule; `docs/milestones/M4a.md` §7). The same arguments always give the same standard output.

| Command | What it does |
|---|---|
| `npm run sim` | The Garage in fast mode, 1,000 players of each of the 6 player types plus the mixed crowd, seed 1 |
| `npm run sim -- --preset active --runs 500 --seed 2` | One player type (repeatable), other crowd size and seed |
| `npm run sim -- --mix standard` | Only the mixed crowd of 1,000 |
| `npm run sim -- --exact` | Simulates every tap (the reference for fast mode) |
| `npm run sim -- --until galaxy` | From a new game to the goal of the first Galaxy (or of any other era) |
| `npm run sim -- --days 90 --mix standard --runs 200` | 90 days, with repeated Galaxy runs |
| `npm run sim -- --until galaxy --preset active --preset activeWaits --preset activeWaitsOnce --preset activeHoldsBack --preset neverSaves` | Five extra types, played only when named: two wait an absence before an era change, one waits for rush orders and one (`activeSavesEnergy`) saves its energy (does it pay?), one never saves (does it get stuck?) |
| `npm run sim -- --era factory` | Starts at the beginning of an era and plays it, with all details. `--blueprints 20` sets the Blueprints; `--until` or `--days` plays on from there |
| `npm run sim -- --compare` | Checks fast against exact mode in the Garage; a failed limit gives exit code 1 |
| `npm run sim -- --compare --era orbit` | The same for a later era (200 players per type) |
| `npm run sim -- --save-eras .tmp/saves` | Only writes a save file for the beginning of each era (see below) |
| `npm run sim -- --player casual:17` | One player of a crowd, with the timeline of purchases |
| `npm run sim -- --set eras.garage.goal.cost=400000` | Tries another number without editing the files (repeatable) |
| `npm run sim -- --sweep eras.garage.goal.cost=250000,400000` | One result per value |
| `npm run sim -- --workers 4 --json sim-reports/x.json` | Number of worker threads; also writes JSON (git-ignored folder) |

`npm run sim -- --help` lists all options.

**Playing in any era:** in `npm run dev` and the test version, Settings → Test eras. Each era has its own save (`g2g.test.<era>`), and "My game" goes back to
the normal one (`g2g.save`). "Reset save" starts only the current one over.

**Playing from a save file of `--save-eras`:** open the game, then in the browser's developer tools run
`localStorage.setItem("g2g.save", '<contents of the file>')` and reload the page. It replaces the saved game at that address.

## Folders

| Folder | Contents | Rules |
|---|---|---|
| `src/core/` | Game state and rules | No Phaser, browser APIs, `Math.random()` or clock reads (checked by `src/architecture.test.ts`) |
| `src/content/` | Economy numbers and game data | Data only; all tunable values live here |
| `src/game/` | Phaser scenes and UI | Reads state and calls core actions; no game rules |
| `src/sim/` | Balance simulator | Runs `core` headless; no production or price formulas of its own |
| `public/` | Static files copied into the build | `fonts/Fredoka-OFL.txt`: license of the bundled Fredoka font (`@fontsource/fredoka`) |
