# Bots

Robot players: bots that bid and play a seat, and give feedback on a person's bidding and play.
This file has the goals, what's decided, how the bots work, and how they're measured. The bots bid
with EPBot (Edward Piwowar's bidding engine) and play the cards by sampling with double dummy.

**Scoring: matchpoints.** The app compares each result with the field at matchpoints, as at a club,
and the bots play for that: a card is chosen for being best on the most deals, so overtricks count.
The harness's bidding measures are in IMPs, but only as a yardstick for how big a bidding mistake
is: they compare the bots' contract with an ideal contract or with par, with no field to matchpoint
against, and IMPs keep one wild board from swamping the average. Playing for IMPs isn't a goal.
(One loose end: the bots ask EPBot to bid with its IMPs judgement, the default `scoring` in
`src/epbot/engine.ts`; whether to ask for matchpoints is an open question.)

## Why

Two reasons to have a bot at the table:

1. **Practice and learning.** One person and three bots. You bid and play every board at your own
   pace, and the app tells you where your bidding or play could have been better, then compares your
   result with the original field as usual.
2. **A fourth.** Three people turn up. A bot takes the empty seat so the game can go ahead, and
   it should be good enough that nobody minds having it as a partner or an opponent.

## Who plays with whom

| Table | What it's for | What matters most |
|---|---|---|
| 1 person, 3 bots | Practice and learning | Feedback, a partner bot that bids the system you're learning, going at your own pace |
| 3 people, 1 bot | Getting a fourth | Sensible bidding and play, no waiting on the bot, feedback off or private |
| 2 people, 2 bots | Two partners practising together, or two friends against bots | Bot opponents that bid and defend sensibly; feedback for both people |

## Goals

### Playing

- **Bots bid and play their seat on their own** in an online game, the same game and the same
  screens as four people.
- **They never hold the table up.** A bot acts within a couple of seconds, a short pause so people
  can follow it, and keeps acting when the owner's device is asleep or gone.
- **They play fair.** A bot uses only what its seat would know at a real table: its own hand, the
  auction, dummy after the lead, the cards played. The game file has all four hands, so this is a
  rule the bot keeps, not something the data stops.
- **Advanced, and approaching expert over time.** Club-player standard is the floor: a bidding system
  a club player would recognise, and card play that draws trumps, sets up long suits, finesses,
  gives count and attitude, and doesn't revoke or make obviously silly plays. The aim beyond that
  is advanced standard in bidding, declarer play and defence, each step measured (see "Measuring
  the bots"). Not world-class.
- **A partner you can trust.** A bot partner bids a known, stated system so that a person can bid
  with it. Its calls mean what the system says they mean, every time.
- **Claims.** Bots accept a claim that's right and refuse one that isn't, and can claim themselves
  when the rest is obvious.

### Bidding system

- **Standard American Yellow Card (SAYC), or 2/1 game forcing,** as EPBot plays them. SAYC is
  what most club players learn, and the default.
- **The common choices are settings:** the 1NT range, Gambling 3NT, Roman Key Card 0314 or 1430,
  Bergen raises, splinters, inverted minors, Drury, Michaels, the defence to their 1NT and so on.
  Each defaults to EPBot's own card for the system, so nobody has to fill anything in to start.
  Everything else EPBot plays is listed on the settings page, so nothing is hidden.
- **Your settings live on your device** (browser storage, through `ProfileStore`), since there are
  no accounts. When a game starts, the settings that apply go with the game, so a bot uses the same
  card wherever it does its thinking, and a review afterwards judges your calls by the card you
  played. A bot partner plays its person's card; bots with nobody on their side play SAYC as it
  comes.

### Feedback (for learning)

- **On bidding:** after (or, if you ask, during) the auction: what each call meant ("2♣:
  Stayman"), what each hand had shown, and for your calls what the bot would have bid instead.
- **On play:** the opening lead and the cards that cost tricks, measured against double dummy
  ("This card cost a trick: the ♠Q finesse was on"), with the best card instead. Picking out the
  few that matter, not every card.
- **On the result:** ties into what's there now (score, matchpoints, the field, par).
- **Explained for a learner.** Plain words, short, a bridge player's vocabulary, the same voice as
  the in-app help.
- **Your choice when and how much.** A setting, one of four:

  | Setting | What you get |
  |---|---|
  | No review | Nothing beyond today's result screen |
  | **Review after the board** (the default) | A review of the auction and the play once the board is over |
  | As you go | The review, plus a comment straight after a call or card that the bot would have made differently |
  | As you go, with take-backs | The same, and you can take that call or card back and try again |

  The first two are built. "As you go" and take-backs come later, but the design leaves room for
  them. Take-backs only make sense when nobody else at the table is a person, so they're offered
  only in a game with bots in the other three seats.
- **Private.** Feedback for a player goes only to that player, and nobody else sees it.
- **Reviewable later.** Feedback stays with the board, so you can look back at it from the tally.

### Fitting into the app

- **Part of the online flow,** not a separate mode: choosing who plays, the lobby, the board and
  result screens, the tally and the help all work the same with bots in the seats.
- **Adding a bot** is a choice in the lobby (the owner fills empty places with bots), and starting
  a practice game alone is one step from Home.
- **Online games only.** A bot can't hold real cards, so real-cards games have no bots.
- **A person can take a bot's seat** mid-game, so a game survives someone leaving.
- **The layers stay as they are:** bidding and play logic behind interfaces in `core/` (pure,
  testable, no I/O); screens get bot behaviour through `services.ts`.
- **Every bot call and card is checked** by the backend with `core/`, like a person's.

### Quality and cost

- **Testable and repeatable.** The same deal and state give the same bot decision, so tests can pin
  known hands to known calls and cards, and the review gives the bot's answer at the table.
- **Explainable.** Every bot call has its meaning and what it showed; every card its reason.
- **Works on every device:** phones especially, so anything heavy must be fast enough there.
- **Free to run.** It stays within Cloudflare's free plan, which limits CPU time per request (about
  10 ms), so the backend can't do heavy thinking per request. The bots think on the devices.

## Not goals (for now)

- World-class bots.
- Systems other than SAYC and 2/1 as EPBot plays them, or conventions it doesn't play.
- Hiding the hands from someone reading the game's data with developer tools.
- Alerts and convention cards for people (in the backlog); the bidding review explains calls.
- Bots in real-cards games.
- Rating or ranking players.

## Decided

- **Bidding: EPBot** (Edward Piwowar's engine, from his Bridge Bot Analyzer), in the browser as
  WebAssembly. It replaced our own hand-written SAYC rules on 28 November 2026; see "Bidding" for
  why and how. Edward has given permission to redistribute it ("no restrictions regarding the
  redistribution of BBA and its components", 28 November 2026). The app credits him in the help.
- **Card play:** double-dummy sampling over what each seat knows (stage 4 below).
- **Settings** are kept on the device in browser storage, and travel with the game once it starts.
- **Feedback:** review after the board by default; no review as an option. "As you go" and
  take-backs later.
- **Where bots think:** on the owner's device (free). EPBot is quick; card play is the heavy part.
- **No AI models** choose calls or cards.

## Bidding: EPBot

### Why EPBot

Our own engine (about 6,000 lines of SAYC rules with simulation for hard calls, November 2026)
stopped improving: the last three rounds of fixes moved the harness's main measure by 0.01 IMPs a
board, and about two-thirds of Marc's practice boards still had a call he disagreed with. Measured
against EPBot on 28 November 2026:

| Measure | Our engine | EPBot |
|---|---|---|
| Uncontested, `quick` (the set we tuned on), IMPs lost a board against the ideal | 2.58 | 2.34 |
| Uncontested, `holdout` (fresh deals) | 3.16 | 2.65 |
| Head-to-head on 3,000 deals, both sides bidding, IMPs a board for our engine | −1.35 (rules), −1.98 (with simulation, as the app played) | |
| The same, played out by our card-play bots instead of double dummy | −1.26, −1.97 | |
| Marc's 14 reported bids: EPBot made Marc's call | | 8 (our engine's: 3) |

Most of the gap was in competitive auctions (−1.93 a board against −0.50 uncontested), and our
tuning had fitted the quick set (0.6 IMPs a board worse on fresh deals). Ben, the other strong
free engine, was ruled out: it plays 2/1 (not SAYC), needs a server, and is GPL.

### How it's wired

```
frontend/epbot/                  EPBotNET.dll (Edward's, as published) and Interop.cs, our interface
frontend/scripts/epbot/build.sh  .NET 10 publish for browser-wasm → public/epbot/_framework (committed)
frontend/src/epbot/engine.ts     the TypeScript side: loads the runtime, typed calls, EPBot's answers in our terms
frontend/src/epbot/node.ts       the same in Node, from the files on disk (tests, the harness)
frontend/src/core/bidding/
  engine.ts                      BiddingEngine, the interface everything else uses; botAuction
  system.ts                      the settings, their words, and epbotCard (settings → EPBot's conventions)
  model.ts                       Shown: what a call shows (points range, suit lengths)
```

- **One call into EPBot,** `Interop.Run(op, json)`: `bid` (the bot's call for a seat), `read`
  (each call as a seat reads it, and what each hand has shown), `review` (each call as made, what
  had been shown before it, and what the bot would have bid there), `conventions` (what it knows
  and plays as the system comes).
- **On the page's thread, synchronously.** A call takes about 1 ms on Marc's PC (2–3 ms in the
  browser), so there's no worker; only loading is asynchronous (`biddingEngine()` in
  `services.ts`, `useBiddingEngine()` for screens). The runtime is about 2.2 MB compressed,
  downloaded the first time a screen needs it.
- **A new EPBot player per request,** with the auction replayed. A reused player keeps state from
  its last hand and changed some calls, so new players keep every answer repeatable: at the table,
  in the hints and in the review. EPBot's player has a finalizer (for card-play helpers bidding
  never starts); single-threaded WebAssembly runs finalizers only when idle, so they piled up and
  ran out of memory after about 7,000 calls. `GC.SuppressFinalize` frees each at once.
- **What a call shows** comes from EPBot's public information for each seat: its points range
  (feature 402–403, which it calls "total points"; for a notrump call it's the HCP range, 15–17 for
  1NT), the minimum and maximum length in each suit, and stoppers shown or denied. They're
  `Shown.strength` of kind "length" (HCP are left open) and `Shown.stoppers`. EPBot has no
  separate HCP range. The card play deals the hidden hands to fit these (stage 4), and the review
  puts them into words (below).

### Explaining a call

`core/bidding/explain.ts` turns EPBot's reading into a newcomer's words, kept short: what the call
is, what it adds, and for a judgment call why. Decided 30 November 2026 from every call EPBot made
on the `quick` and `weak-dev` deals (24,685 calls).

- **EPBot's own name for a call, with no table of its words.** Its labels already name the
  convention ("Stayman", "Jacoby 2NT", "Michaels Cuebid") and the type of double ("takeout
  double", "penalty", "reopening double", "negative double"), so they show as written, tidied
  (suit symbols, a capital, "SMOLEN" as "Smolen"). Only its two catch-all labels are replaced:
  "bidable suit" (natural; 23% of bids) becomes "Natural" and "calculated bid" (19%) becomes
  "Judgment call". If either is renamed in a later version it simply shows as written. The cost:
  its terse answer codes stay ("A=1/5 or 4/5" for a Blackwood answer); better words for those
  have to come from EPBot.
- **The convention a call answers:** partner's call two before, when alerted ("Answers partner's
  2♣ (Stayman)"), unless partner was answering an alerted call of ours (Blackwood, then the
  slam). EPBot names the asking bid but not the answer, so this comes from the alert flag.
- **What it adds, briefly:** only what this call adds to its maker's earlier calls: points (HCP
  once the hand is shown balanced), "balanced hand", suits of 3+ cards, stoppers; never "at most"
  limits (those belong on the system page) and nothing the call's name already says. A top of 26
  or more reads as no top ("12+ points").
- **Why a judgment call,** from EPBot's own estimate, asked right after it chooses its call
  (`Interop.cs`, `Estimate`; undocumented, read from what it returns): for each strain, the side's
  points together, the level it expected to make (likeliest, and the range) and the expected
  score. Shown only in the review after the board (it comes from the bidder's cards), only when
  the call is the bot's own, and only for a bid in the strain it rated best and no higher than it
  thought possible: 83% of its judgment bids. Otherwise the estimate doesn't explain the call (a
  cue bid on the way to slam, a raise to show support), so nothing is said.
- **Not used:** `get_info_meaning_extended` (our ranges as a sentence), honours, strength, suit
  power and probable length (almost always zero), `evaluation_internal_explanation` (a debugging
  trace in Polish). Passes have no label; they say "Nothing more to say", or what they showed.
- **Settings → EPBot:** `epbotCard` sends the system (EPBot's 1 for SAYC, 0 for 2/1) and only the
  conventions that differ from that system's defaults; a choice turns its option's convention on
  and the others off.
- **Rebuilding** (a new EPBot version, or a change to `Interop.cs`): copy the new `EPBotNET.dll`
  from `Native-libraries/wasm` in [EdwardPiwowar/BBA](https://github.com/EdwardPiwowar/BBA) into
  `frontend/epbot/`, then `bash scripts/epbot/build.sh` in `frontend/` (needs the .NET 10 SDK).
  `.gitattributes` keeps `public/epbot/` byte for byte (the runtime checks file hashes). Then run
  the EPBot tests (`npx vitest run src/epbot`) and the harness, and set new baselines if the calls
  changed. Convention numbers can change between EPBot versions; we use names.

### Limits

- **Its words are short:** "NT style", "5+ ♠", "Stayman", and codes for answers ("A=1/5 or 4/5").
  We add what each call showed and why a judgment call was made ("Explaining a call"), but don't
  rewrite its words.
- **We can't change its bidding.** A call we think wrong can go to Edward (GitHub issues on his
  repository, or email); we don't patch it.
- **Its SAYC isn't the yellow card exactly:** it plays extras by default (Bergen raises, splinters,
  inverted minors, Lebensohl, Multi-Landy, Namyats, Smolen and more). The settings page lists them.

## Double dummy in the browser

DDS 3.1.1 compiled to WebAssembly (324 KB), single-threaded copies in Web Workers
(`frontend/src/dds/`; rebuilding: its README). Its answers match the double dummy stored in the
sample game. Timings from the first prototype: the opening lead (the costliest
card of a hand), 100 sample deals, 0.6 s on Marc's PC with 4 copies, about 5 s on an iPad (7th
generation, 2019), where more copies barely help. Devices differ about tenfold.

## Stages

1. **Bidding bot, bidding review and bidding practice** (done): first with our own SAYC rules,
   since 28 November 2026 with EPBot.
2. **Your settings** (done): editable on the Bidding system page, kept on the device, sent with
   each game you start or join and fixed there; each side bids by its own card.
3. **Double dummy in the app** (done): DDS in a pool of up to 4 Web Workers, behind
   `DoubleDummySolver` in `core/`. In bidding practice the owner's device solves the contract and
   saves the result when the game file has no double dummy (Common Game pages).
4. **Card play by sampling** (done; details below), replacing the simple rules in `core/bot.ts`
   (kept for devices without double dummy).
5. **Play review** after the board (built, being tested by hand; details below), then feedback as
   you go and take-backs.
6. **Bots on the fastest device,** with a backend fallback; bots in games with people ("Add a bot"
   in the lobby, done).

### Bidding (stages 1–2)

- **Bots bid by themselves** in any game played on the devices: the owner's device asks EPBot for
  their calls after a short pause. Their hands aren't shown.
- **Practice with bots** on Home: pick the built-in game or upload one, then **Bidding only** or
  **Bidding and play**, and whether you bid South or watch the bots bid all four seats.
- **Bot hints** (practice only, no setting): before you bid, whether the bot would bid it too (with
  Confirm bids on; with it off there's no hint during the auction). Never in a game with other
  people.
- **The bidding review:** the auction; tapping a call shows what it means, what that hand had shown
  so far, what the bidding had shown about every hand before it, and for your calls whether the bot
  would have bid the same and, if not, what. Your calls the bot would have bid differently are
  marked ≠. Worked out again when the review opens (EPBot is repeatable), so nothing is stored.
- **The bidding system page:** the system (SAYC or 2/1) and its choices, editable from the avatar
  menu and the practice screen, read-only from a review (each side's card); "Also played" lists the
  rest of what EPBot plays.

### Stage 4

- **Choosing a card:** deal the hands the bot can't see, many times, keeping deals that fit what it
  knows; solve every legal card on each with DDS (a new entry point: every card from a position in
  the middle of a trick); play the card that's best on the most deals (matchpoints), ties broken by
  average tricks. The same engine plays declarer (and dummy) and defence.
- **What a bot knows:** its own hand; dummy after the opening lead; every card played and who has
  shown out of a suit (hard facts); what the bidding showed (EPBot's points and suit-length ranges,
  each side read by its own card); the suits each seat bid naturally (a suit bid showing three or
  more cards), for the opening lead.
- **Light bidding:** a deal that fits what a hand's bids showed is always kept; one a little outside
  (up to 2 points light or heavy, a card short or long in a suit) is kept a third of the time;
  further off, it's left out. So the bot allows for light openings and overcalls without trusting
  them blindly, and always finds enough deals. (Kept a third of the time, not always kept at a
  third of the weight: when the bidding is narrow, such as exactly seven hearts for a 3♥ preempt,
  near misses far outnumber exact fits and crowded them out.)
- **Leads and signals, by weight:** the opening lead (by the leading agreements; against a suit
  contract the ace of a suit without the K counts as normal too), a defender's later lead of an
  honour (the top of a sequence: the J denies the Q), and the first card each player plays to a
  suit when following (attitude or count). A deal they don't fit counts a tenth when it's
  partner's card (partners tell the truth) and 0.8 for an opponent's (they may false-card).
- **Which of equal cards:** double dummy can't tell ♠Q from ♠J in ♠QJ. Sampling picks the group of
  equal cards; rules pick the card in it: the opening lead by the leading agreements (top of a
  sequence, A or K from AK, fourth best or third and fifth), a defender's card by the signalling
  agreements (attitude when partner leads, count when declarer leads, the first discard), declarer
  the lowest.
- **Opening lead preferences:** against a suit contract, a lead from AK in a side suit is chosen
  unless another lead is best on more than 10% more deals (`AK_LEAD_MARGIN`). Double dummy gives no
  credit for seeing dummy before choosing the next card, and cashing a top card first is worth
  that. The play review doesn't mark such a lead. Otherwise, when leads score within a whisker
  (3%), partner's suit is preferred.
- **Leads and signals** are on the card (the Bidding system page); each side's bots defend by their
  side's card.
- **Claims:** a bot answers a claim by checking it on its deals (the claimer's hand is shown): it
  accepts if the claimer's side takes the tricks claimed on every one, and refuses otherwise. A bot
  declarer claims when its side takes the same tricks on every deal and one card it could lead now
  makes them on every deal (`sureTricks`). The second part (Dec 2026) stops a claim that rests on a
  guess: double dummy finds the winning line on each deal, so a two-way finesse makes on every deal,
  by a different card each time. It only looks at the next card; a guess later in the hand can
  still slip through. Besides the 24 deals that fit the bidding, the claim check adds one deal for
  each suit and each defender with that suit breaking as badly as the cards seen allow (`badBreaks`,
  up to 8, bidding ignored): random deals rarely split a suit that badly, and a bad break is what
  usually beats a claim. This came from a hand Marc played: East claimed 10 of 11, which held on
  the actual cards but would have failed had South's ♣J lead been a singleton (North holding
  ♣T64), about 1 layout in 20 and none of them among its 24. Ignoring the bidding makes the bots
  claim a little less often, never wrongly. A claim can still be beaten by an unlikely layout that
  isn't a one-suit bad break.
- **Repeatable:** seeded from the deal and the cards so far, so the play review (stage 5) can run a
  decision again. While EPBot is loading the bots wait; if it can't load, they play knowing nothing
  from the bidding.
- **Speed:** no solving when only one card is legal or all legal cards are equal. It runs on the
  owner's device, in the bot's pause.
- **Known limits:** double dummy assumes it will know later what it has to guess now, and never
  plays for an opponent's mistake (see "Towards expert" below).

### Stage 5

- **Where:** under the result, two tabs, so a phone needn't scroll: **Bidding** (the bidding
  review with the four hands under it, since you want both together) and **Play** (the play review,
  which has its own hands). Without an auction the first tab is just the hands, called Hands.
  Practice with a play opens on Play; a game with people on Bidding. With no play on the devices
  there are no tabs, just the bidding review and the hands.
- **Trick by trick:** a strip of trick numbers (a trick with a marked card of yours shows its worst
  mark); the table shows all four hands face up as they were when the trick started (you at the
  bottom) and the trick's four cards, the lead tagged "led", with who led and who won under it.
  Tapping a card shows what it was, in a line or two: for your cards, the verdict; for a bot's card,
  its reason; for another person's, nothing (feedback is only for the player it's about). Details
  opens the figures: each card's share of the deals from that seat, and its tricks on the actual deal.
- **The auction during the play:** the contract on the play table is a button that opens the
  bidding review with meanings only (what each bid means, what the bidding had shown), without
  marks, which would give away hands nobody can see yet.
- **Your cards are judged on the odds, not on the result.** For each real choice (more than one
  card, and not just equals), the review deals the hidden hands from your seat, as the bot does at
  the table, and compares the cards on those deals:

  | Mark | On the odds | On this deal |
  |---|---|---|
  | Mistake ✗ | another card was best on at least 10% more of the deals | either way ("it worked this time") |
  | Close call ≈ | another card was best on 1% to 10% more of the deals | either way |
  | Unlucky ? | your card was the best play | it cost a trick |
  | none | your card was the best play | it didn't cost |

  Your cards are the ones from your seat, and dummy's when you declare. In "Watch the bots" those are
  the bots' too, and judged the same way (they'll mostly be unmarked).
- **Two passes:** every choice on 40 deals (the bot's own decision, so it also gives what the bot
  would have played and why), then any card behind the best by less than 10% again on 200 deals. A
  close call is marked only when the difference is at least 1% and clearly more than the sampling's
  noise (twice its standard error, on the same deals for both cards); otherwise the card says it's
  too close to call, with the figures.
- **"Best"** is the bots' measure: the card that takes the most tricks on a deal, so overtricks count
  (matchpoints). Judging by the game's scoring (making the contract first, at IMPs) is for later.
- **On the actual deal:** each card is solved on the real position too, which tells unlucky from fine
  and shows what each card would have taken there.
- **The bots' cards** get their reason and the same figures, but no marks. The owner's device keeps
  each decision as the bot plays, so the review needn't work it out again; on other devices (and
  after a reload) it's worked out again, the same way (it's seeded).
