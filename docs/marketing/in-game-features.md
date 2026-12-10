# In-game features for marketing automation

> **Early, partial run, dated 2026-12-10** (written while M1 was being built). Prices, tools, APIs and platform
> rules change often. **The full marketing-launch run must be done again when the game is close to done (around M9
> to M10), re-checking every fact, price, API limit and policy in this file.** Each feature still goes through
> the normal pipeline: the architect plans it into a milestone and the user approves the plan. Nothing here changes
> code, `src/content/`, `docs/ui/` or `docs/monetization/`.

## How to read this

- **Evidence labels:** **[Official]** = platform docs or policy text. **[Vendor]** = a company selling the thing
  (treat as a claim). **[Community]** = forum or developer reports. **[Opinion]** = my judgement.
- **Effort** is my rough estimate for implementer plus checks: **S** under 1 day, **M** 1 to 3 days, **L** more
  than 3 days. It assumes the feature is designed in at the milestone named; retrofitting usually costs more.
- **Milestones** follow `docs/GDD.md` §15. Several native items (review dialog, sharing, deep links) need the
  Capacitor Android build, which arrives in M10, so the logic is planned earlier and the native call is wired in M10.

## Summary table

| # | Feature | Milestone | Effort | Value | Priority |
|---|---|---|---|---|---|
| F1 | Analytics event interface (no-op sink), simulator emits the same events | M2 to M5 (interface), M8 (real SDK) | S then M | High | Do |
| F2 | Remote config interface over `src/content/` defaults | M8 (GDD already says "later") | M | High | Do |
| F3 | Highlight log: replayable records of big moments | M4 (era change), M5 (raids, revenge) | S | High | Do |
| F4 | Director mode (dev-only): scenario URLs, clean UI, 9:16 / 1:1 / 16:9 | M5 (raids), M10 (all scenes, art) | M | Very high | Do |
| F5 | Store-review prompt at happy moments | M7 (rules), M10 (native call) | S + S | High | Do |
| F6 | Share image card (era change, jackpot, revenge) | M10 | M | Medium | Do, small |
| F7 | Install source: Play Install Referrer + UTM links | M10 | S | Medium | Do |
| F8 | Deep links (Android App Links; iOS Universal Links later) | M10 | S to M | Medium | Do, small |
| F9 | Changelog line per milestone (player-facing) | From M2, process only | S | Medium | Do |
| F10 | Player-facing video clip sharing | Later | L | Uncertain | Wait for data |
| F11 | Referral / invite rewards | Later (needs backend) | L | Low to medium | Wait |
| F12 | Friend raid / revenge links | Later (real players) | L | Medium | Wait |

---

## F1. Analytics events for marketing

**What.** A small `Analytics` interface (like the ads and purchases interfaces in GDD §13) with `track(event, params)`.
In development it writes to a no-op or console sink. In M8 a real provider is plugged in. The **simulator emits the
same events** for simulated players.

**Events (starting list, to be agreed with the architect and monetization agent):**
- Funnel: `first_open`, `tutorial_step` (n), `first_tap`, `first_mechanic`, `line_unlocked`, `era_changed` (era, minutes played).
- Raids (M5, M6): `raid_started` (risk), `raid_result` (loot in U, alarm yes/no), `revenge_taken`, `raided_while_away` (blocked by shield or not), `repair_done`.
- Daily systems (M7): `login_day_claimed`, `mission_completed`, `turbo_filled`.
- Monetization (M8, owned by the monetization agent): ad offer shown or accepted, purchase.
- Marketing: `review_prompt_requested` (which moment), `share_opened` / `share_completed` (which card), `deep_link_opened` (campaign), `install_referrer` (utm source, medium, campaign; once per install).
- Session: `session_start` with days since install (retention can then be computed from raw events too).

**Why it helps.**
- Retention on day 1, 7 and 30 and the funnel are what decide whether paid ads ever make sense, and the full run
  will set thresholds on them. GDD §14 step 7 already plans to "adjust the simulator's player model" with real
  analytics; using the same event names in the game and the simulator makes that comparison a script instead of
  a project. [Opinion, based on GDD §14]
