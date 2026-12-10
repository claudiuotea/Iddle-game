# Garage to Galaxy

Mobile idle tycoon game with raids. Design: `docs/GDD.md`. Commands and folder rules: `README.md`.

## Agents (`.claude/agents/`)
- `architect`: plans a milestone into `docs/milestones/M<n>.md`, reviews the finished work. Doesn't write code.
- `implementer`: builds from the approved plan, with unit tests.
- `qa-tester`: independent checks against the acceptance criteria, extra `*.qa.test.ts` tests, plays the game in Chrome.
- `balance-designer`: numbers in `src/content/`, simulator in `src/sim/`, keeps `docs/GDD.md` current.
- `ui-designer`: screens, style guide and game feel in `docs/ui/`, reviews the game in Chrome.

## Workflow
**Milestones** use the full pipeline:
1. `architect` (+ `ui-designer` for screens, `balance-designer` for numbers) writes the plan.
2. **The user approves the plan** before any code is written.
3. `implementer` builds it.
4. `qa-tester` and `ui-designer` (and `balance-designer` when numbers are involved) check it in parallel.
5. Fixes go back to `implementer`, then `architect` does the final review.
6. Commit locally on the milestone's branch.

**Small fixes** are done directly in the main session, without the pipeline.

Give agents the plan file and the requirements, not another agent's reasoning, so their checks stay independent.

## Git
- Commit locally at the end of each milestone and after meaningful fixes. No remote yet (GitHub comes later).
- One branch per milestone (`m1-garage-economy`, …), merged into `main` after the final review.
- Never commit secrets (`.env`, keys).
