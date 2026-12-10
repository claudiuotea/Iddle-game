# Automation map: recurring marketing tasks after launch

> **Early, partial run, dated 2026-12-10** (written while M1 was being built). Prices, tools, API limits and
> platform rules change often; several below changed during 2025 and 2026. **The full marketing-launch run must be
> done again when the game is close to done (around M9 to M10), re-checking every fact, price, API limit and policy
> in this file.** How often to post, on which channels, and budgets are deliberately left for that run.

## The approval rule, built into the design

Nothing is posted, sent, replied to, published to a store or paid for without the user's explicit approval **each time**.
To make that hold even if an agent misbehaves:

1. **Agents only write drafts** into an outbox folder (suggested: `marketing/outbox/<date>-<channel>-<slug>.md`, each
   with `status: draft`). Generated media goes to `marketing/media/`. (Suggested paths, not created; outside `docs/`
   because they are working files.)
2. **The user approves** by reading the draft and changing it to `status: approved` (or editing it first).
3. **Publishing is a separate one-click script the user runs**, which only reads `approved` items, shows each one and
   asks "Publish? y/N" in the terminal. It records `status: published` with the link.
4. **Agents never get publishing credentials.** Tokens for posting, replying or ad accounts live where agents can't
   read them (for example the OS keyring, or a file outside the repo), and the agents' permission settings deny
   running the publish scripts. Read-only credentials (reviews, analytics) are separate keys with read-only scopes.
   (A proposal; the user decides permission settings.)

Where a platform has its own draft step (TikTok "upload to inbox", Play Console "save draft", App Store Connect
"prepare for submission"), using it is a natural second approval step.

## Map

Effort: **S** under 1 day to set up, **M** 1 to 3 days, **L** more. Cost is for the tools, at 2026-12-10, not ad spend.
"Agent" refers to proposed-agents.md.

| # | Recurring task | How it can be automated | Tools / APIs | Cost | Setup effort | Human step that stays | Agent |
|---|---|---|---|---|---|---|---|
| T1 | Short gameplay clips (Shorts, TikTok, Reels) | Director mode (in-game F4) renders highlight replays (F3) at 9:16; script records, trims, adds captions and end card | Playwright + Chrome, ffmpeg, Phaser in dev mode | Free | M (after F3, F4 exist) | Pick which clips to use; approve caption text | A1 clip-maker |
| T2 | Posting clips and posts | Draft queue + user-run publish script, or a scheduler | Manual upload from phone (simplest); or Postiz self-hosted (open source, AGPL) / a paid scheduler; platform APIs below | Free to low | S (manual) to M (scheduler) | Approve and publish each post | A2 post-drafter |
| T3 | Weekly devlog, patch notes, Play "What's new", Discord announcements | Draft from the player changelog (F9), git log and STATUS.md | Agent reads repo; `fastlane supply` or Play Developer API `edits` can upload release notes | Free | S | Approve text; user commits store edits | A2 post-drafter |
| T4 | Reddit | **Draft only, post by hand.** Agent checks each subreddit's self-promotion rules and the posting history ratio before suggesting a post | No API posting (see facts) | Free | S | User posts and answers comments personally | A2 post-drafter |
| T5 | Discord community | Announcements via a channel webhook fired by the publish script; built-in Discord AutoMod for spam; agent drafts FAQ answers and a weekly "what players said" summary from an exported channel log | Discord webhooks, AutoMod (built in) | Free | S | Approve each announcement; moderation decisions (bans, warnings) stay human | A6 community-assistant |
| T6 | Store reviews: read, sort, reply | Daily fetch via Play Developer API (`reviews.list`, only reviews created or edited in the last 7 days, so fetch at least weekly and keep a local archive); App Store Connect API for iOS later. Agent tags each (bug, balance, raids, ads, praise), drafts replies, files bugs | Google Play Developer API (Reply to Reviews), App Store Connect API (`customerReviews`, `customerReviewResponses`) | Free | M | Approve each reply; user-run script posts it | A3 review-responder |
| T7 | Weekly analytics report | Script pulls last week's numbers; agent compares with GDD targets and the simulator, flags drops and anomalies | Firebase Analytics to BigQuery (free sandbox limits), or GameAnalytics dashboards/export; Play Console bulk reports in Cloud Storage (installs, ratings as monthly CSVs, UTF-16); Play Developer Reporting API (crash/ANR vitals) | Free at this scale (check BigQuery sandbox limits) | M | Decisions (change balance, run an experiment) | A4 analytics-reporter |
| T8 | Store listing: screenshots, localisations, experiments | Director mode renders screenshots per language and size each release; agent drafts localised text and proposes store listing experiments with a hypothesis | Playwright, Play Developer API `edits` (or `fastlane supply`), Play Console store listing experiments (UI) | Free | M | Native-speaker check of translations (or accept risk); user starts experiments and commits listing changes | A5 store-listing-assistant |
| T9 | Events and Play "promotional content" | Agent drafts event cards (tagline, image, dates) when a remote-config event is planned | Play Console UI (no API found in this run) | Free | S | User submits (up to 60 days ahead, up to 4 days approval) | A5 store-listing-assistant |
| T10 | Creators and press | Agent researches creators who cover idle or tycoon games (public info only), drafts short personal emails and a press kit; press kit built from repo docs and director-mode media | Web search, a static press-kit page (GitHub Pages / Cloudflare Pages on the F8 domain, from a separate public repo) | Free (domain cost in F8) | M | User sends every email personally; any payment or deal is the user's decision; disclosure rules | A7 creator-scout |
| T11 | Competitor and keyword watch | Monthly: agent searches the stores for the game's keywords, notes rank and competitor changes | Manual search by agent (free) or paid ASO tools (prices for the full run) | Free (manual) | S | None (report only) | A5 store-listing-assistant |
| T12 | Feedback triage across channels | Weekly merge of reviews, Discord summary and Reddit comments (pasted or exported) into one list of bugs and requests for the main session | Files from T5, T6 | Free | S | User decides what becomes work | A3 / A6 |