- The weekly analytics agent (proposed-agents.md, A4) needs these events to report anything beyond installs.

**Effort.** Interface plus no-op sink: **S** if added early (one call per action). The real SDK (Firebase Analytics
via `@capacitor-firebase/analytics`, or GameAnalytics): **M** in M8, together with the consent screen that AdMob
needs anyway.

**Milestone.** Interface in **M2** (first "return to the game" moment) or at the latest **M5**. Real provider in **M8**.

**Rules and notes.**
- Firebase lists Analytics as a no-cost product; BigQuery export works within the free BigQuery sandbox limits on
  the Spark plan. [Official, Firebase pricing page, read 2026-12-10]
- GameAnalytics shows funnels, cohorts and retention as free; paid tier prices differ between sources ($29 to $49/month
  quoted by third parties). [Official page for features, third-party for prices]
- Consent: in the EU, analytics and ads need consent handling. Plan one consent flow in M8 for both. Google Play's
  Data safety form must list what is collected. (Not re-checked in detail in this run.)
- `src/core/` must stay free of browser code: the interface lives in core as a type, the implementation in `game/`.

## F2. Remote config

**What.** Economy values and feature switches are read through a `ConfigProvider` whose defaults are the files in
`src/content/`, with overrides fetched at start. GDD §13 already plans this "later".

**Why it helps marketing.** In-game experiments without an app update: review-prompt timing (F5), share-card wording
(F6), which moments count as "happy". Also lets a live event be switched on when a store "promotional content" event
runs. (Store listing experiments themselves are run in Play Console and need no game code.)

**Effort.** **M**, mainly making sure every tunable is read through the provider and that a bad remote value can't
break a save (exploit-hunter should test this).

**Milestone.** **M8** (with the other external services).

**Rules and notes.**
- Firebase Remote Config moved to usage-based pricing on 2026-09-01. The Spark (no-cost) plan covers up to 100,000
  fetches per day; A/B Testing integration stays included at no extra cost. [Official, read 2026-12-10]
- Remote-config values that change **odds** shown to players (GDD §8.2, §12.3) must keep the on-screen odds in sync.
  Apple 3.1.1 requires disclosing odds for randomised items bought with money. [Official]

## F3. Highlight log (replayable big moments)

**What.** When a big moment happens, the game stores a small record that is enough to replay it exactly: the RNG seed,
the relevant part of the state, and the player's inputs. Moments:
- era change (M4),
- Reckless raid with a jackpot, a near-miss with an alarm, revenge with big loot (M5),
- "Rex stole $12K, then you took it back" (M6 return screen + revenge),
- first time filling the Turbo meter and picking a rare shield card (M7).

Keep the last ~20 records locally. A threshold decides what counts as "big" (for example loot over 60U).

**Why it helps.**
- The core already runs `tick(state, dt)` with a seeded RNG and no rendering (GDD §13), so a recorded moment can be
  re-rendered later at any resolution and aspect ratio. This is what makes F4 (director mode) and the clip agent
  possible, and the same record can later feed player-facing sharing (F6, F10).
- It also helps QA and the exploit-hunter reproduce odd raid outcomes. [Opinion]

**Effort.** **S** if raid results are designed to include seed and picks from the start in M5; **M** to retrofit.

**Milestone.** **M4** (era change) and **M5** (raids, revenge).

**Rules and notes.** The highlight log must not be loadable as a save (no new save-editing route). Replays use copies
of the state and never change the real save. (Exploit-hunter check.)

## F4. Director mode (dev-only capture mode)

**What.** A development-only way to open the game straight into a scene, for example
`?director=raid-jackpot&seed=123&aspect=9x16&hud=clean`, with:
- scenarios built from highlight records (F3) or from hand-written presets (fresh garage, late Galaxy base, full deposit),
- a clean mode (no debug text, no dev buttons), and optionally a scripted tap pattern,
- fixed aspect ratios: **9:16** (Shorts, TikTok, Reels), **1:1**, **16:9** (store video, YouTube),
- fixed frame timing so recordings are smooth on any computer.

A script (Playwright driving Chrome plus ffmpeg, both free) then records clips and takes store screenshots at the
sizes the stores need, in every supported language. The clip agent (A1) runs that script.

