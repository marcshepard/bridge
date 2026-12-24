# Backlog

What's left to build. How the app works is in [DESIGN.md](DESIGN.md); what was built, and ideas
that were looked at and dropped, are in the git history.

Marc picks what to take on; how it's then built and released is in [AGENTS.md](../AGENTS.md), "How
changes are made". Take it out of this file when it's done.

## Clearer screens

From a look at every screen against [UX.md](UX.md) (December 2026). What a check can catch is fixed;
these are left:

- **Shorter help.** The topics together are about 5,600 words. Cut each to what a newcomer needs, and
  move details to a "?" on the screen they're about.
- **One name for the bidding card.** Home says "Bidding card: Not configured", the menu "Bidding
  system", practice "Configure bidding system".
- **The bidding system screen** is over three phone screens long. Show the few choices most people make,
  with the rest behind a button.

## Rate limiting

Only needed once the app is opened up beyond friends; not before.

Backend only. Limits per device address, to stop code guessing and runaway clients (the free plan
caps the Worker at 100,000 requests a day):

- Joining or asking for a seat with a code (wrong codes especially): about 20 a minute.
- Creating games: about 5 a minute.
- Use Workers' rate limiting binding (`ratelimits` in `wrangler.jsonc`; generally available since
  September 2025, a loose limit rather than an exact count). It keeps its own counts, so no schema
  change. Check first that it's on the free plan; if not, fall back to a counter table in D1 (that
  needs a migration).
- The dashboard's WAF rate limiting rules work per domain you own, so they don't cover the
  `workers.dev` address; they'd be an option after moving to a custom domain.
- Seat requests already have their own limit (5 waiting per game).

## Bots: for consideration

Ideas from a December 2026 look at the bots' card play. Nothing built; an opening-lead experiment
was tried and reverted (below). Discuss with Marc before taking any on.

- **Metrics first.** Agree how the harness should judge changes before tuning anything:
  - Targeted deal sets for rare situations (a slam set, like `weak-dev` for preempts), measured
    alongside a general set: a change should clearly help where it matters and do no harm elsewhere.
  - Reports that show wins and losses by count and size ("12 boards better, 3 worse") and the
    biggest swings, and a verdict per situation, not just the average a board.
  - A matchpoint-style yardstick for the bidding harness (the share of layouts where the bots'
    contract scores at least as well as the ideal), since the app is about matchpoints.
- **EPBot bids with IMP judgement.** `scoring` defaults to `"imps"` in `frontend/src/epbot/engine.ts`
  and nothing passes matchpoints. Decide whether to ask for matchpoints, and measure it with a
  matchpoint-style yardstick (an IMP one would penalise matchpoint-style bidding).
- **BOT.md still reads as if playing for IMPs were a goal in three places** (making the contract
  first, under "Stage 5"; the lead and declarer rows in "Known card-play issues"), against
  its "Scoring: matchpoints" note. Reword or remove them.
- **Opening-lead benchmark (stage 3 in BOT.md).** Bid each deal with the bots, have the bot lead as
  in the app, solve the real deal after every lead: how often the lead is one of the best, tricks
  given up, contracts let through. Built and run once, then reverted. What it showed (`quick` and
  `weak-dev`, 2,488 boards):
  - Today: one of the best leads 78% (`quick`) and 82% (`weak-dev`); notrump games the weak spot (69%).
  - 100 deals instead of 40, and 20–80 deals: no clear change; flat from about 30.
  - The AK and partner's-suit lead margins almost never decide a lead: no measurable effect.
  - A capped share of near misses in the sampler (below): no clear change.
  - Judging a lead on one real deal is too noisy to see differences of about a point. A
    lower-noise measure: per board, more deals with the same leader's hand and the same bot
    auction, each lead solved on all of them.
- **The sampler deals far more near misses than the table.** At the opening lead about 80% of
  sampled deals have a hidden hand outside what its bids showed (each near miss is kept a third of
  the time, and there are three hidden hands); holders of a shown 6+ card suit get fewer cards than
  shown 56–59% of the time. But EPBot's readings are tight (a 4♠ opening "shows" 8+ spades), and
  the bots' own real hands miss them on 42–52% of boards. Ideas: a set share of near misses rather
  than a keep-rate, mostly light rather than heavy; when too few deals fit, top up with near misses
  rather than ignoring the bidding (a cap without that ignored the bidding on about a fifth of
  boards and made leads worse); deal a shown long suit first.
- **What a pass rules out.** EPBot gives a passed hand a loose points cap and no suit lengths, so a
  passer can be dealt a long suit they'd have bid. (What bids rule out, such as no Stayman, EPBot
  already gives.)
- **Strategy fusion** (later). Sampling with double dummy assumes declarer guesses right on every
  layout, so it misses safety plays, endplays over finesses, and gathering information before a
  guess. α-μ search for endings and key decisions, or cheaper rules (spot a two-way guess and play
  other suits first). Needs a declarer benchmark that plays each contract against many layouts.
- **EPBot's card play** isn't usable: past the opening lead it needs BCalc, an external program run
  through Windows pipes (not in the browser), and even the lead needs undocumented steps (a dummy
  BCalc path, and asking twice).