## Top automations by value for effort

My ranking ([Opinion]); "value" assumes a one-person team where video content and replies are the biggest time sinks.

1. **T1 clips from director mode.** Highest value: short video is the main free channel for casual games, and this turns
   a weekly multi-hour job into a command. Depends on F3 + F4 being built in M5/M10.
2. **T6 review digest and drafted replies.** Cheap, free API, every reply is user-approved; reviews are also the best
   bug source after launch.
3. **T7 weekly analytics report.** Free at this scale; turns the GDD §14 targets into a weekly pass/fail list.
4. **T3 release notes and devlog drafts from the changelog.** Very cheap once F9 is a habit.
5. **T8 screenshots and localisations per release.** Saves a full afternoon each time the UI changes.
6. T5 Discord webhooks, T9, T10, T11, T12: useful, smaller wins.
7. T2 via a scheduler only if manual posting becomes a real burden; manual upload from the phone is fine at first and
   keeps the approval step obvious.

## Platform facts that shape the map (checked 2026-12-10)

- **YouTube Data API uploads:** Google's 2020 rule restricted videos uploaded from **unverified** API projects
  (created after 2020-07-28) to private until the project passes a compliance audit. One third-party blog claims this was
  lifted in November 2026, but Google's revision history page (latest entry 2026-06-01) and the `videos.insert`
  page I read do not confirm it. Default quota: 100 uploads per day. **Treat API upload as uncertain; manual upload
  works.** [Official + conflicting third-party claim]
- **TikTok Content Posting API:** content posted by **unaudited** clients is private-only (and limited to 5 users per
  24 h); an audit is needed for public posts. The separate "upload to inbox" path sends a **draft** to the creator's
  TikTok inbox to finish in the app, a good fit for the approval rule; whether unaudited inbox uploads are restricted
  was not confirmed. [Official docs + secondary sources]
- **Instagram Graph API:** needs a professional (business/creator) account; 50 API-published posts per rolling 24 h
  (one mirrored doc says 100). [Official, 2026]
- **Reddit:** since November 2025, new API apps need manual approval under the "Responsible Builder Policy"; reports
  of many rejections. Self-promotion rules differ per subreddit. **Plan: no API, the user posts by hand.**
  [Secondary reports of an official announcement; Reddit's policy text not read in this run]
- **Google Play Developer API, reviews:** only reviews created or modified in the last week can be fetched; older ones
  via CSV export. Production track only, reviews without text are not returned. Replies up to 350 characters. Quotas
  200 GET/hour, 2,000 POST/day. Google discourages automated replies. [Official]
- **App Store Connect API:** create or replace a response with `POST /v1/customerReviewResponses`; one response per
  review; can take up to 24 h to appear. Apple 5.6.1: responses must be respectful, no personal information, spam or
  marketing. [Official]
- **Play Console reports in Cloud Storage:** daily-updated monthly CSV files (installs, ratings and more), readable with
  a read-only service account; CSVs are UTF-16. [Official]
- **Postiz:** open source (AGPL-3.0), free to self-host with API and webhooks; whether it has a formal approval workflow
  is unclear (third-party sources disagree). Self-hosting needs your own approvals from each platform (for example
  TikTok). [Official repo + third-party]
- **Creator disclosure:** US FTC Endorsement Guides (revised 2023): clear labels such as "ad" or "sponsored", not
  hidden in a profile or behind "more". EU: Commission's Influencer Legal Hub and the CPC network's five disclosure
  principles; national rules vary. Any free key or payment to a creator is a material connection that must be
  disclosed. [Official]

## What stays with the user, always

- Every publish, post, reply, email or DM, and every store listing commit.
- Every payment: ads, creators, tools, subscriptions.
- Personal community presence (answering comments, Reddit, Discord conversations). Automating this would break
  community rules and feel fake.
- Which numbers count as a success and which experiment to run next.

## Sources (read 2026-12-10)

- YouTube `videos.insert`: https://developers.google.com/youtube/v3/docs/videos/insert ; revision history: https://developers.google.com/youtube/terms/revision-history ; audits: https://developers.google.com/youtube/v3/guides/quota_and_compliance_audits
- Third-party claim of the YouTube change (unconfirmed): https://singhamandeep.com/youtube-api-key-vs-oauth-2-verification/
- TikTok Content Posting API: https://developers.tiktok.com/doc/content-posting-api-get-started ; https://developers.tiktok.com/doc/content-sharing-guidelines
- Instagram content publishing: https://developers.facebook.com/docs/instagram-platform/content-publishing/
- Reddit Responsible Builder Policy (secondary): https://docs.n8n.io/integrations/builtin/credentials/reddit.md
- Google Play Reply to Reviews: https://developers.google.com/android-publisher/reply-to-reviews
- App Store Connect customer review responses: https://developer.apple.com/documentation/appstoreconnectapi/customer-review-responses
- Play Console reports: https://support.google.com/googleplay/android-developer/answer/6135870
- Firebase pricing: https://firebase.google.com/pricing
- Postiz: https://github.com/gitroomhq/postiz-app
- FTC influencers: https://www.ftc.gov/business-guidance/resources/disclosures-101-social-media-influencers ; EU Influencer Legal Hub: https://commission.europa.eu/influencer-legal-hub_en
- Play promotional content: https://support.google.com/googleplay/android-developer/answer/12929944
- Discord webhooks and AutoMod: not re-read in this run; check https://discord.com/developers/docs/resources/webhook in the full run.