**Why it helps.**
- Short video is where idle games are marketed, and the user is one person. Recording the game by hand every week is
  the most time-consuming recurring task; this makes it one command. [Opinion]
- Footage is **real gameplay**, which keeps clips and future ads honest. Misleading ads are a policy risk on every
  ad network and store; recorded real gameplay avoids it. [Opinion; ad policy details to re-check in the full run]
- Store screenshots must be redone whenever art or UI changes; generating them removes that chore. [Opinion]
- Doing it on the computer avoids on-device video encoding, which has known problems (see F10).

**Effort.** **M**: a URL-parameter scene loader in M5 for raids, extended to all scenes and the final art in M10.

**Milestone.** **M5** (raid scenes), **M10** (all scenes, art, store sizes).

**Rules and notes.** Must not ship as a player-usable cheat: either strip it from release builds or only enable it in
dev builds. Exploit-hunter check. Question for the user: dev builds only, or a hidden flag in release builds too?

## F5. Store-review prompt at happy moments

**What.** The game asks the platform to show its native rating dialog right after a good moment, only for players who
have played enough, and rarely.

**Suggested rules (logic as a pure function in core, M7; tune with remote config later):**
- Eligible from the 3rd day of play and at least ~8 sessions (to tune).
- Trigger moments: just after an era change, a revenge win, or a jackpot (from F3's "big moment" detection).
- Never after a raid loss, alarm, damage, failed purchase, or ad; never at app start; never mid-minigame.
- At most once per ~4 months per player from our side, and never after the player has been asked twice (our own
  cap, because the platforms do not say whether the dialog appeared).

**Why it helps.**
- Babbel (a language app, not a game): prompt after finishing a lesson raised rating volume by 64% and daily average
  rating by 0.11 stars in a 19-day before/after comparison. [Official Google case study, non-game]
- CyberAgent (IDOLY PRIDE, a game): prompted at moments of high satisfaction and kept an average rating above 4.0 for a
  year; no before/after numbers published. [Official Google case study]
- Evidence for games specifically is thin; direction is consistent. [Opinion]

**Effort.** **S** (rules in M7) + **S** (native call in M10, e.g. `@capacitor-community/in-app-review`; check the
version matches the Capacitor version used in M10).

**Milestone.** **M7** (rules; daily systems give session and day counts), **M10** (native call).

**Platform rules (must keep):**
- **Google Play:** don't ask "Do you like the game?" or "Would you give 5 stars?" before the dialog; don't trigger it
  from a button (the quota may hide it); there is a time-bound quota (for example, more than once in less than a
  month may not show); the API does not tell you whether it was shown. [Official, Android In-App Review docs]
- **Google Play policy:** "Don't offer rewards or incentives for ratings or reviews"; no forced or deceptive pop-ups.
  [Official, Ratings, Reviews and Installs policy]
- **Apple:** use the provided API, custom review prompts are not allowed (5.6.1); apps must not force rating or review
  to access content (3.2.2(x)). The system shows the prompt at most 3 times per 365 days. [Official, guidelines
  last updated 2026-10-16; StoreKit docs]
- So: **no reward, no gating, no pre-question filter, no "Rate us" button that calls the API.** A plain "Rate the game"
  link in Settings that opens the store page is fine.

## F6. Share image card

**What.** After an era change, a jackpot or a revenge win, a small "Share" button creates an image card
("Garage to Galaxy: I cracked a $1.2M jackpot!" with the base art and the store link) and opens the phone's share sheet.

**Why it helps.**
- Vendor data on replay sharing (Everyplay, Megacool, mostly 2014 to 2019) reports sharing driving up to 7.5% of
  daily installs in some games, and that over 60% of sharing goes through messaging apps rather than social feeds.
  [Vendor claims, old, self-selected]
- Expect a small effect for an idle game; the point is a cheap, always-on channel. Measure with F1 (`share_completed`)
  and F7 (UTM on the shared link). [Opinion]

**Effort.** **M** in M10 (card rendering from the Phaser canvas plus `@capacitor/share`, which supports `files` on
Android and iOS; Android needs files in the cache folder or declared in `file_paths.xml`). [Official, Capacitor docs]

**Milestone.** **M10** (needs art and the native build). The button placement goes through the ui-designer.

**Rules and notes.**
- No reward for sharing at launch. Rewarding "post to social networks" is not banned for games in Apple's text (only
  for crypto apps, 3.1.5(v)), but rewards for store actions are, and a no-reward share keeps it simple. [Official; Opinion]
