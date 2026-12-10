# Garage to Galaxy

Mobile idle tycoon game with raids. Design: [docs/GDD.md](docs/GDD.md). **Status, next steps and what you can run: [docs/STATUS.md](docs/STATUS.md).**

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Starts the game at http://localhost:5173 (also reachable from a phone on the same Wi-Fi) |
| `npm test` | Runs the tests |
| `npm run typecheck` | Checks TypeScript types |
| `npm run sim` | Runs the balance simulator in Node (see below) |
| `npm run build` | Type-checks and builds the game into `dist/` |

### Simulator

Simulated players play the Garage with the real game rules, and the report shows how long they take, where they stall and
which pacing targets hold. The same arguments always give the same standard output.

| Command | What it does |
|---|---|
| `npm run sim` | Fast mode, 1,000 players of each of the 6 player types plus the mixed crowd, seed 1 |
| `npm run sim -- --preset active --runs 500 --seed 2` | One player type (repeatable), other crowd size and seed |
| `npm run sim -- --mix standard` | Only the mixed crowd of 1,000 |
| `npm run sim -- --exact` | Simulates every tap (the reference for fast mode) |
| `npm run sim -- --compare` | Checks fast against exact mode; a failed limit gives exit code 1 |
| `npm run sim -- --days 90 --mix standard` | Plays on after the goal for 90 days |
| `npm run sim -- --player casual:17` | One player of a crowd, with the timeline of purchases |
| `npm run sim -- --set eras.garage.goal.cost=400000` | Tries another number without editing the files (repeatable) |
| `npm run sim -- --sweep eras.garage.goal.cost=250000,400000` | One result per value |
| `npm run sim -- --workers 4 --json sim-reports/x.json` | Number of worker threads; also writes JSON (git-ignored folder) |

`npm run sim -- --help` lists all options.

## Folders

| Folder | Contents | Rules |
|---|---|---|
| `src/core/` | Game state and rules | No Phaser, browser APIs, `Math.random()` or clock reads (checked by `src/architecture.test.ts`) |
| `src/content/` | Economy numbers and game data | Data only; all tunable values live here |
| `src/game/` | Phaser scenes and UI | Reads state and calls core actions; no game rules |
| `src/sim/` | Balance simulator | Runs `core` headless; no production or price formulas of its own |
| `public/` | Static files copied into the build | `fonts/Fredoka-OFL.txt`: license of the bundled Fredoka font (`@fontsource/fredoka`) |
