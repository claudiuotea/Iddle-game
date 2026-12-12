# M5: quick QA and final review (2026-12-12)

M5a (raids), M5b (raid show, drawn Turbo cards) and M5c (Orbit capsule) as one whole. Each step also had its own independent QA; see its plan file.

**Verdict of the `architect`: ready to publish, and a sound base for M6.**

**Quick QA of the whole:** all six eras load; a Turbo card, a raid with a reload in the middle and a capsule flight work in one game; saves of version 6 and 7 load with
everything they had; no console errors.

## Findings

| # | Finding | Result |
|---|---|---|
| 1 | Medium, for M6: `normalizeRaid` limits a raid's `unit` to 0.25% of the era goal. A 2×/3× stake or the revenge bonus put into `unit` would be cut by a reload | M6 note 1 |
| 2 | The message "Your capsule is back!" could cover the raid's alarm chance | Fixed: these messages wait until the raid sheet is closed. "Turbo is ready" can still do it, once per session: M6 |
| 3 | A tab that another tab had replaced could still send the capsule, without saving it | Fixed: refused with the message, as for raids |
| 4 | Unused energy numbers in `constants.ts`, next to the real ones | Deleted. `shields` there is for M6 |
| 5 | GDD and STATUS behind the code in three places | Fixed |

**Don't put an older build online again:** saves of version 8 would get the "please update" screen. Fix forward.

## Notes for M6

1. **Stake and revenge:** keep `raid.unit` as the plain unit. Save the stake and the kind of raid as fields of their own, checked on load, and multiply in one place for the
   view, `raidContents` and `endRaid`. Test a raid at the limit, reloaded in the middle.
2. **Incoming raids** belong inside `returnFromAway`/`creditAway`, before any input. Decide whether a theft also frees time in the deposit (`filledSeconds`).
3. **Return screen:** it only opens after 30 minutes away and with money in the deposit. News of a raid needs its own reason to open it, and must be saved until it was seen.
4. **Damage** as a modifier also lowers raid loot, the capsule's reward, the coin bag and rush orders. Decide whether "normal income" includes it.
5. **Save version 9:** stake, kind of raid, rest timer, shields, damage, raid log. Open raids of version 8 finish under their old terms. Keep the level ids, otherwise an open
   raid is dropped. A shield in a safe needs `raidSafes` and `safeWithin`. The rest timer runs in `advanceGameTime`, like the capsule.
6. **Simulator:** its players raid until the energy is used up, and fast mode waits only for energy. Both need the rest timer before the comparison of 1 or 2 thefts means anything.