- **Speed:** it works in the background, your cards first, and the marks appear as they're worked
  out. Only cards with a real choice are solved.
- **Kept on the backend:** a board's auction and cards stay in the snapshot once its result is in,
  so reviews work after a reload.

## Measuring the bots

The evaluation harness (`npm run bench` in `frontend/`) scores the bots on frozen, solved deal sets,
so a change (a new EPBot version, a card-play change) is judged by numbers, not a few boards.

### Principles

- **Frozen, seeded deal sets.** The same deals every run, rebuilt exactly from a definition (size,
  seed, filter version) in `frontend/bench/sets.json` and `weak-sets.json`.
- **Paired comparison.** A run is judged against the baseline on the same deals, board by board,
  with a 95% confidence interval (bootstrap over boards) and a verdict: better, worse, or no clear
  difference.
- **Solve once, score often.** The solved layouts are cached once per set (`frontend/bench/.cache/`,
  not committed), so a run only does the bots' own work.
- **Held-out deals.** Look at boards and tune only on the working sets (`quick`, `weak-dev`). The
  held-out sets (`holdout`, `weak-holdout`) are for evaluation only: run them to confirm a change,
  report the headline, and never list, show or analyse their boards. Our own engine was 0.6 IMPs a
  board worse on `holdout` than on the `quick` set it was tuned on, which is why.

