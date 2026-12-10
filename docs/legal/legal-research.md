# Legal and store-policy research

**Researched:** 10 December 2026. **For:** the game's owner, who makes every decision here.

> **This is research, not legal or tax advice.** It was prepared by an AI agent from public pages. Items marked
> **[Lawyer]** or **[Accountant]** need a professional before you rely on them. Laws and store rules change: see
> [when to re-check](#8-sources-and-when-to-re-check-them).

**How sure is each claim?**

- **Confirmed**: read at the official or original source.
- **Reported**: from a law firm, news site, search extract or other secondary source; not read at the original.
- **Uncertain**: not found, unclear, or my own interpretation.
- **PROPOSAL** means it is *not law yet* and may change or fail.

Unless another date is given, pages were read on 10 December 2026.

**Contents:** [1 Summary](#1-one-page-summary) · [2 Design changes](#2-design-changes-to-consider) ·
[3 Publishing from Romania](#3-how-to-publish-from-romania) · [4 Rollout by country](#4-rollout-by-country) ·
[5 Details](#5-details-per-topic) · [6 Checklist](#6-checklist-before-launch) ·
[7 Questions for professionals](#7-questions-for-a-lawyer-or-accountant) ·
[8 Sources](#8-sources-and-when-to-re-check-them)

---

## 1. One-page summary

**The game can be launched legally by one person. Most of the risk comes from one choice: selling energy.** Raids give
random prizes and cost energy. If energy can be bought, a player can pay, indirectly, for a random prize. Many
regulators describe loot boxes in exactly those words. If energy is only *earned* (time, play, ads), most loot box rules
no longer fit the game, and it still has plenty to sell.

The GDD disagrees with itself here: §12.3 says "no paid random rewards in version 1", but the bundles and the starter
pack contain energy, and §8 notes that energy can be bought.

| Topic | Risk for this design | What to do | When | Cost or effort |
|---|---|---|---|---|
| Buyable energy spent on random raids | **High** | Don't sell energy in version 1 (§2.1) | Decide before M5; build in M8 | Small now, large after launch |
| Age rating (PEGI and others) | **High** with buyable energy (probably PEGI 16), **medium** without (probably PEGI 12) | Answer the questionnaire honestly; choose the design knowing the result | M5–M8; form before launch | Free |
| Running without a registered business | **High** once money comes in | Register before the first ad or purchase that earns money (§3) | Before ads go live | Small for a PFA |
| Home address becoming public | **High** (certain, if you earn money from home) | Choose the account and address on purpose (§3.4) | Before opening the Play account | Office address: yearly fee |
| Children playing, cartoon look | **Medium** | Target 13+ or older, no child-style store art, limited data and ads for minors | M8, M10 | Small to medium |
| Consent for ads and analytics | **Medium** (strict, but well known) | One consent message; analytics off until "yes" in Europe | Ad test after M3; M8 | Free tool, some work |
| 48 h starter pack | **Medium** | Make the limit true, or drop the countdown (§2.2) | M8 | Small |
| Raids, streaks and lost income while away | **Medium**, growing with new EU proposals | Add off switches; softer losses (§2.3, §2.4) | M6, M7 | Small to medium |
| Rewarded ads that lead to random prizes | **Medium** | Show every possible result and its chance before the ad | M5, M8 | Small |
| Launching in too many countries at once | **Medium** | Launch in stages (§4) | Before launch | None |
| Copying another game's look or text | **Low** if the art and words stay original | Keep records; no tracing or cloned screens | Always | Small |
| Open-source notices missing in the app | **Low**, but real today | Licences screen or file | M10 | A few hours |
| Gambling law in Romania | **Low** | Never let prizes be sold, traded or cashed out | Always | None |
| Patents | **Low** for a small game | Watch only; respond through a lawyer | After launch | None now |
| Real players, names, chat | **Not a risk yet; high with free text** | Generated names, no chat | Before the backend | Design choice |
| EU Cyber Resilience Act (software security) | **Medium**, easy to miss | Plan a security contact, updates and a technical file | M10; full duties from 11 Dec 2027 | Medium |

---

## 2. Design changes to consider

The owner decides each of these. "Recommendation" is mine.

### 2.1 Energy and random raids (the important one)

| Option | Pros | Cons |
|---|---|---|
| **A. Energy is never sold**, alone, in bundles or in the starter pack. It comes from time, play, missions and ads. | No direct payment for a chance. Best chance of avoiding PEGI 16 and the loot box rules of Brazil, Belgium, Korea and Australia. Same build everywhere. Simple to explain. | Loses one thing to sell. |
| **B. Two balances**: bought energy works only on a raid with a fixed, visible reward. | Keeps a sale. | Two kinds of energy confuse players; more code and tests. Some rules look at whether the balances are truly separate. |
| **C. Show the contents before paying** for any raid reached with bought energy. | The buyer knows what they get. | Removes the tension of picking safes. |
| **D. Keep selling energy** and follow every rule. | Most direct income. | Probably PEGI 16; switched off for Brazil and perhaps Belgium; odds at every purchase; an off switch; redesign if the EU proposal passes. |

**Recommendation: A for version 1.** Sell items with known content: permanent 2×/3× boosts, the ad-free pass, shields.
A remote setting per country can switch sales on later. Switching on is easy; taking away something people paid for is not.

**Related details, whichever option you choose**

- **The ad-free pass is a side door.** It gives ad rewards without ads, including energy, so paying gives energy.
  *Options:* (1) leave energy out of the pass; (2) keep it with the same daily limit of 3. Option 1 is clean; option 2 is
  nicer for buyers but is a grey area. **Recommendation: 1**, unless a lawyer approves 2.
- **Show odds on every screen that leads to a raid**: risk choice, "watch an ad for energy", and, if energy is ever sold,
  the purchase screen.
- **Don't fake near-misses.** Contents must be set before the player picks. Keep the odds with the config version, so you
  can show which odds applied on a date.
- **Avoid casino pictures and words**: no slot reels, chips, "jackpot" or "bet".
- **Never let loot have value outside the game**: no trading, selling, gifting or cash prizes.

### 2.2 The 48-hour starter pack

| Option | Pros | Cons |
|---|---|---|
| A. Permanent offer, no countdown | Nothing can be misleading; removes one PEGI 12 reason | Probably fewer fast sales |
| B. True 48 h limit: real end time shown, never offered again on the same terms | Legal if true | PEGI 12 reason; must be really true, also after reinstalling |
| C. Countdown that comes back | None worth having | False urgency: already banned in the EU |

**Recommendation: A.** If you keep the limit, choose B and test it like a rule, not like decoration. Remove the energy
from the pack (§2.1). Show the normal currency price and never a made-up "was" price.

### 2.3 Losing things while away (raids on you, full deposit)

PEGI gives 12 when players are punished for not coming back in time (**Confirmed**, §5.1). Bots taking 30–50% of the
deposit and damaging a business while you are away look like that.

| Option | Pros | Cons |
|---|---|---|
| A. Keep as designed | Real tension, reason to buy shields | PEGI 12 reason; the clearest "penalty" under both EU proposals |
| B. Keep it, plus an "away raids" off switch that also removes revenge rewards | Ready for the proposed EU rule; fair choice | One more setting to balance |
| C. Bots only reduce a *bonus*, never income already earned | Softest | Weaker defence game |

**Recommendation: B in M6**, with clear words on the first raid. Don't sell shields with fear ("You will lose everything!").

### 2.4 Daily login and missions

Daily quests and login streaks give at least PEGI 7, and 12 if missing a day costs the player something.

- **Options:** (1) the 7-day calendar waits for you (a missed day doesn't reset it); (2) it resets.
- **Recommendation: (1).** Kinder, safer, and no extra code worth speaking of. Make the day-7 free raid show its odds.

### 2.5 Notifications

Ask for permission only after explaining the benefit, allow each type to be switched off, and don't send false alarms.
**Recommendation:** default to off until the player says yes (Android 13+ already requires permission), and only send
things that really happened.

### 2.6 Which age group to aim at

| Option | Pros | Cons |
|---|---|---|
| Include under-13s | Largest audience | Google Families policy, COPPA, an age question, certified ad tools only, no personalised ads |
| **13 and over** | No Families programme if the store art agrees | Many countries still treat 13–17 as minors: less data, calmer ads |
| 16 and over | Fits Romania's consent age of 16 and a PEGI 16 result | Smaller audience; looks odd with a PEGI 12 rating |
| 18 and over | Fewest child rules | Not believable for a friendly cartoon game |

**Recommendation: 13+ with option A above; 16+ if energy is sold.** Store art should show vehicles, adults and
business, not child characters or a toy box. This matters now for the art: the more toy-like the final style, the more
it looks made for children.

---

## 3. How to publish from Romania

### 3.1 Short answer

1. **Before launch, with no income:** no registration needed (**my reading; [Accountant]**). Building and closed testing are fine.
2. **Before the first euro:** register. A **PFA** (*persoană fizică autorizată*, an authorised sole trader) is the simplest.
3. **Higher income, real players, partners, or a wish to protect your home address or assets:** an **SRL** (limited
   company).
4. **If you already know you want an SRL, start with it.** That avoids moving Play, AdMob, Firebase and contracts later.

### 3.2 Can a private person just publish and earn?

**Not for regular income.** A regional ANAF (tax office) presentation says economic activity done permanently,
occasionally or temporarily must be registered and authorised **before it starts**, and that unauthorised activity can
bring a fine of 2,000–15,000 lei and confiscation of the income
([ANAF Iaşi, 23 Nov 2026](https://static.anaf.ro/static/10/Iasi/material_informativ_23-11-2026.pdf), **Confirmed**).
ANAF said the same about people earning from social networks: continuous, independent activity needs a PFA or similar
([Capital.ro](https://www.capital.ro/primesti-bani-din-facebook-instagram-sau-tiktok-anaf-explica-ce-obligatii-fiscale-ai.html), **Reported**).

Google *allows* a personal account to earn money
([Google](https://support.google.com/googleplay/android-developer/answer/13634885), **Confirmed**). That is Google's rule,
not Romania's. Treating the money as copyright income is a grey area for regular ad and store income **[Accountant]**.

### 3.3 Comparison (rules of December 2026)

| | Private person, unregistered | PFA | SRL (micro-enterprise) |
|---|---|---|---|
| Allowed for regular income? | **No** (see above) | Yes | Yes |
| Setup | None | Small. Trade register filing; no registration fee (Reported) | More: articles, registered office, bank account, at least 500 lei capital; about 140–150 lei publication fee (Reported) |
| Income tax | — | 10% of net income after social contributions (Confirmed) | 1% of turnover, then 16% on dividends (Confirmed). Without an employee: 16% profit tax instead of the 1% |
| Pension (CAS) | — | None below 48,600 lei net; 12,150 lei from there; 24,300 lei from 97,200 (Confirmed) | None on dividends; due on a salary |
| Health (CASS) | — | 10% of net income, highest 29,160 lei; minimum 2,430 lei unless already covered, for example by a job (Confirmed) | On dividends in steps: 0, 2,430, 4,860 or 9,720 lei (Reported) |
| Employee needed | — | No | **Yes, at least one full-time (or equal)** for the 1% tax; new firms have 90 days (Confirmed) |
| Bookkeeping | — | Simple; about 200–500 lei a month, or do it yourself (Reported) | Double-entry, yearly accounts; about 200–900 lei a month (Reported) |
| Liability | Your own property | Your own property (business assets first) | Generally only the company's property |
| Taking money out | — | It is already yours | Salary or dividend, each taxed |
| Public on Google Play if you earn | Legal name, full address, phone | The same; often your home | Company name and registered office, email, phone |
| Selling the game or adding a partner | Hard | Hard | Easier |

Sources: [ANAF Iaşi](https://static.anaf.ro/static/10/Iasi/material_informativ_23-11-2026.pdf) (PFA),
[ANAF Braşov 2026 changes](https://static.anaf.ro/static/10/Brasov/Brasov/modificari_fiscale_2026.pdf),
[ANAF Ploieşti micro rules](https://static.anaf.ro/static/10/Ploiesti/reguli_micro.pdf),
[ONRC](https://www.onrc.ro/index.php/ro/structurare-continut/structurare-continut-2?id=1049) (extract),
[capital rules](https://www.fiscalitatea.ro/capital-social-2026-valoarea-minima-a-capitalului-social-conform-legii-2392025-24587/),
[CASS steps](https://www.contzilla.ro/plafoane-la-cass-valabile-pentru-anul-2026-si-2027/),
[accounting prices](https://bono.ro/blog/pret-contabilitate-srl).

**Notes**

- The micro regime ends above €100,000 turnover a year, counting linked firms. One person can hold more than 25% in only
  one micro-enterprise. (**Confirmed**)
- New SRL: a bank account is compulsory. Capital rises to 5,000 lei above 400,000 lei turnover. (**Reported**)
- PFA tax return (*Declaraţia unică*, form 212) for 2026 is due by 25 May 2027. (**Confirmed**)
- A fixed "income norm" may exist instead of real accounting. Whether it covers making games depends on the activity
  (CAEN) code and county. **[Accountant]**
- Choose CAEN codes that cover publishing games *and* advertising income. **[Accountant]**

**2027.** The contribution thresholds use the minimum wage on 1 January. It has been 4,325 lei since July 2026 and is
expected to stay (**Reported**, [2 Dec 2026](https://www.undelucram.ro/ro/cumlucram/salariul-minim-2027-ramane-4325-lei-ce-urmeaza-2507);
no final decision found). The 6, 12, 24 and 72-wage limits would then be 25,950, 51,900, 103,800 and 311,400 lei.
I found no other adopted 2027 change that affects a small PFA or micro SRL. The 1% rate, €100,000 limit and 16% dividend tax
are reported to stay. Romania often changes tax rules in late December: **check again in January 2027.**

### 3.4 Google Play: accounts, public details, closed test

- **You will be a "trader".** An app with ads or purchases, run for profit, makes you one. Accounts must declare it by
  **1 February 2027**; new accounts at creation
  ([Google](https://support.google.com/googleplay/android-developer/answer/17594752), **Confirmed**).
- **From 1 March 2027** a trader's address, and for personal accounts the phone number, are shown to users worldwide.
  Google also asks for a link to your Terms of Service (same page, **Confirmed**).
- Already today a personal account that earns money shows the **full address**
  ([Google](https://support.google.com/googleplay/android-developer/answer/13628312), **Confirmed**). A PO box is reportedly refused.
- **Use a separate phone number and email address for the game.** If you don't want your home shown, use a registered
  office you rent legally. Whether a PFA can show such an address instead of home: **[Accountant]**.
- **Organisation account:** needs a D-U-N-S number (free company ID, up to 30 days; **Confirmed**). Whether a PFA can have
  one: ask before choosing (**Uncertain**).
- **Closed test:** personal accounts created after 13 November 2023 need **at least 12 testers, joined continuously
  for 14 days**, before production ([Google](https://support.google.com/googleplay/android-developer/answer/14151465), **Confirmed**).
  The rule names only personal accounts. That organisation accounts are exempt is **Reported**.

**Switching later**

| Route | What happens | How painful |
|---|---|---|
| Convert the personal account to an organisation | Same account and app. Needs full verification, a verified website, D-U-N-S and a new payments profile ([Google](https://support.google.com/googleplay/android-developer/answer/16260648), **Confirmed**). Reportedly no way back | Low to medium |
| Transfer the app to a new account | Users, ratings, statistics and subscriptions move. Test groups, promotions, old orders and earnings reports don't. AdMob and Firebase must be linked again ([Google](https://support.google.com/googleplay/android-developer/answer/6230247), **Confirmed**) | Medium |

Switching is **easy** before launch, and quite easy with one live app and no backend. It is **painful** with running ad
campaigns, subscriptions, a server holding player data, several contracts or a trademark in your own name. Moving an
AdMob payee from a person to a company was not checked (**Uncertain**; ask AdMob first).

### 3.5 VAT, in plain words

- **Player purchases:** Google charges and pays VAT for customers in the EU
  ([Google](https://support.google.com/googleplay/android-developer/answer/138000), **Confirmed**). You don't register in each country.
- **Ad income:** for AdSense, Google Ireland pays and VAT is handled by "reverse charge" (the buyer accounts for it)
  ([Google](https://support.google.com/adsense/answer/1322031), **Confirmed** for AdSense, expected for AdMob).
- **You still need a special VAT registration** (art. 317) *before* giving or receiving services to or from EU
  businesses such as Google Ireland, even if you are small. It brings forms **390** (EU services) and **301** (VAT you
  owe on services bought, 21%), by the 25th of the next month, when there is something to report
  ([ANAF Iaşi](https://static.anaf.ro/static/10/Iasi/material_informativ_23-11-2026.pdf), **Confirmed**). It applies to a PFA and an SRL.
- **Normal VAT registration** is needed above 395,000 lei yearly turnover. That turnover counts operations with their
  *place in Romania* ([OG 22/2025, art. 310](https://static.anaf.ro/static/10/Anaf/legislatie/OG_22_2025.pdf), **Confirmed**).
  Services sold to Google Ireland may therefore not count. **[Accountant]**
- **Google's service fee and ads you buy** may be services received from abroad, so you may owe 21% VAT on them
  and not get it back. On €1,000 of Google Ads that would be €210. **[Accountant]** This matters for marketing budgets.

### 3.6 Worked example (estimates, for an accountant to confirm)

**Assumptions:** one full year, 2026 rules and thresholds. "Income" is money received after Google's fee. No other
income, no job and no costs except accounting. All profit is taken out. SRL wage at 4,325 lei a month gross. No VAT costs.
About 5.3 lei per euro (assumed, not an official rate). Accounting costs are guesses inside the reported ranges.

| Yearly income | Form | Accounting | Taxes and contributions | **Left for you** |
|---|---|---|---|---|
| **Low: 12,000 lei** (about €2,300) | PFA | 0 (own work) | CASS 2,430 + tax 957 | **about 8,600** |
| | PFA, with a full-time job elsewhere | 0 | CASS 1,200 + tax 1,080 | **about 9,700** |
| | SRL, no employee (16% profit tax) | 4,800 | profit tax 1,152 + dividend tax 968 | **about 5,100** |
| | SRL micro with employee | 4,800 | the wage alone costs about 53,000 | **makes no sense** |
| **Medium: 60,000 lei** (about €11,300) | PFA | 2,400 | CAS 12,150 + CASS 5,760 + tax 3,969 | **about 35,700** |
| | SRL, no employee | 4,800 | profit tax 8,832 + dividend tax 7,419 + CASS 2,430 | **about 36,500** |
| **Medium: 100,000 lei** (about €19,000) | PFA | 3,000 | CAS 12,150 + CASS 9,700 + tax 7,515 | **about 67,600** |
| | SRL, no employee | 6,000 | profit tax 15,040 + dividend tax 12,634 + CASS 4,860 | **about 61,500** |
| | SRL micro, you as the employee | 6,000 | turnover tax 1,000 + wage taxes about 21,700 + dividend tax 6,389 + CASS 2,430 | **about 62,500** (with 31,400 net wage) |
| **Higher: 400,000 lei** (about €75,000) | PFA | 5,000 | CAS 24,300 + CASS 29,160 + tax 34,154 | **about 307,400** |
| | SRL, no employee | 10,000 | profit tax 62,400 + dividend tax 52,416 + CASS 9,720 | **about 265,500** |
| | SRL micro, you as the employee | 10,000 | turnover tax 4,000 + wage taxes about 21,700 + dividend tax 53,269 + CASS 9,720 | **about 301,300** (with 31,400 net wage) |

**What it shows**

- Up to about 100,000 lei the differences are small. **Tax alone is not a reason to open an SRL.**
- A PFA has a **jump**: crossing 48,600 lei net adds 12,150 lei of pension contribution at once, and crossing 97,200 adds
  another 12,150. (In the 100,000 lei row, costs of 3,000 keep it just below the second jump.) Pension payments do count
  towards your pension.
- An SRL wins if profit **stays inside the company**, because dividend tax and CASS then wait.
- If you already have a full-time job, ask whether you can be your own SRL's qualifying employee, or use a part-time or
  mandate contract. **[Accountant]**

### 3.7 Recommendation by stage

| Stage | Do | Pros | Cons |
|---|---|---|---|
| **Before launch** (no income) | Nothing registered. One hour with an accountant. Decide whether your address may be public. Don't let test ads earn real money | Free | Play account choice must wait for the decision |
| **First income** | **PFA** + special VAT code before live ads + personal Play account + 12-tester test | Cheap, quick, simple to close | Home address probably public; own property at risk |
| **Higher income, or real players, backend, partners** | **SRL** + organisation account (convert the existing one) | Limited liability; company address; saleable | Accounting cost; employee rule; money must be taken out formally |

**Choose the SRL from the start** if a public home address is not acceptable, or if you expect investors, partners or
paid advertising soon.

### 3.8 Romania's own rules

- **Gambling** (OUG 77/2009, [art. 3](https://legeaz.net/oug-77-2009-jocuri-de-noroc-organizare-exploatare/art-3), read on a legal
  mirror): needs *material winnings, usually money*, a public offer, a participation fee (also a disguised one) and a random
  result, all together. Coins that can't be cashed or traded very likely don't count, so **risk is low**. **[Lawyer]** to
  confirm. I found no Romanian loot box law or bill.
- **Age of data consent: 16** ([DLA Piper](https://www.dlapiperdataprotection.com/index.html?t=law&c=RO), **Reported**).
- **"Digital majority" bill** (PL-x 356/2025, **PROPOSAL**): parental consent for under-16s to use online services. Passed by the Senate
  in October 2025; no final vote found ([CMS](https://cms.law/en/rou/legal-updates/romania-approves-draft-law-creating-stricter-rules-for-protecting-children-online), **Reported**).
- **ANPC** (consumer protection) has publicly warned parents about virtual currencies and random packs
  ([Alba24](https://alba24.ro/capcanele-din-jocurile-video-monede-virtuale-abonamente-si-plati-suplimentare-avertismentul-anpc-pentru-parinti-si-cumparatori-1168548.html), **Reported**).
- **Withdrawal button:** since 19 June 2026 online sellers must offer an easy button to withdraw from a contract
  (OUG 18/2026; fines reportedly up to 100,000 lei, [avocatnet](https://www.avocatnet.ro/articol_71661/), **Reported**). For
  purchases made through Play it is **Uncertain** how much is Google's job. **[Lawyer]**
- **ANSPDCP** ([dataprotection.ro](https://www.dataprotection.ro)) is your data protection authority. A serious data breach
  must normally be reported to it within 72 hours.

---

## 4. Rollout by country

This covers law and tax only. Market size and ad income are handled separately.

### 4.1 How Google Play lets you do it in stages

All **Confirmed** at [Google: countries and regions](https://support.google.com/googleplay/android-developer/answer/7550024):

- You tick countries in *Production → Countries / regions* and can add more at any time.
- Test tracks can have **different countries** from production: live in Romania while testing in Ireland, for example.
- The country is where the player's **Play account is registered**, not where they are. A traveller is not blocked, and a
  Belgian living in Romania with a Belgian account is.
- Once a country is added, all later releases go there too. A *staged rollout* of an update (for example 10% of players) is
  a separate tool.

**Points to know**

- **Adding is easier than removing.** People who installed the game keep it and keep their rights (purchases,
  privacy, refunds). Test small, then add.
- **Inside the EU**, Google asks developers not to block countries without a good reason
  ([Google](https://support.google.com/googleplay/android-developer/answer/6223646), **Confirmed**). EU geo-blocking rules have an
  exception for copyright-protected digital content, which includes video games
  ([Commission](https://digital-strategy.ec.europa.eu/en/policies/geo-blocking), **Reported**). So a short test in a few
  EU countries looks acceptable; aim for **the whole EU** afterwards.
- Country choice in Play does not change the app's behaviour. Switching off a *feature* per country needs a remote setting.

### 4.2 Groups of countries

| Group | Countries | Extra work beyond the basics | When |
|---|---|---|---|
| **1. Simple first** | Romania, then the rest of the EU, Norway, Iceland, Liechtenstein | One set of rules: GDPR consent, consumer law, PEGI (USK in Germany) through one free form. Google handles VAT on purchases. **Belgium only if energy isn't sold** | First |
| **2. Small additions** | UK, Switzerland, Canada, New Zealand | **UK:** Children's Code; loot box notice on the store page if you sell random items; probably a **paid UK data representative** (§5.3). **Switzerland:** consent message needed for ads; local youth-protection rules not checked. **Canada:** privacy and Quebec language rules not checked; loot box class actions exist. **New Zealand:** no loot box law found (Reported) | Second |
| **3. Some extra steps** | Australia, United States, Brazil, Japan, South Korea, India | See the next table | Third, one by one |
| **4. Leave out at the start** | China, Vietnam, Indonesia, Türkiye, plus any country not checked yet | Licences, registration or fast-changing rules | Only with a reason and local advice |

**Group 3 and 4 in detail**

| Country | Extra steps | Sure? |
|---|---|---|
| **Australia** | Random items bought with real money, also through an in-game resource, give at least an **M** rating (since Sept 2024). Without buyable energy this shouldn't apply. Age signals from Google since August 2026 | Reported |
| **United States** | COPPA for under-13s. Texas (and perhaps other states) age-verification duties for apps, in court. State privacy laws. Highest risk of lawsuits about loot boxes and child-like games. Google does **not** block states for you | Confirmed and Reported (§5.2) |
| **Brazil** | Loot boxes banned in games minors are likely to use; applies to foreign developers; enforcement from January 2027. Age signals duty. Extra identity documents before Google pays you for Brazilian sales | Confirmed |
| **Japan** | Name, address **and phone** shown to buyers. Possible notice to the finance authority for prepaid in-game currency; Google tells game developers to do this. Minors can cancel purchases widely. Japanese text expected | Confirmed (Google); details need a lawyer |
| **South Korea** | Exact odds display for random items bought directly or indirectly; possible distribution blocks from April 2027. Local agent only for large publishers (about 1,000+ Korean installs a day or very high revenue) | Confirmed and Reported |
| **India** | "Online money games" are banned since May 2026. Social games are allowed and mostly need no registration, but "stakes" is defined broadly, so **don't sell energy there** ([Khaitan & Co](https://www.khaitanco.com/sites/default/files/2026-04/29%20April%202026_ERGO_Online%20Gaming%20Rules_2026.pdf)) | Confirmed (Google); details Reported |
| **Türkiye** | New games law in effect from 1 Nov 2026: age ratings; local representative for *platforms* above 100,000 daily users ([CMS](https://cms.law/en/tur/legal-updates/tuerkiye-s-amends-internet-law-with-new-framework-for-digital-game-platforms-and-enhanced-obligations-for-social-network-providers)). Probably manageable, but too new | Reported |
| **Indonesia** | Local rating (IGRS) and operator registration (PSE), also for foreign publishers; blocking possible; rating system reportedly suspended in April 2026 ([Rajah & Tann](https://www.rajahtannasia.com/viewpoints/from-law-to-action-introducing-the-indonesia-game-rating-system-igrs/), [Jakarta Post](https://www.thejakartapost.com/business/2026/04/19/indonesia-suspends-game-rating-system-after-data-breach.html)) | Reported |
| **Vietnam** | Licence needed for online games, reportedly with a local company; casino-style games can't be licensed. Whether a purely offline game falls outside is unclear | Confirmed (licence, Google); rest Reported |
| **China** | Government approval and a local publisher; Google Play isn't offered there | Uncertain (general knowledge) |

Not checked: Russia and other sanctioned markets, the Gulf states, the rest of Asia, Africa and Latin America. Check each
country's page before ticking it.

### 4.3 The three choices

| | **Romania only** | **EU/EEA + UK + a few English-speaking countries** | **Worldwide** |
|---|---|---|---|
| **Pros** | Your own language, authorities and testers. Small mistakes stay small. Good for checking consent, purchases, refunds and tax papers | One main set of rules (EU) covers most of it. Google handles EU VAT on purchases. English plus a few languages is enough | No country work at first; widest reach |
| **Cons** | **Almost no legal saving:** GDPR, EU consumer law, PEGI, registration and VAT code are all needed already. Little data for balancing | UK representative and store text; a little checking per country | Rules of Brazil, Vietnam, Indonesia, Korea, Japan, the US states and others all at once, for one person. A problem in one can affect the whole Play account |
| **Extra legal effort** | Base effort | Small | Large and never finished |
| **Extra tax effort** | Base effort | Almost none: Google is still the one paying you. Ask about UK and US forms | Tax forms for Google (including US tax information), possible withholding tax in some countries **[Accountant]** |
| **Risk** | Lowest | Low to medium | Highest |

### 4.4 Recommendation

**Choose the middle option, reached in stages. Use Romania alone only as a short rehearsal.**

| Stage | Where | Move on when |
|---|---|---|
| 0. Closed test | Friends and testers anywhere you can support | 12 testers for 14 days (personal account), no serious bugs |
| 1. Rehearsal, about 2–6 weeks | **Romania**, perhaps with one or two other EU countries | Consent works; a test purchase and a refund work; tax papers for the first payout are clear |
| 2. Main launch | **All EU/EEA**. Include Belgium if energy isn't sold | Stable; support answered; the rating is as expected |
| 3. English-speaking, low effort | **UK, Canada, New Zealand**, then **Australia** | UK representative question settled; child and loot box notices done |
| 4. Bigger legal step | **United States** | Age-law duties checked that month; lawyer question answered |
| 5. One at a time | Brazil, Japan, South Korea, India, others | The expected income pays for the extra work |
| Not planned | China, Vietnam, Indonesia | Local partner or clear exemption |

If market numbers argue for the US earlier, the law doesn't forbid it: move stage 4 forward, but do its checks first.
**If energy is sold (option D),** leave out Belgium, Brazil and India, and do Korea, Japan and Australia only after advice.

---

## 5. Details per topic

### 5.1 Random prizes

**Is the raid a loot box?** Three things matter: did the player pay, is the result random, and does the prize have value
outside the game? The raid is random and the prizes have no outside value. So the question is *payment*, and buyable
energy answers it with "yes, indirectly".

**Is it gambling?** In most countries, very likely not, because nothing can be cashed out. Belgium is the exception to take seriously.

| Place | Rule | Earned energy only | Energy sold |
|---|---|---|---|
| **PEGI** (most of Europe), since June 2026 | Paid random items → **PEGI 16**, also when paid with a bought virtual currency. Time-limited offers → 12. Daily quests and streaks → 7, or 12 if absence is punished ([PEGI](https://pegi.info/what-do-the-labels-mean), **Confirmed**) | Probably 12 | Probably 16 |
| **EU** | No loot box law yet. Consumer law applies (§5.4). Two PROPOSALS below | Fine | Grey, getting stricter |
| **Belgium** | The regulator treated paid loot boxes as illegal gambling in 2018; a stake "of any type" is enough and prizes need no resale value ([NatLawReview](https://natlawreview.com/node/96798/printable/pdf), **Reported**). Weak enforcement: 82% of top iPhone games still used random paid items in a 2022 study ([Xiao](https://pure.itu.dk/en/publications/breaking-ban-belgiums-ineffective-gambling-law-regulation-of-vide/), **Reported**) | Low risk, though "stake of any type" leaves some doubt | **Highest EU risk**: don't sell there |
| **Netherlands** | Highest administrative court (2022): FIFA packs were not a separate game of chance. The government supports an EU ban ([letter](https://zoek.officielebekendmakingen.nl/kst-24557-282.pdf), **Reported**) | Low | Low now |
| **UK** | Not gambling under the 2005 Act. Industry principles; on 4 Dec 2026 the government pressed for more: age checks, risk awareness, clear information, monitoring ([GOV.UK](https://www.gov.uk/government/news/government-steps-up-industry-pressure-on-loot-box-protections), **Confirmed**). Boxes earned by play or ads are outside its research focus. Store pages must say clearly when a game has random purchases ([ASA](https://www.asa.org.uk/resource/enforcement-notice-disclosure-of-loot-boxes-in-app-stores.html), **Confirmed**) | Outside | Say "includes random items" near the top of the store page |
| **US** | No federal loot box law. The FTC's 2025 Genshin Impact case: $20M, no loot boxes for under-16s without parental consent, clear odds and prices ([FTC](https://www.ftc.gov/business-guidance/blog/2025/01/level-tips-businesses-ftcs-settlement-genshin-impact-developer-hoyoverse), **Confirmed**). New York sued Valve in Feb 2026 over prizes with resale value ([NY AG](https://ag.ny.gov/press-release/2026/attorney-general-james-sues-game-developer-promoting-illegal-gambling-through), **Confirmed**, pending). A class action targeted Coin Master, the nearest genre ([report](https://www.classaction.org/news/coin-master-mobile-casino-game-tilted-too-far-in-favor-of-the-house-class-action-says), **Reported**) | Low | Medium |
| **Brazil** | Law 15.211/2025, in force since 17 March 2026: loot boxes acquired **by payment** are banned in games likely used by minors, wherever the developer is. Fines up to 10% of Brazilian revenue or R$50 million per case ([law](https://www.planalto.gov.br/ccivil_03/_ato2023-2026/2025/lei/L15211.htm), **Confirmed**). Allowed routes: real age checks, a version without loot boxes, or off by default ([decree, art. 23](https://www.planalto.gov.br/ccivil_03/_Ato2023-2026/2026/decreto/D12880.htm), **Confirmed**). A typed-in age is not enough | Outside the definition | Must be off |
| **Australia** | Chance-based purchases → at least M, also through a bought resource. Simulated gambling → 18+ ([Classification](https://www.classification.gov.au/about-us/media-and-news/news/new-classifications-for-gambling-content-video-games), **Reported**) | No forced M | M |
| **South Korea** | Odds must be shown for items bought directly *or indirectly*, also when earned and bought currency are mixed ([Chambers 2026](https://chambers.com/practice-guides/guides/gaming-law-2026/south-korea/trends-and-developments), **Reported**) | Show odds anyway | Detailed legal format |
| **Japan** | Industry odds rules; "complete the set" prizes are banned (general knowledge, **Uncertain**); rules for prepaid currency | Low | [Lawyer] |
| **China** | Licence and odds rules. Don't release there (**Uncertain**, not researched at source) | — | — |

PEGI's update also reached old games: since October 2026, digital games already rated 3, 7 or 12 that have paid random items are
being moved to 16 ([PEGI, 6 Oct 2026](https://pegi.info/news/pegi-updates-age-ratings-existing-games-paid-random-items), **Confirmed**).
A law firm lists "keys to unlock random rewards" as paid random items ([Bird & Bird](https://mediawrites.twobirds.com/post/102mn2b/pegi-age-rating-classification-update),
**Reported**). Bought energy is very similar to a key. That is my reading, not a ruling.

**The two EU PROPOSALS (not law)**

- **Digital Fairness Act**, COM(2026) 1100, 11 November 2026 ([text](http://publications.europa.eu/resource/celex/52026PC1100), **Confirmed**):
  - contents and odds shown, and an easy switch to disable paid random rewards for **everyone**
  - none for minors where the game is aimed at minors or the maker knows they play
  - no pay-to-win or pay-to-progress for minors, so permanent boosts and shields could matter too
  - easy switches for notifications and for features that push regular return "through penalties or loss of benefits"
  - real-money value shown next to virtual currency prices
  - "aimed at minors" can follow from an age rating **under 18**, so PEGI 12 or 16 does not escape it
  - no exemption for small businesses; would apply 12 months after entering into force, in my estimate not before 2028
- **KIDS Act**, COM(2026) 681, 17 September 2026 ([text](https://data.consilium.europa.eu/doc/document/ST-13321-2026-INIT/en/pdf), **Confirmed**):
  - covers practically any downloadable game
  - no design that encourages excessive use by minors, strong default privacy, guardian tools, app stores rate every app
  - no small-business exemption

Options 2.1A, 2.2A, 2.3B and 2.4(1) prepare the game for both at little cost.

**Google and AdMob rules that apply now**

- Random items "from a purchase" must show the odds before and **close to the purchase**
  ([Payments policy](https://support.google.com/googleplay/android-developer/answer/9858738), **Confirmed**). Odds only on the raid screen may not be enough if energy is sold.
- Nothing paid may be staked for prizes of real-world value ([Gambling policy](https://support.google.com/googleplay/android-developer/answer/9877032), **Confirmed**). The design complies.
- A rewarded ad must say what the player does and gets, be optional, and always pay. **Random rewards are allowed only if
  the chance and all possible results, including "nothing", are easy to see first**
  ([AdMob](https://support.google.com/admob/answer/7313578), **Confirmed**). A fixed "+3 energy" is fine in itself; showing raid odds beside it is the careful choice.

### 5.2 Children

**Does a cartoon look make the game "for children"?** Not by itself. But animated characters, bright art, themes, music
and the real audience all count ([FTC COPPA FAQ](https://www.ftc.gov/business-guidance/resources/complying-coppa-frequently-asked-questions), **Confirmed**).
In the Genshin Impact case the FTC pointed to bright cartoon-style characters. Business, engines and money are fairly
adult themes, which helps.

- **Google** asks for target ages. Any band under 13 brings the Families policy. "Youthful animation or young characters" in the store
  art can cause a rejection if you say the app isn't for children ([Google](https://support.google.com/googleplay/android-developer/answer/9867159), **Confirmed**).
- **Families policy** for mixed audiences: neutral age question, certified ad tools, no interest-based ads or advertising ID for children or
  unknown ages ([Google](https://support.google.com/googleplay/android-developer/answer/9893335), **Confirmed**).
- **COPPA (US, under 13):** device IDs count as personal data; parental consent is needed for tracking ads. New rules reportedly had to be
  followed from 22 April 2026 ([Federal Register](https://www.federalregister.gov/documents/2025/04/22/2025-05904/childrens-online-privacy-protection-rule)).
  If you learn that a player is under 13, stop collecting and delete.
- **GDPR:** the age for a child's own consent is 13–16 depending on the country; 16 in Romania (**Reported**).
- **UK Children's Code** covers services *likely to be used* by under-18s, not only those made for them. The regulator has reviewed mobile
  games ([ICO](https://ico.org.uk/for-organisations/childrens-code-hub/top-tips-for-games-designers-how-to-comply-with-the-children-s-code), **Reported**). It wants high privacy by default and no nudging.
- **Age signals:** Google can tell apps the player's age range in some places: Brazil first, then Australia and Canada, more later
  ([Google blog, 29 July 2026](https://android-developers.googleblog.com/2026/07/google-play-age-signals-api-safer-experiences.html), **Confirmed**).
  In some US states developers may have to use it ([Google](https://support.google.com/googleplay/android-developer/answer/16569691), **Confirmed**). Texas's law is
  in effect while a court case continues ([MoFo](https://www.mofo.com/resources/insights/251111-texas-targets-app-stores-with-new-accountability-law), **Reported**). Utah and Louisiana were not checked.
  Receiving this signal also means you *know* that someone is a minor, so you must then treat them as one.

**Effect on ads and data:** for minors or unknown ages, use non-personalised ads, set an ad content limit, collect as little analytics as
possible and don't push purchases. Never tell children to buy or to ask their parents: EU law bans it outright.

### 5.3 Privacy

- **Ads in the EEA, UK and Switzerland:** personalised ads need a Google-certified consent tool. Without it you only get non-personalised or
  limited ads ([AdMob](https://support.google.com/admob/answer/13554116), **Confirmed**). Google's own tool (UMP) is free, so there is **no need to buy one**.
- **"No" must be as easy as "yes"**, and players must be able to change their mind later in Settings. Keep records
  ([Google EU consent policy](https://www.google.com/about/company/user-consent-policy/), **Confirmed**).
- **Analytics** also stores and reads data on the phone, so in the EU keep it **off until "yes"**. An EU proposal could
  relax this for simple statistics (Digital Omnibus, **PROPOSAL**). One combined screen is fine if ads and analytics
  can be accepted separately. Check that UMP covers Firebase Analytics the way you configure it.
- **Saving the game on the phone** needs no consent: it is necessary for the service.
- **US states:** more than 20 privacy laws, most with size limits a new game won't reach
  ([Morgan Lewis](https://www.morganlewis.com/pubs/2026/07/new-us-state-consumer-privacy-laws-what-businesses-should-know), **Reported**). Turn on
  AdMob's US states message anyway ([AdMob](https://support.google.com/admob/answer/9561022), **Confirmed**).
- **Privacy policy:** required by Google, even for an app that collects little. It needs a web page and a link in the game. Say who you are, what is
  collected, by whom (Google AdMob, Firebase), why, for how long, and how to ask for access or deletion.
- **Data safety form:** required, and must match what the ad and analytics tools really send
  ([Google](https://support.google.com/googleplay/android-developer/answer/10788890), **Confirmed**).
- **Deletion:** once accounts exist, offer deletion **in the app and on a web page** ([Google](https://support.google.com/googleplay/android-developer/answer/13327111), **Confirmed**).
  Before that, a "reset my data" button and a contact email are enough for the local save.
- **UK representative:** UK law asks businesses outside the UK that offer services to people there to name a UK representative, with an
  exception for occasional low-risk use ([UK GDPR art. 27](https://www.legislation.gov.uk/eur/2016/679/article/27), **Reported**; the guidance is under
  review). A game with analytics is not "occasional", so it probably applies. It is a paid service; price not checked. **[Lawyer]**
- **Paperwork at home:** one page listing what data you process, plus the standard data agreements of Google and any backend.
- **The EU representative problem doesn't exist** for you: you are in Romania.

### 5.4 Purchases and consumer law

**EU guidance on in-game currencies** (CPC Network, 21 March 2025, linked from the
[Commission page](https://commission.europa.eu/live-work-travel-eu/consumer-rights-and-complaints/enforcement-consumer-protection/coordinated-actions/social-media-online-games-and-search-engines_en), **Confirmed**).
It is the authorities' view of existing law, not a new law:

1. show real-money prices, 2. don't hide costs behind several currencies, 3. don't force unwanted bundles, 4. clear information before buying,
5. respect the 14-day withdrawal right, 6. fair terms, 7. protect vulnerable players, including children.

**The GDD's "no second paid currency" is the best protection here: keep it.** Sell things directly in lei or euros, never in gems. Energy sold for
money starts to look like a currency, which is another reason for §2.1A.

On **30 September 2026** EU authorities announced 11 coordinated actions, including Clash of Clans, Candy Crush and Gardenscapes.
They name loot boxes, misleading countdown timers, unfounded scarcity and direct appeals to children (same page, **Confirmed**), and ask
every company to check its own game.

**Withdrawal and refunds.** EU buyers have 14 days to change their mind, unless delivery starts at once and they
expressly agreed to lose the right. On Play, buyers in the EEA and UK agree to this
([Google](https://support.google.com/googleplay/answer/15576634), **Confirmed**). From March 2027 Play changes to a marketplace, so your own
duties may grow (**Uncertain**). Practically: answer refund requests quickly, refund doubtful cases, and make purchases restorable.

**Digital content law:** if something sold doesn't work, you must fix or refund it. Permanent boosts must really be permanent. Say in the terms what
happens if the game closes one day.

**Avoid** (existing law and the proposal agree): fake "was" prices, fake "only 3 left", a coloured "Yes" with a hidden "No", "No, I like being poor" buttons, asking again and again, and surprise ads between button presses.

**Reviews:** ask for a review without any reward, and don't ask only happy players first.

**EU Cyber Resilience Act (security of software; law, not a proposal).** A mobile app distributed commercially is a "product with digital elements"
([guidance C/2026/6013](https://eur-lex.europa.eu/eli/C/2026/6013), **Confirmed**). I found no exemption for games.

- since 11 September 2026: report actively exploited security holes and serious incidents
- from **11 December 2027**: risk assessment, technical file, declared support period, free security updates, CE marking
- for a small single-player game this should mostly be self-assessed paperwork, but how it works for games is **Uncertain**. **[Lawyer]**
- cheap habits now: a security contact, a list of packages used, regular updates

**Not researched, so ask:** new EU product liability rules that cover software (from December 2026), the European Accessibility Act (micro service
businesses are generally exempt), and UK consumer law changes (DMCC Act).

### 5.5 Google Play

Accounts, public address, trader status and the closed test are in §3.4. The rest:

- **Payments:** digital goods normally use Play billing; some countries have alternative programmes. In-app prices must match the
  billing window (**Confirmed**, [policy](https://support.google.com/googleplay/android-developer/answer/9858738)). Service fees were not studied.
- **Interrupting ads:** the game has none. Keep it so; it avoids a whole set of rules.
- **Age rating:** one questionnaire (IARC) gives PEGI, USK, ESRB, Australian, Brazilian and other ratings. Wrong answers can lead to removal; redo it when content changes
  ([Google](https://support.google.com/googleplay/android-developer/answer/9898843), **Confirmed**). Expect questions about random items, purchases, ads and player contact. **Redo it when real players arrive.**
- **Purchases in the store listing:** say honestly that the game has ads and in-app purchases. Screenshots must show the real game.
- **Copying:** no other brand's name, icon or characters, also in store keywords ([IP policy](https://support.google.com/googleplay/android-developer/answer/9888072), **Confirmed**).
- **AI:** Google's AI policy is for apps that *create* content with AI for users. Art and code made with AI during development aren't its subject
  ([Google](https://support.google.com/googleplay/android-developer/answer/13985936), **Confirmed**).

### 5.6 Intellectual property

**Game ideas are free; their expression isn't.** Methods of play, names and titles aren't protected by copyright. Art, text, music and code are
([US Copyright Office](https://www.copyright.gov/register/tx-games.html), **Confirmed**; EU law is similar in principle).

| Safe | Risky |
|---|---|
| Idle income, upgrades, prestige, raids, shields, revenge, energy, pick-a-box as *ideas* | Copying another game's screen layout piece by piece, its icons, characters, text or exact number tables |
| Your own vehicles and eras | Vehicles with real logos, badges or exact recognisable designs; the wording "like [known game]" in the store |
| Learning from screenshots | Tracing or recolouring them, or asking an AI for "in the style of [game or living artist]" |

Two US cases show the limit: a Tetris clone that copied the look lost
([Tetris v. Xio](https://en.wikipedia.org/wiki/Tetris_Holding,_LLC_v._Xio_Interactive,_Inc.)), and a game that copied Triple Town's structure with other pictures
couldn't get the case dismissed ([Spry Fox v. Lolapps](https://en.wikipedia.org/wiki/Spry_Fox,_LLC_v._Lolapps,_Inc.)) (**Reported**).

**Patents.** Some companies patent game features. GREE won large US verdicts against Supercell, some on city attack features
([GameSpot](https://www.gamespot.com/articles/supercell-loses-lawsuit-over-alleged-patent-misuse-must-pay-92-million/1100-6491263/), **Reported**). Small games are rarely targets. I found
no patent on Coin Master-style raids, but this was not a proper search (**Uncertain**). Don't search yourself in depth: in the US,
knowing about a patent can make things worse. If a letter arrives, don't answer before talking to a lawyer.

**Names.** The name check is done separately. In general: check app stores, the web, EUIPO, OSIM (Romania) and USPTO in classes 9 and 41; similar is enough for trouble, not only
identical. A web domain or Play listing gives no trademark right. **Options:** no trademark (free, weaker), Romanian, or EU-wide (stronger, more expensive; check current fees).
**Recommendation:** clear the name before store art is made; consider filing only if the game earns money.

**Who owns AI-made art and code?**

- **Between you and the AI company:** Anthropic's commercial terms give the customer the outputs ([terms](https://www.anthropic.com/legal/commercial-terms), **Confirmed**); consumer terms are reported to be similar.
  Which terms apply depends on your plan. Check it and save a copy.
- **Against copycats:** weak. In the US, works made only by AI have no copyright; human creative work is needed ([Copyright Office](https://www.copyright.gov/ai/); the Supreme Court declined a challenge in March 2026,
  [Holland & Knight](https://www.hklaw.com/en/insights/publications/2026/03/the-final-word-supreme-court-refuses-to-hear-case-on-ai-authorship), **Reported**). EU countries also look for a human creator's own choices.
- **What to do:** keep git history, sketches, your choices and corrections; edit important art by hand (logo, icon, main characters). A trademark protects the name and logo without needing
  human authorship.
- **Against claims from others:** AI can produce something too similar by accident. Compare the icon, logo and main characters with known games before launch.
- **Label needed?** EU AI transparency duties since August 2026 focus on AI providers and deepfakes ([Morgan Lewis](https://www.morganlewis.com/ja/blogs/sourcingatmorganlewis/2026/08/eu-ai-acts-transparency-rules-what-went-into-effect-on-2-august), **Reported**). Cartoon game art is very likely unaffected.

**Packages and font actually used** (checked in this project on 10 December 2026)

| Shipped in the game | Licence | Duty |
|---|---|---|
| Phaser 4.2.1 | MIT, © 2026 Richard Davey, Phaser Studio Inc. | Include notice and licence text |
| eventemitter3 5.0.4 (used by Phaser) | MIT, © 2014 Arnout Kazemier | Same |
| Parts inside Phaser: Matter.js, simplex noise, earcut, RTree and others | MIT or similar; check each file's notice | Include their notices |
| Fredoka font | SIL Open Font License 1.1, © 2016 The Fredoka Project Authors | Include the licence; don't sell the font alone. No reserved name is declared |

Build tools (Vite, TypeScript, test tools) aren't shipped. No GPL or AGPL licence was found.

**Finding:** the font licence is copied into the build, but the built JavaScript has **no licence text** for Phaser and the rest. MIT asks for it in every copy.
**Is a licences screen needed?** A notice is needed; a screen is the usual way.

- *Options:* a Settings → Licences screen; or a text file inside the app with a link.
- **Recommendation:** the screen, filled automatically at build time, in M10. Scan again then: Capacitor, AdMob, Firebase and billing add more.
- A public web demo is also a distribution, so if you publish one earlier, add the file first.

**Sound and music**

| Source type | Usable? |
|---|---|
| CC0 | Yes; credit is optional |
| CC-BY | Yes, with credit on the licences screen and in trailers |
| CC-BY-NC | **No.** The game earns money |
| CC-BY-SA | Avoid without advice |
| "Royalty-free" packs | Read it: games, ads and trailers, no resale of files |
| AI-made music | Read the tool's terms for your plan; weak protection |

Freesound carries several of these, set per sound ([FAQ](https://freesound.org/help/faq/), **Confirmed**). Kenney, Pixabay and Sonniss pages couldn't be read, so check
them when choosing (**Uncertain**). Keep a list: file, author, link, licence, date, saved licence copy.

**Trailers:** the licence must cover **advertising** and YouTube. Music inside TikTok or Instagram is often not cleared for businesses. Safest: use the game's own cleared sound everywhere. If you pay
creators, the video must be labelled as advertising.

### 5.7 Later: real players

- **Player names:** *Options:* (A) names built from a fixed list ("Turbo Otter 42"), (B) free text with filter, reports and bans. **Recommendation: A.** It removes most moderation work, and most real names disappear from your data too.
- **No chat, no pictures, no free text.** PEGI gives **18** for unrestricted player contact without block, mute or moderation (**Confirmed**, PEGI page above).
- If players can create anything others see: Google requires reporting, blocking and moderation; the EU Digital Services Act asks for a contact point, clear rules and a way to report (with
  relief for very small firms); and the UK Online Safety Act may apply. (General knowledge, **Uncertain**: check at that time. **[Lawyer]**)
- A server means new privacy work: a legal basis, data location, security, a deletion path, breach plan, age rating form again.
- Taking real players' deposits makes "loss while away" feel stronger. Keep the off switch (§2.3).
- **SRL before this step** (§3.7).

---

## 6. Checklist before launch

**Decide now or before M5**
- [ ] Energy sold or not (§2.1); ad-free pass with or without energy
- [ ] Public address: acceptable or not; PFA or SRL (§3)
- [ ] Target age group (§2.6), before store art is drawn

**M5–M7 (raids, defence, daily)**
- [ ] Odds and "empty" shown before each raid and before ads that lead to one
- [ ] Contents set before the pick; no fake near-misses; tests for shown odds = real odds
- [ ] Away-raids switch; login calendar without a punishing reset
- [ ] No casino words or pictures

**Android ad test (after M3)**
- [ ] Use **test ads** until the business and special VAT registration exist
- [ ] Consent message from Google; check "no", "yes" and changing your mind
- [ ] Draft privacy policy online

**M8 (ads, purchases, analytics)**
- [ ] Analytics off until consent (EEA, UK, Switzerland)
- [ ] Limited ads and data for minors and unknown ages; ad content limit set
- [ ] Prices in real money only; no false timers; restore purchases works
- [ ] Remote switch per country for each sale and random feature
- [ ] Terms of Service (link asked for by Google from March 2027)

**M10 (Android build)**
- [ ] Licences screen; new package scan; sound list
- [ ] In-app links: privacy policy, terms, consent settings, support email
- [ ] Security contact, package list, short risk note (Cyber Resilience Act)
- [ ] Logo, icon and main characters compared with known games

**Before pressing "publish"**
- [ ] PFA or SRL registered; CAEN codes; special VAT code; bank account
- [ ] Play account verified; trader status declared; separate phone and email
- [ ] 12 testers for 14 days (new personal account)
- [ ] Age rating form, target audience, Data safety, ads declaration
- [ ] Store page: honest screenshots; random items stated if sold
- [ ] Name cleared; domain and website ready
- [ ] Countries ticked by hand for stage 1 only (§4.4)
- [ ] Test purchase and refund
- [ ] Everything marked "re-check" in §8 checked again

---

## 7. Questions for a lawyer or accountant

**Accountant (one meeting, before live ads)**
1. Can I build and closed-test with no income unregistered? When exactly does the activity "start"?
2. Which CAEN codes cover ad income and in-app sales? Is the income norm possible?
3. PFA or SRL for my real situation (job or no job, expected income)? Please correct §3.6.
4. Special VAT registration: when, which forms, how often? Do Google Ads, AdMob and the Play service fee need 21% reverse-charge VAT?
5. Does income from Google Ireland count towards 395,000 lei? Who is the payer for each kind of income?
6. How do I document Google's monthly payments (invoice, self-billing, e-Factura)?
7. Can I be my own SRL's qualifying employee if I have a job elsewhere?
8. Can the registration address differ from my home?
9. Foreign withholding tax and the US tax form for Google?
10. Which rules changed on 1 January 2027?

**Lawyer (one or two hours, before M8 is final)**
1. Is energy earned only by play and ads outside the paid loot box rules, also in Belgium? What about an ad-free pass that gives energy?
2. Romanian gambling law: is loot without cash value clearly outside?
3. Withdrawal right and withdrawal button for Play purchases after March 2027: what must I do myself?
4. Privacy policy, terms and consent texts: review.
5. 13–15-year-olds in Romania: can I show non-personalised ads and run analytics at all?
6. UK representative: needed? US state age laws: what must a small foreign developer do?
7. Cyber Resilience Act: does a mostly offline game fall under it, and what is the minimum file?
8. Trademark: worth it now, and where?
9. AI-assisted art: how should I document human authorship?

---

## 8. Sources and when to re-check them

Links are next to each claim. Main ones again, with what could change:

| Re-check | What | Why |
|---|---|---|
| **January 2027** | Minimum wage, PFA/SRL/VAT rules ([ANAF](https://www.anaf.ro)) | Late-December changes are common |
| **January 2027** | [Brazil enforcement](https://www.gov.br/anpd/pt-br/assuntos/eca-digital/eca-digital-english) | Actions planned from January |
| **1 Feb and 1 Mar 2027** | [Google trader status and marketplace change](https://support.google.com/googleplay/android-developer/answer/17594752) | Deadlines; what buyers see; who owes what |
| **April 2027** | South Korea | Power to block distribution |
| **Before M5 and M8** | [PEGI criteria](https://pegi.info/what-do-the-labels-mean), [AdMob rewarded rules](https://support.google.com/admob/answer/7313578), [Payments policy](https://support.google.com/googleplay/android-developer/answer/9858738) | They shape the design |
| **Every 3–6 months** | Digital Fairness Act, KIDS Act, Digital Omnibus (**PROPOSALS**); Romania PL-x 356/2025 | Parliament and Council may change them |
| **Before each new country** | [Google country requirements](https://support.google.com/googleplay/android-developer/answer/6223646) and that country's rules | Google says its list isn't complete |
| **Before the US** | [US state app laws](https://support.google.com/googleplay/android-developer/answer/16569691) | Court cases running |
| **Before launch** | Account, closed test, Data safety, target audience pages | Google changes these often |
| **By mid-2027** | Cyber Resilience Act guidance and [FAQ](https://digital-strategy.ec.europa.eu/en/library/cyber-resilience-act-implementation-frequently-asked-questions) | Full duties on 11 December 2027 |
| **Before a backend** | Digital Services Act, UK Online Safety Act, Google's user content rules | Only touched here |

**Pages that could not be opened, so second-hand here:** Romania's official law portal (gambling law read on a mirror), the Belgian Gaming Commission's 2018 report,
the Australian classification PDFs, the ICO's page on UK representatives, and Kenney, Pixabay and Sonniss licences.

**Biggest open points**
1. No authority has ruled on energy that is both earned and bought. PEGI, Korea and Australia point to "counts as paid"; the UK advertising notice is narrower.
2. Belgium's reading of a "stake of any type" for energy that is only earned.
3. What sellers must do themselves after Play's March 2027 change.
4. Final 2027 tax numbers and the VAT details of Google income.
5. How the Cyber Resilience Act treats small games.
