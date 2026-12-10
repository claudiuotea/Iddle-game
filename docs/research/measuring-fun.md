# Measuring fun

Status: proposal (2026-12-10). **Decided by the user:** other people first play the full version (after M10), not a
part of it; until then only the user playtests. Based on search summaries and abstracts, not on full papers.
Retention numbers come from secondary sources and must be re-checked before launch.

## Short answer
Fun can't be calculated, but three signals together show it: what players **do** (come back, stop), what they **say**
(short survey) and what we **see** (watching someone play). The simulator covers none of these; it only finds
pacing that is likely to bore or frustrate.

## What the research says
- **Simulated players can predict quitting in some games.** Aalto University and Rovio predicted pass and quit rates per level
  of Angry Birds Dream Blast with AI players that have skill, persistence and boredom, using data from 95,266 real players.
  It is a level-based puzzle game, so this doesn't carry over directly. <https://arxiv.org/abs/2008.12937>
- **Idle games hold players without challenge.** Suggested reasons: habit (<https://eprints.whiterose.ac.uk/135461>),
  a move from playing to planning (<https://doi.org/10.1145/3173574.3174195>), and feeling competent and free to choose
  (tested in <https://dspace.rpi.edu/items/64643720-6def-468e-a497-754e607c4941>). So ask about progress, choices and
  wanting to return, not about difficulty.
- **Tested questionnaires exist.** The miniPXI has 11 questions, one per aspect of player experience; single questions are
  less reliable than the full 30-question PXI. <https://arxiv.org/abs/2407.19516>

## What successful studios do
- They release to a small audience first and look at **retention**: the share of players back after 1, 7 and 30 days.
- Supercell stops games with clearly bad numbers; in borderline cases the team's own belief in the game counts.
  <https://www.pocketgamer.biz/brawl-stars-was-very-much-on-the-edge/>
- Good first days aren't enough: Squad Busters reportedly had 61% day-1 retention and still failed.
  <https://nextbiggames.com/2026/02/16/squad-busters-failure-lessons-supercell/>
- Testers needed: about 6 to find problems, 12 to compare player types, 100 to measure opinions.
  <https://gamesuserresearch.com/how-many-players-do-i-need-for-a-playtest/>

| Retention, all mobile games (2026, secondary sources) | Day 1 | Day 7 | Day 30 |
|---|---|---|---|
| Typical game | ~22% | ~3.5% | ~0.7% |
| Top 10% | ~40% | ~11-12% | not found |

## Proposal for this game
| Step | When | Who | What we measure |
|---|---|---|---|
| 1 | End of M3 | The user | Bored or stuck moments, with the time |
| 2 | Full version (after M10), before Google's closed test | About 6 people, watched, no help given | Where they hesitate, smile, sigh or stop; do they keep playing when told they may stop? |
| 3 | Google's closed test (12+ testers, 14 days) | Testers | Who returns without a reminder, where they stop, the survey below |
| 4 | Small-country release before the full launch | As many as affordable | Retention on day 1, 7 and 30, quit points, optional ads watched |

**Survey (our own wording, under a minute):** 1. How much did you enjoy it? (1-7) 2. I felt I was making progress. (1-7)
3. My choices mattered. (1-7) 4. I want to come back tomorrow. (1-7) 5. When were you bored or annoyed? (free text)
For a score comparable with other games, use the miniPXI unchanged instead.

**Behaviour to compare with the simulator:** time to each purchase, the last thing done before quitting, time between visits,
share of visits with something to buy. Most events exist since M2; the real provider comes in M8 (with consent).

**Limits:** friends are polite, so trust what they do over what they say. With 12 testers, percentages mean little.
Long play can be habit and not fun, so look at behaviour and the survey together.