### Uncontested bidding (stage 1)

- **Deals** (`quick`, `holdout`, 1,000 each): North–South hands from random deals where neither
  East nor West has a clear bid (`hasClearBid` in `src/bench/deals.ts`, version 1: 12+ HCP or the
  rule of 20, a 7-card suit with 5+ HCP, a 6-card suit with 8+ HCP, two 5-card suits with 8+ HCP,
  or a 5-card suit with 10+ HCP). East–West pass throughout; dealer and vulnerability follow the
  board rotation.
- **The ideal contract:** keep North–South's hands, deal East–West's cards about 50 times (layouts
  that pass the same filter), solve each, and price every North–South contract at every level. The
  ideal is the contract and declarer with the best average score.
- **The measure:** on each layout, the IMPs between the ideal and the bots' contract; averaged over
  the layouts, that's the expected loss on the board. Worked example (made-up numbers, neither side
  vulnerable): a 9-card club fit and a weak heart stop.

  | Contract | Average score | Expected loss |
  |---|---|---|
  | **2♣ by South** | **+116** | (the ideal; 1♣ scores the same here) |
  | 3♣ by South | +102 | 0.4 IMP |
  | 1NT by North | +77 | 1.1 IMPs |
  | 3NT by North | −45 | 4.0 IMPs |
  | 5♣ by South | −85 | 5.1 IMPs |

  (A test in `src/bench/bench.test.ts` checks these numbers.)
