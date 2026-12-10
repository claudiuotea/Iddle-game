# Marketing (early, partial run)

> **Early, partial run, dated 2026-12-10.** This was written during development, while M1 was being built.
> It covers only three things: the in-game features marketing automation will need, the map of recurring
> marketing tasks and how to automate them, and proposed automation agents.
> **Prices, tools, APIs and platform rules change often.** The **full marketing-launch run must be done again
> when the game is close to done (around M9 to M10), re-checking every fact, price, API limit and policy in these
> files** before anything is built or relied on.
> Not in this run (left for the full run): launch plan, budgets and cost-per-install figures, store page copy,
> channel plan.

The user decided that marketing itself starts after the game is done. Everything here is planning input, mainly
so that a few cheap features can be put into the right milestone now instead of being retrofitted later.

## Files

| File | What it holds |
|---|---|
| [in-game-features.md](in-game-features.md) | Features the game needs for marketing automation, by milestone (M2 to M10, Later), with evidence, effort and platform rules |
| [automation-map.md](automation-map.md) | Recurring marketing tasks after launch, how each can be automated, tools and APIs, cost, effort, and the human approval step that stays |
| [proposed-agents.md](proposed-agents.md) | Seven proposed Claude agents, each written so it can later become a `.claude/agents/*.md` file (not created) |

## Summary

**Plan into milestones now (cheap now, expensive later):**
- **M2 to M5: an analytics event interface** with a no-op sink, and the simulator emitting the same events, so real
  retention can later be compared with the simulator (GDD §14 step 7).
- **M4 and M5: a "highlight log"** for big moments (era change, raid jackpot, revenge win), stored as the seed and
  inputs needed to replay them. The core is already deterministic with a seeded RNG, so this costs little.
- **M5 then M10: a dev-only "director mode"** that loads a scenario from the URL, hides debug UI and renders in 9:16,
  1:1 or 16:9. A script can then record real-gameplay clips, store screenshots and trailer shots on demand.
  This is the single highest value-for-effort item.
- **M7: review-prompt eligibility rules** in core, as a pure function. **M10: the native in-app review call.**
- **M8: real analytics (Firebase/GA4 or similar) and remote config**, behind interfaces and the same consent flow as ads.
- **M10: share image cards, Android App Links, Play Install Referrer.**
- **Later (after launch, with a backend): referral rewards, friend raid links, player-facing video sharing.**

**Top automations by value for effort** (details in automation-map.md):
1. Clips, screenshots and trailer shots rendered from director mode (free tools, the user approves every post).
2. Weekly review digest with drafted replies (Play Developer API, the user approves every reply).
3. Weekly analytics report against the GDD targets (Firebase/BigQuery sandbox and Play Console reports, read only).
4. Release notes, "What's new" and devlog drafts from the changelog.
5. Store listing assets and localisations drafted per release (the user commits each change).

**Hard rule for everything here:** nothing is posted, sent, replied to, published or paid for without the user's
explicit approval each time. Agents only write drafts; publishing scripts need the user's own confirmation and
credentials the agents can't use.

## Reminder line for `docs/STATUS.md`
"Marketing: `docs/marketing/` is an early, partial run (2026-12-10). Prices, tools, APIs and platform rules
change; redo the full marketing-launch run when the game is close to done (around M9 to M10) and re-check everything in it."
