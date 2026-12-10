# Garage to Galaxy

Mobile idle tycoon game with raids. Design: [docs/GDD.md](docs/GDD.md). **Status, next steps and what you can run: [docs/STATUS.md](docs/STATUS.md).**

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Starts the game at http://localhost:5173 (also reachable from a phone on the same Wi-Fi) |
| `npm test` | Runs the tests |
| `npm run typecheck` | Checks TypeScript types |
| `npm run sim` | Runs the balance simulator in Node |
| `npm run build` | Type-checks and builds the game into `dist/` |

## Folders

| Folder | Contents | Rules |
|---|---|---|
| `src/core/` | Game state and rules | No Phaser, browser APIs, `Math.random()` or clock reads (checked by `src/architecture.test.ts`) |
| `src/content/` | Economy numbers and game data | Data only; all tunable values live here |
| `src/game/` | Phaser scenes and UI | Reads state and calls core actions; no game rules |
| `src/sim/` | Balance simulator | Runs `core` headless |
| `public/` | Static files copied into the build | `fonts/Fredoka-OFL.txt`: license of the bundled Fredoka font (`@fontsource/fredoka`) |