- **Caveats:** double dummy within each layout (declarer always guesses right, the defence always
  finds the best lead); no doubles; the loss never reaches zero (the ideal knows both hands, which
  no partnership does), so it's a measure to track, not a target; the filter favours strong
  North–South hands, so slams are about a fifth of the set.
- **The report:** the headline; the loss by the ideal's level, by kind of miss (too low, too high,
  wrong strain, wrong declarer) and by situation (the opening, EPBot's alerted conventions); slams
  by North–South's combined HCP; the changed and costliest boards. `show` prints one board: the
  hands, the auction with each call's meaning, and the ideal table.

### Competitive bidding

- **Deals** (`weak-dev`, `weak-holdout`, 1,500 each): the first player to open in seats one to
  three holds a weak-two hand (six cards in ♠ ♥ ♦, 5–11 HCP, no side four-card major) or a
  three-level preempt hand (seven cards, 5–10 HCP). The filter is frozen and doesn't use the
  bidder (`src/bench/weak.ts`). Each deal's full double-dummy table is solved once.
- **The measure:** both sides bid (EPBot, SAYC), and the contract is scored double dummy for the
  side facing the weak hand, in IMPs against par (both sides bidding perfectly). Par is noisy, so
  it's a trend to watch. The preempting side bids too, so a change that helps both sides can move
  the number either way.
- **Two tables** (head-to-head, `npm run bench -- match`): two cards, both bid by EPBot, so only the
  conventions differ. Each deal of a competitive-style set (usually `all-dev`, 3,000 deals with no
  filter) is bid at two tables, card A North–South, then East–West, so both cards hold the same
  cards. Both contracts are played out by our card-play bots, reading the auction by each side's
  card, and also scored double dummy; IMPs are for card A. The cards are levels (Basic,
  Intermediate, Advanced: `core/bidding/levels.ts`), in SAYC or 2/1. The play is seeded by the
  auction, so a board bid the same way at both tables is a push. Measured (3 December 2026): Basic
  against Advanced, 3,000 boards, −0.11 IMPs a board double dummy, −0.21 played out; SAYC against
  2/1, 500 boards, −0.08 (no clear difference).
- **The switch sweep** (`npm run bench -- sweep`): each switch a card can turn off
  (`core/bidding/conventions.ts`), and standard Blackwood, one at a time against Advanced, two tables,
  double dummy: how many boards it changes, what it costs, and its worst boards, to read for odd
  auctions. A switch is offered only after this. The comparison of our
  old engine with EPBot is in git (commit 670b8a7, `prototypes/epbot/match.ts`).

### Baselines (28 November 2026, EPBot, SAYC)

| Set | Measure | EPBot | Our engine, before |
|---|---|---|---|
| `quick` | IMPs lost a board against the ideal | 2.34 | 2.58 |
| `holdout` | the same | 2.65 | 3.16 |
| `weak-dev` | IMPs a board against par, for the side facing the weak hand | −1.61 | −1.12 |
| `weak-holdout` | the same | −1.25 | −1.69 |

The competitive rows aren't like for like: before, our engine bid both sides; now EPBot does,
preempts included. Our engine had been tuned on `weak-dev`; on the held-out set EPBot is clearly
better.

### Commands

```
npm run bench -- build <set> [--deals 1000 --seed 1 --layouts 50]   deal a set and solve its layouts (once)
npm run bench -- run <set> [--label "what changed"]                 bid every deal, compare with the baseline
npm run bench -- run <set> --card blackwood=rkc1430                 with settings changed from the SAYC defaults
npm run bench -- baseline <set> [<run>]                             make a run the baseline (see below)
npm run bench -- compare <run> [<other run>]                        compare two runs (default: with the baseline)
npm run bench -- show <run> --board <n>                             one board in full
npm run bench -- list                                               sets, baselines and runs
npm run bench -- weak-build <set>                                   deal a competitive set and solve it (once)
npm run bench -- weak-defence <set> [--card k=v]                    bid every deal, compare with the set's baseline
npm run bench -- weak-defence-baseline <set> [<run>]                make a defence run the set's baseline
npm run bench -- match <weak set> --a basic --b advanced             head-to-head, two tables, played out [--boards N --dd-only --top 10]
npm run bench -- match <weak set> --a advanced --b advanced --b-system 21GF   SAYC against 2/1 (--a-system too)
npm run bench -- sweep <weak set> [--boards 500 --system SAYC --worst 1]      each switch off against Advanced, double dummy
```

A run is named by its id, or `latest` or `baseline` (with `--set` when there's more than one set).
Name the run when making it a baseline: run ids sort by name, so `latest` can pick an older run
with a longer name. Each run records its git commit, and "with uncommitted changes" when there were
any (outside `frontend/bench/`). Baselines are committed (`bench/baselines.json`,
`bench/weak-baselines.json`), one line per board, so a new baseline's diff shows which boards
changed.

### Card play: stages still to build

- **Stage 3, opening lead.** Random deals bid by the bots; solve the real deal after each possible
  lead: tricks given up by the bot's lead against the best, and leads that let a beatable contract
  make. Cheap: one solve per lead per deal.
- **Stage 4, declarer play.** Deal, auction and contract fixed; the defenders play the baseline.
  Tricks and score against double dummy on the real deal, how often a contract that makes double
  dummy is made, and IMPs against the baseline declarer. Every card is a sampling decision, so a
  board takes seconds: worker threads, 500–1,000 boards, time per decision recorded against the
  in-app budget.
- **Stage 5, defence.** The same with the sides swapped.
- **Also:** score a sample of the bidding sets by playing the boards out with the bots, to see how
  much double dummy flatters (in the head-to-head trial it changed the winner on a quarter of the
  boards, but not the totals).

Known card-play issues to measure there:

| Issue | Where | Ideas to try |
|---|---|---|
| The lead that's best on the most deals wins (most tricks); against a game or slam at IMPs, beating the contract matters more. | `cardplay/decide.ts` | Score leads by the chance of beating the contract when that's what counts. |
| Fixed preferences: AK lead unless another is 10% better; partner's suit on a 3% near-tie. | `cardplay/decide.ts` | Tune both margins. |
| 40 deals for the lead, the costliest card of the hand. | `cardplay/decide.ts` | More deals for the lead only (100 take 0.6 s on the PC, about 5 s on an iPad). |
| No inference from what the auction rules out (no Stayman, so no 4-card major; passes). | `cardplay/sample.ts` | Add what the auction rules out. |
| Declarer counts tricks, not making the contract; risks the contract for an overtrick at IMPs. | `cardplay/decide.ts` | Score by the game's scoring. |
| Declarer reads leads and signals lightly, but not discards, switches or what wasn't led. | `cardplay/inference.ts` | Read them as evidence, carefully weighted. |
| Signals: only the first card to a suit and the first discard; no suit preference. | `cardplay/carding.ts`, `cardplay/inference.ts` | Suit preference after a ruff and when attitude is known; read partner's discards. |

### Towards expert

The problems sampling with double dummy can't solve by tuning, each an experiment to measure:

- **Strategy fusion:** each sampled deal is solved as if declarer could see it, so declarer "knows"
  which way to finesse, and misses safety plays and lines that gather information first. α-μ
  search, first in short endings and on key decisions.
- **Defenders who can see each other** on each sampled deal: the same problem, worse. Meanwhile,
  more weight on partner's signals.
- **Playing for the opponents' mistakes,** and **deception:** bots play as if every opponent is
  perfect, and never false-card. Measure against people, not just bots.
- **Time:** any gain must fit about two seconds on the slowest device that thinks for bots.