- Card text must be true (the actual amount from the highlight record).

## F7. Install source (Play Install Referrer + UTM links)

**What.** On first start, the Android build reads the Play Install Referrer once and sends `install_referrer`
(utm_source, utm_medium, utm_campaign) to analytics. All links the user posts (Reddit, Discord, YouTube description,
share cards) use Play links with UTM tags.

**Why it helps.** Without it, "which channel brought players" is guesswork. The API gives the referrer URL and
timestamps for 90 days after install. A paid attribution service (MMP) is only needed if paid ads start; that is a
decision for the full run. [Official, Play Install Referrer docs]

**Effort.** **S** in M10 (a small native plugin or community plugin; check availability then).

**Milestone.** **M10**.

**Notes.** Play Console also shows acquisition by source for store listing visitors without any code; F7 adds the
link to in-game behaviour (retention by source).

## F8. Deep links

**What.** Android App Links on a domain the user owns (for example `https://<domain>/play?c=reddit-devlog`), opening
the game if installed and the Play page otherwise. Later: iOS Universal Links, and links into a specific screen
(event, revenge).

**Why it helps.** One link format for every channel, campaign tags carried through (with F7), and the basis for
friend raid links (F12) and referrals (F11).

**Facts.**
- **Firebase Dynamic Links shut down on 2025-08-25.** Google offered no direct replacement and points to App Links
  and Universal Links. Deferred deep linking (keeping the link's context through an install) needs a paid service
  (Branch, AppsFlyer, Airbridge and others) or your own matching. [Official FAQ + vendor blogs]
- On Android, Play Install Referrer (F7) covers the "which campaign" part of deferred linking for free. [Opinion]

**Effort.** **S to M** in M10 (domain, `assetlinks.json`, intent filter, route handling). Cost: a domain, roughly
€10 to €20 a year (rough, not checked in this run). The same domain can host a press kit and privacy policy.

**Milestone.** **M10**.

## F9. Player-facing changelog line per milestone (process)

**What.** When a milestone is merged, one or two plain-language lines ("Raids are here: crack safes, take revenge")
go into a changelog file. Not game code; a docs habit the main session can add to the milestone checklist.

**Why it helps.** Release notes, Play "What's new", devlog posts and Discord announcements can all be drafted from it
automatically (agent A2). Starting during development also gives material for a "making of" devlog at launch. [Opinion]

**Effort.** **S**, from M2 on. Suggested place: `docs/marketing/changelog-player.md` or a section in `docs/STATUS.md`
(user's choice).

## F10. Player-facing video clip sharing (later)

**What.** Record the last few seconds of a big moment on the phone and share it as a video.

**Why wait.**
- Recording a canvas with `canvas.captureStream()` + `MediaRecorder` is the obvious web route, but Chrome on Android has
  had failures encoding large canvases (for example 1280x720), Safari has produced blank videos in reports, and output
  is mostly WebM rather than MP4. These are reports, not confirmed for Android WebView, but they make this risky.
  [Community, partly old]
- F3 + F4 already give clips for the game's own channels; F6 gives player sharing cheaply.
- Decide after launch, from `share_completed` data.

**Effort.** **L**. **Milestone:** Later.

## F11. Referral / invite rewards (later)

**What.** A player invites a friend; when the friend installs and reaches, say, the Workshop, the inviter gets a
small reward.

**Why wait.**
- To stop abuse (one person, two phones) invites must be checked on a server; the game has no backend until "real
  players later". [Opinion; exploit-hunter territory]
- Evidence for referral programs in idle games is thin. [Opinion]

**Platform rules (to re-check before building):**
- **Apple:** Apple App Review has told developers that rewarding the **inviter** is acceptable but the **invited**
  person should get no reward for downloading or registering; unlocking features through referral codes was rejected
  in one case. This is from developer-forum reports of App Review replies, not guideline text. 5.6.3 forbids
  manipulating "charts, search, reviews, or referrals". [Community reports of official replies; Official 5.6.3]
- **Google Play:** no specific referral rule was found. The ratings/installs policy forbids manipulating install counts
  and incentivised installs; the 2017 explanation says incentivised installs are filtered from charts. The gamified
  loyalty policy says game rewards must not be "awarded or exponentiated by game performance or chance-based
  outcomes" and needs public rules, if the programme counts as one. [Official, partly 2017]
- Safe shape if built: inviter-only, flat (non-random) cosmetic or small energy reward, capped, published rules,
  no reward tied to reviews or ratings.

**Effort.** **L** (backend). **Milestone:** Later, with the real-players backend.

## F12. Friend raid / revenge links (later)

**What.** When real players arrive, "Raid me if you can" or "Take revenge on your friend" links that open the game on
that player's base (via F8).

**Why.** Turns the raid layer into word of mouth: the social hook an idle game otherwise lacks. [Opinion]

**Effort.** **L** (needs the real-players backend). **Milestone:** Later.

---

## Related, outside marketing's scope (flag only)

- **Local notifications** ("Your deposit is full", "Revenge expires in 2 h") are retention, not marketing; flag for the
  architect around M7/M10. Apple 4.5.4: push for promotions or marketing needs explicit opt-in and an opt-out.
  [Official]
- **Play Console "promotional content" (LiveOps cards):** all games are eligible; events can be submitted up to 60 days
  ahead and take up to 4 days to approve; content must be new (not evergreen). No game code needed, but in-game events
  (switched by F2) make it usable. [Official help pages, not dated]

## Sources (read 2026-12-10)

- Google Play In-App Review API: https://developer.android.com/guide/playcore/in-app-review
- Google Play policy, ratings, reviews and installs: https://support.google.com/googleplay/android-developer/answer/9898684
- Google Play 2017 incentivised installs post: https://android-developers.googleblog.com/2017/06/google-plays-policy-on-incentivized.html
- Google Play gamified loyalty programs: https://support.google.com/googleplay/android-developer/answer/9877032
- Apple App Review Guidelines (last updated 2026-10-16): https://developer.apple.com/app-store/review/guidelines/
- Apple, requesting App Store reviews (3 per 365 days): https://developer.apple.com/documentation/storekit/requesting-app-store-reviews
- Apple forum, referral rewards and 3.2.2: https://developer.apple.com/forums/thread/108548 , https://developer.apple.com/forums/thread/674832
- Babbel case study: https://play.google.com/console/about/babbel-casestudy/
- CyberAgent case study: https://play.google.com/console/about/cyberagent-casestudy/
- Firebase Dynamic Links FAQ: https://firebase.google.com/support/dynamic-links-faq
- Branch on FDL shutdown (vendor): https://branch.io/resources/blog/firebase-dynamic-links-shutting-down
- Play Install Referrer: https://developer.android.com/google/play/installreferrer
- Firebase pricing: https://firebase.google.com/pricing ; Remote Config pricing: https://firebase.google.com/docs/remote-config/pricing
- GameAnalytics pricing: https://www.gameanalytics.com/pricing
- Capacitor plugins: https://capacitorjs.com/docs/apis/share ; https://github.com/capacitor-community/in-app-review ; https://capawesome.io/plugins/firebase/remote-config/
- Canvas recording issues: https://paul.kinlan.me/chrome-bug-897727mediarecorder-using-canvas-capturestreamfails-for-large-canvas-elements-on-android/ ; https://bugs.webkit.org/show_bug.cgi?id=229611 ; https://developer.mozilla.org/en-US/docs/Web/API/MediaStream_Recording_API
- Replay sharing (vendor, old): https://www.pocketgamer.biz/click-to-play-video-sharing-generating-up-to-75-of-daily-installs-for-everyplay-games/ ; https://megacool.medal.tv/blog/the-future-of-sharing-for-mobile-games/
- Play promotional content: https://support.google.com/googleplay/android-developer/answer/12929944
