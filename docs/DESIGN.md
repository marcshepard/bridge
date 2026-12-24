# Design

## Purpose

A small group plays duplicate bridge at home on boards from an old, finished club game. Today
that means printing the hands, dealing from the printout, scoring by hand, looking up each board
in the original game's results, and writing everything on paper. Bridge Replay does the
bookkeeping:

1. Pick an archived game, a starting board and your seat.
2. See only what you'd see at the table: board number, dealer, vulnerability, your 13 cards.
3. Deal your cards, then bid and play with real cards.
4. Enter the result (contract, declarer, tricks).
5. Get your score, **with the arithmetic shown**, then your matchpoint % and IMPs against the
   original field, what the field did, the optimal contract (double dummy), and any commentary.
6. Keep a running tally.

**Devices:** the app runs in a web browser on phones, tablets and computers, and every screen
must work well on all of them. Phones are the most common case at the table, so small screens and
touch get particular care, but nothing is phone-only.

**Non-goals for now:** live games (archived boards only, so no fairness or cheating concerns),
playing the cards inside the app, and accounts.

## Architecture

```
┌─────────────────────── frontend/src (in the browser) ────────────────────────┐
│                                                                              │
│  ui/ (React screens)                                                         │
│     │  uses only ↓                                                           │
│  services.ts ── picks implementations ──┐                                    │
│     │                                   │                                    │
│     ▼                                   ▼                                    │
│  providers/  importers               session/                                │
│   ├ gameFile.ts (our JSON)            ├ GameStore → ApiGameStore (/api)      │
│   ├ pbn.ts (PBN)                      ├ ProfileStore → LocalProfileStore     │
│   └ tcgPage.ts (Common Game page)     └ session.ts (play order, tally)       │
│                                                                              │
│  core/  pure bridge rules: scoring · describe · compare (MP%) · imps         │
│         used by session/, ui/ and the backend; imports nothing from them     │
└───────────────────────────────────────┬──────────────────────────────────────┘
                                        │  /api: HTTP and WebSocket
                                        │
┌─────────────────────── backend/src (Cloudflare Worker) ──────────────────────┐
│                                                                              │
│  index.ts  routes (Hono); checks every write with core/ and gameFile.ts      │
│  db.ts     all SQL ──► D1 (SQLite): events, players, results, seat requests  │
│  hub.ts    EventHub Durable Object: WebSockets, presence, push               │
│                                                                              │
└──────────────────────────────────────────────────────────────────────────────┘
```

Three decisions shape this:

- **Providers supply raw data; the app does all the computing.** A provider returns deals and
  each board's field results (contract, declarer, tricks, how many tables). It never supplies
  percentages. A source's own percentages are usually per club or per section, while ours are
  computed the same way for every source. It also keeps providers trivial to write.
- **Every source converts into one normalised game format** (below). The PBN importer, the
  Common Game page importer and the sample game all produce it, and the rest of the app knows
  nothing else.
- **All data access is async and behind two interfaces** (`GameStore`, `ProfileStore`), wired in
  one file (`services.ts`). Screens never know whether data comes from the backend or the browser
  (see [Backend](#backend-cloudflare-workers--d1)).

The frontend is static files. In production the backend's Worker serves them alongside the API
(see [Deploying](#deploying)).

## Game file format

`schemaVersion: 1`. Seats are `N E S W`. Hands are `"spades.hearts.diamonds.clubs"`, ranks high to
low, `T` for ten. Contracts are `"4S"`, `"3NT"`, `"4SX"` (doubled), `"6HXX"` (redoubled) or `"PASS"`.
`tricks` is the number of tricks declarer took (0–13).

```jsonc
{
  "schemaVersion": 1,
  "id": "tcg-2021-12-03-pm",              // unique, stable
  "title": "Common Game, Fri 3 Dec 2021 afternoon",
  "date": "2021-12-03",                     // optional
  "session": "Afternoon",                   // optional
  "source": {                               // shown with the game
    "name": "The Common Game",
    "url": "https://…",                     // optional link back
    "attribution": "Hands and results © The Common Game, used with permission"
  },
  "boards": [
    {
      "number": 1,
      "dealer": "N",
      "vul": "None",                        // None | NS | EW | Both
      "hands": {
        "N": "AQ84.QT98.J.KQ43", "E": "K.KJ632.AT962.75",
        "S": "T76.54.753.AJT82", "W": "J9532.A7.KQ84.96"
      },
      "field": [                            // the traveller; identical results merged with count
        { "contract": "4D", "declarer": "E", "tricks": 10, "count": 5 },
        { "contract": "3NTX", "declarer": "N", "tricks": 7, "nsScore": -300 },
        { "contract": "PASS" }
      ],
      "doubleDummy": {                      // optional
        // tricks each seat takes as declarer in each strain: { "N": { "NT": n, "S": n, "H": n, "D": n, "C": n }, … }
        "tricks": { "N": { … }, "E": { … }, "S": { … }, "W": { … } },
        // the optimal contracts: declarer a seat, or "NS"/"EW" when either player of the side; a sacrifice is doubled ("3CX")
        "par": { "nsScore": -130, "contracts": [{ "contract": "4D", "declarer": "EW", "tricks": 10 }] }
      },
      "commentary": "Expert analysis text…"  // optional
    }
  ]
}
```

Validation (`providers/gameFile.ts`):

- A deal must be exactly 52 distinct cards, 13 per hand. Otherwise the game is rejected.
- A field line that can't be parsed is skipped with a warning.
- `nsScore` is optional. If present and it disagrees with the rules, the app warns and uses the
  rules.
- Optional `stratum` on a field line ("Open", "299er") is kept for a future "compare against which
  field" option.

## Scoring, explained

`core/scoring.ts` implements Law 77 duplicate scoring and returns a `ScoreBreakdown`: the total
plus one `ScoreLine { label, detail, points }` per component, for example:

| 1NT by E, 8 tricks, not vulnerable | |
|---|---|
| Contract tricks (1NT): 40 for the first trick | 40 |
| Part-score bonus: contract tricks under 100 | 50 |
| Overtrick: 1 × 30 (NT trick value) | 30 |
| **Total for declarer** | **120** |

The breakdown handles every case that changes the arithmetic:

- Overtricks are worth the trick value when undoubled, 100 or 200 doubled, and 200 or 400
  redoubled, depending on vulnerability.
- Undertricks are 50 or 100 each when undoubled. Doubled undertricks are shown in their bands:
  not vulnerable is 100 for the 1st, 200 each for the 2nd and 3rd, then 300 each; vulnerable is
  200 for the 1st, then 300 each. Redoubled is twice those.
- Game is decided on contract-trick points of 100 or more *after* doubling, so 2♠× is game. The
  breakdown says "doubled into game".
- The bonus for making a doubled or redoubled contract is 50 or 100.

`core/describe.ts` turns any result into words ("Small slam made with 1 overtrick", "Doubled game
down 3", "Passed out"), so the field can be read as *what happened*, not just numbers.

Tests check known scores (including the 2980 maximum and the vulnerable doubled 7NT down 13),
and that the lines always add up to the total.

## Comparing with the field

**Matchpoints** compare *scores*, not contracts:

```
MP% = (field tables you beat + ½ × tables you tied) / field size
```

So no extrapolation is needed when nobody in the field had your contract. Your score always
ranks somewhere. It is equivalent to slotting your table into the original field. Example: you
are EW at +100 and the field's EW scores are −120, −50, +50, +100, +100, +200. You beat 3 and tie
2 of 6, so (3 + 1) / 6 = 66.7%.

**IMPs** compare your score with the field *datum* (the average, rounded to 10) on the standard
IMP scale. That's useful as a second opinion and for team-style practice.

**The traveller view** groups the field by score from your side's point of view, best first, with
a count bar and the % each score would earn. Your result is slotted in and highlighted. Tapping a
row lists every contract that produced that score, with a description of each. Above the ladder
are the most common result and the top result for your side.

**Double dummy.** Every board has it after the result, whatever the source: the tricks table from
the game file when it has one (BridgeComposer PBN files carry `[DoubleDummyTricks]`), otherwise
solved on the device (DDS in WebAssembly, below); the optimal contract (par) from the game file when
it names the contracts (a Common Game page does), otherwise DDS's own par from the table, with the
dealer's side getting in first (`DealerParBin`). The two agree on all 36 boards of a saved Common
Game page (`dds.test.ts`, run when the page is in `private/`). `ui/doubleDummy.ts` works it out
once per board and keeps it for the visit.

## Sessions

A session is a game, a seat, a play order and the results entered. The play order starts at your
chosen board and wraps round, so tables can start on different boards. Sessions are saved through
`SessionStore`. Today that's `localStorage` on each device.

Each player can run the app on their own device. Partners who enter the same result get identical
scores, so no syncing is needed for the core flow. The tally shows the average MP% over boards
with a field, total IMPs against the datum, and a row per board that links back to its review.

**Dealing tip.** Use four decks, one per player. Each player pulls their 13 cards from their own
full deck, so nobody sees what's left, and the four hands never overlap.

## Data sources

| Source | Deals | Field results | Status |
|---|---|---|---|
| Synthetic sample (`scripts/make_sample_game.py`) | random | **simulated** | Bundled, for development and tests, the bot and double-dummy tests among them (24 boards, small fields) |
| PBN import | yes | if the file has a `[ScoreTable]` or per-table results | Works for any PBN file the user has |
| JSON import (our format) | yes | yes | Works. Your friend's parser can emit this |
| The Common Game archives | yes | yes (large national field) | **Asked for permission.** Their site sits behind Cloudflare bot protection, so automated fetching isn't possible or appropriate. |
| ACBL Live for Clubs | PBN download | per club only, often a small field | Import manually as PBN |

**The Common Game** is the best comparison field because the same deals are played across many
clubs. We emailed them proposing the app use **archived sets only** (never live games), with
credit and links on every board, and offered them the code. If they agree, the likely shape is a
`TcgProvider`, or a script that converts their archive files into our format in
`public/games/`. Neither needs changes elsewhere.

Until then, players save an archived results page themselves and import it (the steps are under
the "?" beside **Import game file**): on a computer with Ctrl+S as **Webpage, HTML only** (`.html`),
with Chrome on Android, ⋮ → Download (`.mht`, a MIME message with the page inside it, which
`providers/mhtml.ts` takes out), or with Safari on an iPhone or iPad, Share → Options → Web Archive →
Save to Files (`.webarchive`, a binary property list, read by `providers/webarchive.ts`). Either
way `tcgPage.ts` then reads the page. The screens hand `fileToGameFile` the file's bytes, since a
Web Archive is binary. Not options: the backend fetching the page (bot protection, and no
permission), a browser extension (Chrome on phones has none), Android's Share (it shares only the
address), or copy and paste (loses the structure).

**Your friend's parser** gets plugged in by having it emit our JSON format, or by writing a small
importer next to `pbn.ts`.

## Shared game UX

The flow for a shared game played by four people at one table, each on their own device (phone,
tablet or computer).

### Scope for the first version

- **Exactly 4 players, one table.** No spectators, no second table (the backend data model allows
  more tables later).
- **Two ways to play, chosen when the game is created:** with **real cards** (self-deal: each
  player deals their own hand from what their device shows, and the owner enters each result), or
  **online** (bid and play on the devices; see "Playing online" below; `mode: "devices"` in the
  API). The screens call them **Real cards** and **Online**, and the same "?" explains both
  (`GameModeHelp`). There's no default: under its button, Start a game shows a "!" with what's
  still to do ("Import a game file and choose how you'll play the boards.") until both are done.
- **The owner runs the table.** See decision 2.
- Your matchpoint % and nets (a board's, the tally's) are shown to one decimal, left off when it's
  zero: 96.3%, 62%, +92.6. A net comes from the % as shown, so "96.3 − 3.7" always nets +92.6, and
  the tally adds up the nets as shown. Every other percentage (the field list's other rows) is a
  whole number. A share of the field's tables is whole too, but never shows 0% or 100% unless it's
  none or all of them ("<1%", ">99%"). Calculations stay exact (see "Rounding" below).

### Screens

**Header (every screen):** app icon and name, help, and an avatar showing the first letter of your
display name ("?" until you set one). While a game is on screen, the icon and name are one button
that goes Home, keeping the game current. The avatar menu has the light/dark/system theme switch
(every suit colour goes through `ui/suitColours.ts`) and **Leave game** (enabled only while you're in a game).

**Home:** On first use it asks for your **display name**; after that it shows your name (editable)
and the actions **Start a game**, **Join a game** and **Practice with bots**. With a game current,
an information note at the top says which: "Your last game: The Common Game 11/9/26 · code
K7PM-3QXT", then "Board 12 of 36, with Ann, Bob and Carol · 2 days ago" ("Your last practice:",
with no code or names, for practice). It has **Resume** and a close button (✕: no longer your
current game; the seat is kept). A note rather than a banner-button on purpose: after hours away
you're more likely starting something new, so going back shouldn't look like the main action.

**Where the app opens:** straight into your current game if it was on screen within the last 6
hours (`RESUME_WITHIN_MS` in `App.tsx`; a phone that slept mid-session), otherwise on Home with that
note. The profile keeps the current game's code, a summary for the note (`CurrentGameInfo`:
title, board, board count, the other people's names, practice or not) and when it was last on
screen (`ProfileStore.noteInGame`, updated with each live update and when the page is hidden), so
the note shows at once, offline too; bringing
the page back after longer than that also goes Home. Starting or joining a game makes it current;
**Leave game** stops it being current.

**Start a game:** import a PBN file or a saved Common Game results page (see "Data sources"),
with a "?" beside it for getting one (below),
choose **how the boards are played** (Real cards / Online, with a "?" explaining each), and
choose the starting board. The app creates the game and shows its **join code** with a share
button. It then goes to the lobby.

**Getting a Common Game page** (the "?" beside Import game file) is one numbered path: choose the day;
open that day's results and save the page (only this device's way of saving, before the button that
leaves for their site); come back and import it. Each control sits in the step it's for. The importer
reads every format browsers save (HTML only, complete, single file, Safari's web archive and page
source), so nobody is asked to pick one. In the installed Android app, links open in a small browser that
can't save a page, so its steps add "Open in Chrome" (found by Marc on his phone). We only make the link: the player's browser opens the page, and the backend never fetches it. The
latest day offered is two days ago, so it's never a game still being played. Looked at and dropped:
having the backend fetch it (their bot protection, and permission); the phone's share menu sending the
saved file to the app (only Android has it, and only once installed); copy and paste (loses the page's
structure).

**Join a game:** enter the code (or open a shared link). Goes to the lobby. In the lobby, when the
owner is away or the name you're joining with is the owner's, it first asks: **Join as Marc
(owner)** or **Join as a new player**. That's how the owner starts a game on a computer (to import
a Common Game page) and carries on from their phone: it's a seat request for the owner's seat.

**Lobby:** kept compact so it fits a phone (a Pixel 9) without scrolling: the game's title, "Game
type: **Real cards** ?", and the join code with **Share** beside it when there's room. The share sheet gets one text with the link
inside it, "Join our game on Bridge Replay: https://…/?join=CODE", because apps handle a separate
link differently (Outlook drops it). Without a share sheet there's no button; the code is on screen.
Below that, who has joined, live, one dense line each ("Marc (you) · Owner").
In a real-cards game the owner
can **Add a player without the app** (a name, with a warning that they need their hands some other
way, such as a printed hand record) and remove one again. The owner of a real-cards game can also
**Print hand records** (`HandRecords`): one sheet per seat ("Hands for East") with that seat's hand on
every board, all four in one print job, each seat on a new page. Six boards across, so 36 boards fit
one page per seat, and a row of boards is never split between pages (`break-inside: avoid`). The
sheets are a portal on `<body>` beside the app while printing; the print-only styles are in the
theme. Asked for by a group whose non-phone players used sheets printed by another program. When all four players are in the lobby,
the owner sees a random seat beside each player's name. Picking another seat swaps the two players.
The owner taps **Start game** and each device shows where
to sit physically: "You're North, opposite Bob, with Ann on your left."

**Moving together:** every device shows the board the table is on (`currentBoard`, stored on the
game). Only the owner moves it on (**Next board**, on the result screen); there's no Previous or
Next for anyone else, so nobody gets lost. Everyone else sees "Waiting for Marc to start the next
board…". In any kind of game the owner can also confirm **Skip board** before a result is entered,
from the board details bubble (tap the board chip at the top left), so it's there on every screen of
the board, bidding and play included, beside the few-results warning that's the usual reason. A
board being bid or played on the devices stops: its calls, cards and claim are deleted, and in a game
played on the devices the next board's auction starts. The skip and move are saved together. The skipped board stays out of the tally and the score. If
it was the last board, everyone sees that it was skipped. The owner can look back at an earlier
scored board from the tally (a tap anywhere on its row), to
correct it; the bottom bar then says **Back to board N** instead of Next board. Other players'
tallies don't open boards (the API doesn't stop it, the screens do).

**Playing a board (real cards):**

- Below the header, on every screen of a board (bidding and play too): the **board chip**
  (`BoardChip`, "Board 7 · 938 results") and the **running tally** for your side, e.g. "NS +140".
  The board chip turns to a warning (filled, with a warning sign) at 9 results or fewer, or "no
  results"; a game with no field on any board (random deals) shows just "Board 7". Tapping it opens
  a small bubble (`HelpTip`, not a dialog) with the board details: the game, where it comes in our
  game, the results with a warning line for few or none, and the **join code** (to read out to
  someone rejoining). The start screen also names the
  boards with no results. Tapping the tally opens a dialog with the game's name and the
  board-by-board grid.
- The **board header** (`BoardHeader`). On the result screen it's kept to two small lines so the
  cards get the room. On the board screen the setup stands out instead (`stacked`): a line each, in
  bigger type, labels lined up in a column beside a primary-colour rule. The small form: the setup in
  one line of small type, values in full-strength text: "You **South** ·
  Dealer **East (Joe, on your right)** · Vulnerable **We (N/S)**" (You before the result only;
  Vulnerable is Both, None, We (N/S) or They (E/W), as on a score pad). No compass before the result: your cards are
  what matters.
- **Your hand (11 HCP)**: always in big suit rows for reading at arm's length while sorting real
  cards, ♠ ♥ ♣ ♦ so the colours alternate.
- **The owner's two buttons**, in the screen's footer (`Screen`'s `footer`): **Enter the
  contract** (after the bidding: contract and declarer, or Passed out, which is the whole result)
  and **Enter the result** (after the play: the tricks), greyed out until there's a contract.
  Whichever is next is the filled button; once the contract is in, its button says **Edit the
  contract**. The contract then shows to everyone as a fourth setup line ("Contract 4♠ by West
  (Ann, on your left)"), and the hand re-sorts with trumps first, so the table can keep it in mind
  during the play. Everyone else sees "Marc will enter the contract once the bidding is over.",
  then "…the result once the play is over." there instead.
  A correction of an earlier board shows a notice on every other device ("Marc corrected board 3:
  now …"), since it changes the tally.
- A player who isn't connected is greyed out with a small no-signal icon; tap it for "Away". Only
  once they've been gone 5 seconds (`useSteadyPresence` in App.tsx), so a dropped connection that
  comes straight back shows nothing. A player without the app is never shown as away.

**After the result (every device moves to it as soon as the owner saves):**

- The board header (Dealer and Vulnerable rows).
- A **result card**, compact so the result screen fits a phone: "Result" over "2♣× by N, made",
  with the owner's **Correct ✎** (`EditButton`) beside it. Under it, two outlined buttons side by
  side (`DetailButton`: a small label over a bold figure, and a chevron, so they plainly look
  tappable): **Score** "+180 N/S", opening the score breakdown, and **Matchpoints** "83% N/S" (the
  % green, or red below 50%), opening the field dialog (all field results plus yours, with the
  most common result and the optimal contract called out, and the net). The net isn't on the card: it's
  in the field dialog and the tally.
- **Optimal contract,** under the result card: one more `DetailButton`, full width, "Optimal
  contract" over "+100: 3♣× by E/W, −1" (the Common Game's term, written as our results are: the
  score for your side, then the contracts, by a side when either player makes it the same). It
  opens the double-dummy dialog (`DoubleDummyDialog`): what double dummy means, once, at the top;
  then **The most each side can make** ("North–South: 2NT, 1♠", from `makeable` in
  `core/doubleDummy.ts`, the Common Game's top line in words) with the tricks table; then the
  **Optimal contract**, "the contract where neither side gains by bidding further", and for a
  sacrifice why, each side's score from its own point of view ("North–South can make 2NT (+120), so
  East–West do better to bid 3♣ and go 1 down doubled (−100)"); last **Your contract**, its tricks
  double dummy beside declarer's at the table. A button rather than a third tab: it goes with the
  score, and is where a Common Game player looks for par. Not shown until the board is over, so it
  never gives hands away.
- **The field dialog's analysis:** when the source has expert commentary, an accordion ("Expert
  analysis") after the summary and before the field list, closed by default, so the table talks the
  board over first.
- **All four hands** in a standard diagram, North at the top and South at the bottom whatever your
  seat (your seat's box has a primary-colour border). West and East share the middle row, each
  half the width; North and South are the same width, centred above and below (no empty middle
  square: four equal grid quarters, a box taking two). The three rows are equal and each box fills
  its row, so all four boxes are the height of the tallest: a suit that wraps in one hand doesn't
  make the boxes uneven. Each box has a heading strip, "West
  (Marc)", then the cards in body type, one size always. Trumps first, then alternating colours
  (`handSuitOrder`: 4♥ is ♥ ♠ ♦ ♣, NT ♠ ♥ ♣ ♦). About 9 cards fit on a line on a phone (all 13 on
  a computer); a longer suit wraps, its next line starting under its first card, not the symbol.
  (Shrinking the type to fit was tried first; it couldn't know the font's real widths, so it cut
  rows off.)
- **Next board** (the owner only), or "Waiting for Marc to start the next board…", in the
  screen's footer. After the last board: "That was the last board." In practice, **Replay board**
  beside it (see "Practice with bots").
- **What scrolls:** the app fills the window (`100dvh`): the header (and, on Home, the install banner) at the
  top and a screen's footer at the bottom stay put, and only the part between them scrolls
  (`Screen` in `controls/Layout.tsx`). No page scroll round an inner one; a new board starts
  scrolled to the top.
- **Suit symbols:** ♥ ♦ in the theme's red, ♠ ♣ in full-strength text colour (black; white in dark
  mode), never the grey of secondary text around them, so red and black can't be confused.

**Playing online:** instead of real cards and bidding boxes, every board is bid and played on the
devices. A board's auction starts as soon as the table is on it (at the start, and each time the
owner moves on); one board at a time, so the owner can't move on while a board's cards are being
played. If a board somehow hasn't started, the owner has **Play online**.

- **The auction** (`ui/screens/BidHand.tsx`): the same status strip as the play table
  (`TurnStrip`: "Bidding" and the dealer, whose turn it is, who's vulnerable), then the auction in
  four columns, West North East South (each headed "North (partner)" and so on, then the player's
  name; the direction red when vulnerable), the first call under the dealer and the next place to
  call shaded and outlined in the primary colour, like the play table's seat whose turn it is.
  Your hand is next, then, on your turn only, the bidding box (scrolled into view): levels 1–7, the
  five strains, Pass, and X or XX. Only calls you can make are shown (`canCall` in
  `core/auction.ts`); the others leave empty places, so every button keeps its place (`hidden` in
  `ChoiceGroup`). Pass sits left, X or XX (never both) right; they look like the other buttons
  but with a light shade behind them, green for Pass and red for X and XX (`BID_COLOURS` in
  `theme.ts`, palette roles), as on club bidding cards. Suit symbols grey out with a disabled
  button (before a level is picked). Tap a level then a strain (or Pass, X, XX), and the call
  shows at the bottom with one contained button to make it ("Submit 3♥", "Submit Pass"); no undo.
  Under it, what the picked call means by your side's card (EPBot reading the auction with the
  call added, the same reading as the bidding review, in one line by `core/bidding/explain.ts`:
  "1M-3M inviting. 10–12 points, 3+ ♥."; "Alerted." after an artificial call), and,
  in practice, "✓ The bot would bid this too" when the pick matches the bot's call for your
  hand (worked out as your turn starts, by the same engine as the review).
  Nothing when it doesn't: a nudge to try bids, not the answer. On
  anyone else's turn the box is replaced by one line: "East's bid — Neal, on your left".
- **Confirm bids** (avatar menu, during a game on the devices; on by default, kept on the device,
  `ProfileStore.confirmBids`, carried by a context in `ui/confirmBids.ts`): off, a bid goes as soon
  as its strain (or Pass, X, XX) is tapped, with no Submit and no meaning shown first: faster, at
  the risk of a slip, and no bot hint (the review still compares every bid). A "?" (`HelpTip`) by
  the box's heading explains both ways. Off, the practice dialog warns that you won't see what a bid
  means or whether the bot agrees, with a **Turn on** button (the switch itself is only in the
  avatar menu during a game).
- **What a bid means, during the bidding:** tapping any call in the auction shades it and shows
  its meaning, and what the bidding had shown before it, in place under the auction ("What West's
  1♥ means", × to close; `CallMeaning` in
  `BiddingReview.tsx`), not in a dialog, so the auction and your hand stay in view. Meanings only,
  never a bot's reason.
- **Ending the auction:** three passes after a bid put the contract and declarer in the result
  (the backend works them out with `auctionResult`), and the play table takes over. Four passes
  save the board as passed out; the finished auction stays on screen for 3 seconds, like the play
  table at the end. During the play, the contract in the status strip opens the auction.
- **Bots bid by themselves:** the owner's device makes their calls after a short pause, with
  EPBot (Edward Piwowar's bidding engine, in WebAssembly; see [BOT.md](BOT.md)). The backend checks
  them like anyone's. Until EPBot has loaded (a 2 MB download, the first time) the bots wait; if it
  can't load, the turn line says so.
- **Stored as:** the board's result row with `on_devices` set and an empty contract while it's
  being bid, and a `calls` row per call (migration 0007). The calls stay with the board's cards
  through the play, and after it: the snapshot sends every board's auction, for the bidding review
  (the Bidding tab under the result; during the play, the contract opens it with meanings only). Starting a board's auction again replaces its calls.
- No alerts or explanations yet (see "Convention cards and alerts" in the backlog).

- The board screen becomes the play table: the join code and tally on top, then a status strip
  (the contract, whose turn it is, and tricks for each side, with a line below about the table: a
  claim and answering it, playing for your bot partner, how the play went), the partner's edge on
  top, left and right opponents beside the trick, and your hand at the bottom. Opponents show only
  their name and card count. Whose turn it is sits in a fixed-size place centred between the
  contract and the tricks ("East's turn", "Your turn", "Dummy's turn"); when it's yours (your hand,
  or dummy's when you're declarer) it's bold primary text with the pulsing `TurnDot` (still if the
  device asks for reduced motion). Not a filled box: that read as a button. The strip never changes
  height, so your cards don't move under your finger as turns change.
- **Play and Submit are pinned to the bottom** (the `Screen` footer), with one line above them
  about your own card or bid: why it can't go ("Follow suit…", a refused card or bid), "Sending
  your bid…", or else the bot hint (and, bidding, what the bid means). Messages about you sit where
  you act; the line under the strip is for the table. No "Playing your card…": the card is
  already on the table while it's sent. No tick for an only card raised for you: there was no choice.
- **Dummy** goes down after the opening lead. Declarer's dummy is always partner, so it's opposite
  only when you're declarer: a short fan you tap to play from. On your left or right (you're
  defending) it's a read-only suit-per-row list, never rotated. Declarer plays dummy's cards;
  dummy's player only watches, with their own cards at the bottom. Dummy's player can tap **Show
  hand** in declarer's box to see declarer's cards (not strict bridge; hidden again each board).
- **A bot declarer with a person as dummy:** that person plays the contract for it (always, no
  option: nobody wants to watch a bot play their contract). `declaringPlayer` in `core/play.ts`
  decides who plays the declaring side's cards, for the devices and the backend alike. Their hand
  stays at the bottom (it's dummy), the bot's hand is face up at the top from the start ("North
  (bot), declarer: you're playing these cards"), the turn box says "Your turn (North)" or "Your
  turn (dummy)", and they claim and answer claims as declarer. Other devices show "North's turn
  (Ann)". The contract stays the bot's for the score.
- **Other seats** you can't see into show the player's name, the card count and that many
  cards face down (`CardBacksFan` in `components/Hand.tsx`: the same card shape and proportions as
  dummy's fan, sized for 13 across the box, so a card keeps its size as the hand shrinks).
- **Tap to pick, then Play** (as a bid and Submit): a picked card lifts without coming to the
  front, and a contained **Play 7♠** button under your hand plays it ("from dummy" for dummy's
  card), with Claim beside it. Tapping a card never plays it. Unplayable cards are greyed out and say
  why when tapped. No undo (a card shown to partner can't be taken back). In practice, "✓ The
  bot would play this too" shows under the button when the pick matches the bot's card
  (`decideCard`, worked out as your turn starts).
- **Swipe to play:** swiping a card towards the table, up from your hand and down from a hand at the
  top (dummy, or a bot declarer's you're playing; `towards` in `HandTiles`'s `play`) (pointer events, so a finger, mouse or pen
  alike) plays it at once: it follows the pointer, and let go past 40% of its height it's played;
  short of that it drops back. A press that barely moves is still a tap. No double-tap to play
  (Marc's call: too easy to do by accident). Keyboard users pick and press Play.
- **Only your last card plays itself:** after 700 ms, for declarer's dummy too; everyone has one
  card, so there's nothing to give away. A lead waits for the trick just won to turn over. Earlier,
  an only legal card (your only one in the suit led) is picked for you but waits for you to tap
  Play: playing it at once was a tell (feedback, Nov 2026). The bots take 1.5 seconds a card (2 felt slow and 1 rushed, feedback Dec 2026), 2.5 seconds
  to lead to a new trick (the trick just won stays face up till the lead lands), and 700 ms for the
  last card.
- **Dummy watching a person play** sees their own hand one suit per line (`Hand`), the same as
  partner's hand under Show hand: they never pick a card, and the list is easier to read. Anyone
  playing a hand gets the row of cards (`HandTiles`) to pick from.
- **Whose turn:** the seat box that plays next has a light green tint (`palette.turn`), a doubled
  green border and the pulsing `TurnDot` on its title, the same dot as beside "Your turn" in the
  `TurnStrip`. Not MUI's grey `action.selected`, which players read as greyed out.
- **Cards and bids aren't selectable text** (`.no-select` in `theme.ts`): Chrome on Android looks
  up tapped text ("Touch to Search") when it isn't a button, as your cards are when it isn't your
  turn.
- **Seat boxes:** the left and right boxes stretch to the same height (a dummy there is much
  taller than a closed hand), with the trick centred between them. Each box's header sits at the
  top, centred: the title ("Dummy: West") in `subtitle2`, and under it who's there ("Bot"), with no
  card count (it's the same for everyone but those who've played to the trick, which the trick
  shows). The cards are centred top to bottom in the rest. A dummy on your left or right is a
  suit-per-row list (`Hand` size "side"): cards 10% bigger than body text and suits bigger still,
  so ♣ and ♠ are easy to tell apart across the table. On a phone, screens have 8px side margins
  (`MuiContainer` in `theme.ts`) to give these boxes room for a long suit on one line.
- **Readable suits at small sizes** (replacing the old Green clubs switch): where suits are small,
  the symbol is drawn bigger than the ranks beside it: the trick's cards (`PlayingCard`: a 20px rank
  over a 34px suit, like a real card's pip), the hand diagrams (`Hand` size "diagram", suits 15%
  bigger) and the side dummy. A bigger symbol gets a line height scaled to match its row, so it's
  centred on the ranks. The auction's calls are `h6` (20px).
- **The trick:** a fixed-size compass in the middle. The cards (52×72px) are bigger than their
  places, so neighbours overlap a little at the corners, as on a real table: yours on top, then the
  two opponents', then partner's, so each covers only the bottom corners of the one under it and
  every rank and suit stays in view (`trickTableSx` and `trickPlaceSx` in `PlayingCard.tsx`, shared
  with the play review's replay). Friendlier than tournament rules: a finished
  trick shows face up for 3 seconds (`TURN_OVER_MS`; 2 was too short, players kept reopening it),
  then goes face down onto the pile (or as soon as anyone plays to the next trick). A bot's lead
  takes those 3 seconds as its pause (not 3 and then its 2), so it lands as the table clears. The pile sits in a fixed-height row under the trick row (`TrickRow`), so nothing
  below moves: a small, tightly overlapped fan of card backs, one per trick played. It's the button:
  anyone, dummy included, can tap it at any time to turn the last trick face up in the middle (the
  current trick's cards are hidden meanwhile); tapping it again goes back. While you're looking
  back, your cards can't be picked and Play and Claim are greyed out, so nobody plays without seeing
  the trick; a card picked before stays picked. (During a trick's 3 seconds face up as it's won,
  nothing is blocked: playing to the next trick closes it.) Beside
  it, "← Tap to review last trick" while closed, nothing while open, and, when it's your turn and
  you're looking back, the whole row becomes one warning-coloured button, without the pile: "It's
  your turn to play to trick 3. Tap here to close trick 2." Before any trick is won the row says who led trick 1. The board's last trick
  stays face up, and can be hidden and shown the same way.
- **Bot hints:** the bidding and play ticks above. No setting (there was a switch, but players
  didn't find it, and hints in a game against people are an unfair edge): always on in practice,
  when everyone else at the table is a bot, and never otherwise. `App.tsx` works it out from the
  players and a React context (`ui/botHints.ts`) carries it to both screens. A swiped card, or one
  that plays itself, gets no hint.
- **Claims:** a player (not dummy) claims how many of the tricks left their side will take. Their
  hand is shown to everyone and play stops. The claimer's opponents answer, but never dummy: when a
  defender claims, declarer answers alone. One refusal ends the claim and play goes on; the
  claimer can take it back until it's accepted. A claim that passed you by (you neither made nor
  answered it: your partner's, or any while you're dummy; `claimPassedBy` in `core/play.ts`) and
  ended the board holds the finished table on your screen, the claimer's cards face up and "North
  claimed the last 4 tricks; East and West accepted", until you tap **Continue** (asked for, Dec
  2026: a bot partner's claim, accepted by bot opponents within a second, ended the board before
  you could take it in). Only your screen waits; the table moving to another board ends it.
- **The end:** the last card or an accepted claim saves the result straight away: the backend
  works out the tricks with `core/play.ts` (`finalTricks`) and pushes it like any result, entered
  by whoever ended the play. Each device keeps the finished table on screen for 3 seconds, with
  the outcome in the status strip ("Game down 1: 9 tricks"), then shows the result screen (or, after
  a claim that passed you by, until you tap Continue: see Claims). A wrong result is corrected as usual.

**End game:** the owner can end the game (the API has it; there's no button for it yet).

### Decisions made

1. **Seats start out random and the owner can swap them.** In either game mode, the owner can
   accept the initial seats or match the places people already occupy at the table.
2. **The owner runs the table.** (This replaced "no owner-only powers after setup", after the
   first real game: with everyone able to enter results and look at the analysis, it lost the feel
   of an in-person game, and people got lost moving through the boards on their own.) The creator is
   the game's owner: they assign seats, enter and correct results, move the table from board to
   board, and end or delete the game. Everyone else can look at the score, the field and the tally.
   Being the owner belongs to the seat, so it moves with a seat request: a new device for the owner,
   or whoever takes over the owner's seat. A seat request is allowed straight away when nobody is
   connected to answer it, so an owner whose only device died can always get back in.
3. **Disconnected is not "left".** Phones die and lock, laptops sleep; nobody remembers to tap Leave. With push,
   the game knows who is connected and shows a disconnected player's name greyed out, with a no-signal icon.
   - **Same device:** reopening the app or link puts you back in your seat and catches up on missed
     results.
   - **Different device, or a new player:** join with the code; the game is full, so you pick
     whose seat you're taking (your own, if you're changing devices) and tap **Join as
     replacement** (in the lobby, the owner's seat is offered as "Join as Marc (owner)"). Everyone
     connected gets Allow / Deny, the first answer wins, and everyone is told the outcome ("Dana has
     replaced Joe", "Marc has moved to another device"). When nobody is connected, it's allowed at
     once. Allowed: the new device's key and name take the seat and its results, the old key stops
     working, and the old device is sent Home. Requests lapse after 10 minutes; at most 5 wait per
     game.
   - **Leave game** during play only leaves on that device: the seat stays yours, and joining
     again with the code goes straight back to it. It does not end the game.
4. **Rounding.** The two sides' matchpoints always add to exactly 100 with our formula (every table
   you beat, they lost to, and ties count half for both). For display, round your side and show the
   other side as 100 minus that, so "50.5 / 49.5" never shows as "51 / 50".

### Practice with bots

**Practice with bots** on Home: you as South, bots in the other three seats (`POST
/api/events/practice`). The game is either **random deals** (36 boards dealt on the device by
`providers/randomGame.ts`, with the usual dealer and vulnerability rotation, no field and no double
dummy) or an imported game file, to compare with its field; the request must send one. No lobby: the
seats are set and the first board's auction starts at once. **Bidding and play** (the default; game
type `devices`) bids and plays each board on the devices. In **bidding only** (game type
`bidding`) each board is only bid: when the auction ends, the backend scores the contract with the game file's double-dummy tricks (a board
without them ends with just its contract, unscored), and the result screen shows the bidding
review inline: the auction with every call tappable for its meaning and reason, and your calls
compared with the bot's. You always bid and play your own seat; the "Bots bid for me" switch (the
bots taking your seat too) was removed, since the reviews already show what the bots would do. The goals, design and stages are in [BOT.md](BOT.md).

**Replay board** (asked for after the reviews, Dec 2026): on the result screen, beside Next board
(and on the last board too), an outlined button plays the board again from its auction (`POST
/boards/:board/replay`, reusing `startAuction`: its calls, cards and claim go). Practice only
(every other player a bot, checked by the backend), so nobody else's result changes; no
confirmation, as the reviews are what you just read. The new result replaces the old, in the tally
too: it's practice, and keeping every attempt would need a results table keyed by attempt.

### New partners and your game history

Switching partners partway through an evening (feedback, Nov 2026) is done without a tally that
spans partnerships: each partnership plays its own game, and each person's history adds them up.

- **New partners** (owner, on the result screen of an online game with other people, beside Next
  board): after a confirmation, `POST /events/:code/continue` ends the game and starts a new one
  from the next board with the same boards; the owner lands in its lobby. Everyone else's screen
  turns into "New partners" with **Join the new game** (an ordinary join), and the owner sets the
  new seats in the lobby as usual. One way: the old game is over. Chosen over moving every device
  into its new seat automatically (each device needs a new secret player ID, so that's much harder);
  try this first.
- **Your games** (avatar menu): the last 20 online games played with other people on this device,
  newest first (`ProfileStore.gameHistory`, in the profile). Each entry is updated after every board
  (`Play.tsx`): start time (the snapshot's `createdAt`), your side's net (the result screen's
  running tally, `tally.margin`) and boards played, partner and opponents (bots marked). Practice
  and real-cards games aren't recorded. **Clear history** empties it. Per device for now; if
  sign-in comes, the same entries could live in a profile.

### Bidding systems

Each player's bidding system (SAYC or 2/1 game forcing, with the choices it leaves open set their
way) is kept on their device (`ProfileStore.biddingSystem`) and sent as `system` when they create,
join or practise. Besides the page's choices, a card can turn off conventions one at a time
(`conventions`: the switches in `core/bidding/conventions.ts`, by EPBot's name, only the ones the
harness has checked). Levels are cards made from these (`core/bidding/levels.ts`): Basic, Intermediate
and Advanced (EPBot's card as it comes); a card stores no level, and `closestLevel` sums it up as
the level it's fewest changes from. A device has no card until one is chosen
(`hasBiddingSystem`); until then it bids by Basic SAYC. The first time a player is about to bid
with bots or other devices (practice, or starting or joining a game not played with real cards), "How
do you play?" (`ui/components/HowDoYouPlayDialog.tsx`, through `askCard` in `App.tsx`) asks for a
system and a level, SAYC and Basic picked; "Save and continue" saves the card and carries on, and
backing out starts nothing. Until then Home's card line says "Choose" (tapping it asks the
same question, with just "Save"). Profiles saved before this hold the card
they played by, so they count as chosen. The backend checks it with `parseSystemSettings` (anything not allowed falls back
to the system's card as it comes, so settings from before EPBot read as SAYC) and stores it on the
player; it's fixed from then on, and it's in the snapshot (`PublicPlayer.system`: not secret,
opponents may know your agreements). Each side bids by one card (`tableSystems` in
`session/session.ts`): the owner's on the owner's side, else the first person on that side to
join; a side of bots bids by the owner's card (so a newcomer's bot opponents play what they know),
and SAYC as it comes only when the owner sent none. When a player's side bids by their partner's card and
theirs differs, they're told as the game starts, with how it differs (`sideCardNotice` in
`ui/cardWords.ts`, from `differences` in `core/bidding/levels.ts`) and a button to see it; seats are
only set when the game starts, so the lobby can't say this, and shows only the card you brought.
During that game the Bidding system page (from the menu, or the notice's button) opens on the
partner's card in a read-only tab of its own ("Ann's card", `partnerCard`), before My card and Add
more, so the player can see what they're playing; its warnings say each thing that applies (their
side uses Ann's card; their own card has changed since they joined).
Home shows your card on one line ("Bidding system: SAYC · Basic ✎"), opening the page. The
bidding review doesn't name the convention a call comes from: EPBot reports a call's meaning (a
label and what it shows) but not its convention, and working it out by reading the auction again
with each convention off in turn was too fragile, so it was removed (Dec 2026). Revisit if a later
EPBot names conventions. EPBot reads and chooses each call by the card of the side making it
(`epbotCard` in `core/bidding/system.ts` turns a card into EPBot's system and conventions). The
Bidding system page edits your card (from the avatar menu and the practice screen) or shows a
game's two cards, read-only (from a bidding review). At the top, the system and a read-only summary
(`ui/cardWords.ts`: "SAYC · Basic + 2 changes", tappable for what it means). Then two views: "My card"
(the choices, what's on, and what you've turned off from your level, marked) and "Add more" (what's
off, the next level's first); each line has its name (a text button: a pop-up says what it means),
level dots in a column on the right (`controls/LevelDots`) and a switch, and stays in its view until you change views. Leads and signals
follow; "Start over from a level…" sits at the bottom and says what it would change first. "Also
played" lists what EPBot plays that isn't a switch, under the page's headings, each tappable.
EPBot gives only names, so the words are ours (`ui/conventionWords.ts`), written from what EPBot did
with each convention on and off over 900 deals; a test checks every listed one has words. EPBot's
card-play signals are left out (our card-play bots don't use them). "Over their 1NT: Natural" is all
three of EPBot's 1NT defences turned off.

### Double dummy in the browser

DDS (the double-dummy solver, Apache 2.0) is compiled to WebAssembly and committed in
`frontend/src/dds/` (rebuilding: its README). `services.ts` wires `doubleDummy`, a pool of up to 4
Web Workers started on first use, behind `DoubleDummySolver` (`core/doubleDummy.ts`), so core code
uses it without knowing about workers. It's used for the bots' card play (see [BOT.md](BOT.md)),
for the double dummy and optimal contract after each board (above), and to score
bidding-practice contracts whose game file has no double dummy: the
owner's device solves the contract and saves the result with `PUT /boards/:board`. The backend never
runs it (its CPU allowance per request is far too small).

### Bots at the table

Practice games (and dev test players) put bots in seats, and the owner of an online game can add
them in the lobby with **Add a bot** (one tap per place, each with a **Remove** beside it, like a
player without the app in a real-cards game; not offered in real-cards games, since a bot can't hold
real cards). Bots are never shown as away: they have no device. A "Start demo game" on Home (the made-up
demo game from board 9, with bots, played with real cards) was removed once practice and importing
from a phone covered trying the app alone.

Bots are marked (`players.is_bot`, `isBot` in the snapshot; migration 0006). When a board's cards
are played on the devices, the creator's device plays the bots' cards after a two-second pause,
chosen by sampling with double dummy (`core/cardplay/`, see [BOT.md](BOT.md); the simple rules in
`core/bot.ts` where double dummy isn't available); the backend lets the creator play a bot's turn,
and a bot declarer's dummy. The creator's device also answers claims for bots (each bot checks the
claim on its deals first) and claims for them (when their side's tricks are certain).
The same goes for dev test players. A person who takes over a bot's seat stops being a bot.

### Dev mode: simulated players

- **Fill with test players** (dev builds only, real-cards games; online games have Add a bot): a
  lobby button that fills the empty places with bots (each just named "Bot") so a game starts immediately and every board can be played from one device. Nothing else
  is needed from the test players: the owner enters the results and moves the table on.
- **Several identities in one browser:** a dev-only URL option `?as=2` gives a tab its own player
  ID, so four tabs side by side behave like four players' devices for testing live sync.
### Not now

Solo practice on one device (the original local-only app) was **removed**: the app is for exactly
4 people playing a shared game.

## Backend: Cloudflare Workers + D1

The backend is required: every game is a shared game that one person sets up and the other three
join with a code. There is no local-only mode.

### Why Cloudflare

- Free at this scale: a busy evening is under 10% of the free plan's 100,000 API requests per day,
  and a few dozen database writes against 100,000 per day.
- The database (D1, which is SQLite) is reachable **only** through this app's Worker, never from the
  internet, and it's separate from any other app's data.
- No server to keep running and no cold starts: the Worker runs per request.
- TypeScript, like the frontend, so the backend reuses the same rules code (`core/`) for validation.

Rejected: Azure Static Web Apps + Functions on the shared Postgres (would expose a database used by
other apps), Supabase (free projects pause after 7 days idle), Firebase (security rules become the
whole security model; NoSQL data model).

### How it fits the existing code

The frontend talks to the backend through `services.ts` only. The session store becomes a
remote store (results read and written through the API, with `subscribe(onChange)` for pushed
updates); the game comes from the event it was created with. The local-only session store and the
bundled-games list are removed along with solo play.

### Concepts

- **Event**: one evening's shared game. Created from a game file (PBN or our JSON) by its host.
  Identified by a **join code** (8 characters from an unambiguous alphabet, e.g. `K7PM-3QXT`).
- **Table**: tables 1..n at the event. Each table plays the boards and records one result per board.
  The first version has exactly one table of 4 (see "Shared game UX").
- **Player**: a device that joined, with a display name, a table and a seat (assigned by the app
  once seats are assigned). Identified by a random player ID kept on the device. No accounts.

### Database (D1)

The schema is `backend/migrations/0001_init.sql`. In short:

- **events**: `code` (join code), `title`, `game_json` (the normalised game file), `start_board`,
  `status` (`lobby` → `playing` → `ended`), `mode` (`cards` or `devices`; migration 0008),
  `bidding_only` (bidding practice: reported as mode `bidding`, since SQLite can't widen `mode`'s
  CHECK; migration 0009),
  `current_board` (the board the table is on; NULL means the start board), `created_at`,
  `expires_at` (30 days), `continued_in` (the join code of the game the owner carried on in with
  new partners; migration 0011).
- **players**: `player_id` (the device's secret key), `slot` (public handle 1–4, in join order),
  `name`, `is_creator` (the owner), `is_bot`, `system_json` (their bidding system, checked with
  `parseSystemSettings`; NULL for SAYC as it comes; migration 0010), `no_app` (a player without the app: their key is
  never handed out), `seat` (assigned when play starts).
- **results**: one row per board per table: `contract`, `declarer`, `tricks`, `entered_by` (slot),
  `updated_at`, `on_devices` (the cards are played on the devices; with `tricks` NULL the board is
  being played right now). A skipped board has `contract = 'SKIP'`, no tricks and `on_devices = 0`.
- **plays** (`0004_card_play.sql`): each card played on the devices, in order: `board`, `seq`
  (1–52), `seat` (dummy's when declarer plays it), `card` ("SA"). The snapshot sends every board's
  cards, finished boards' too, for the play review (stage 5 in [BOT.md](BOT.md)); starting a board
  again deletes them.
- **claims** (`0005_claims.sql`): at most one per board: `seat`, `tricks` (of those left, for the
  claimer's side), `accepted_by` (seats, e.g. "EW"). Refused or taken back: deleted.

One result per table per board: the owner enters or corrects it, and everyone sees the same result. Scores, matchpoints and tallies are **not stored**; every device computes them from the
results with `core/`, exactly as before.

### API

All under `/api`, JSON in and out. The request and response types are in
`backend/src/api-types.ts`, which the frontend imports too.

**Identity:** creating or joining returns a secret `playerId`. The device keeps it and sends it as
the `X-Player-Id` header. Other players only ever see a public `slot` (1–4). The creator is simply
the player with `isCreator`; there's no separate host key.

| Method and path | Who | Does |
|---|---|---|
| `POST /api/events` | Anyone | Create a game from a game file: `{ name, game, startBoard, mode }` (`mode`: `cards` or `devices`, required) → `{ code, playerId, slot }`. The creator is slot 1, and the owner |
| `GET /api/events/:code` | Anyone with the code | Snapshot: title, status, mode, current board, game, players (with seats, who's connected and who has no app), results, the cards and claim on a board being played on the devices, and `you` if your player ID was sent |
| `POST /api/events/:code/players` | Anyone with the code | Join the lobby: `{ name }` → `{ code, playerId, slot }`. Closed once play starts or with 4 players |
| `POST /api/events/:code/players/no-app` | Owner | Real-cards games, in the lobby: add a player without the app, `{ name }` → `{ slot }` |
| `DELETE /api/events/:code/players/no-app/:slot` | Owner | In the lobby: take a player without the app back out |
| `POST /api/events/:code/players/bot` | Owner | Online games, in the lobby: add a bot (named "Bot") in the next free place → `{ slot }` |
| `DELETE /api/events/:code/players/bot/:slot` | Owner | In the lobby: take a bot back out |
| `PUT /api/events/:code/current` | Owner | `{ board }`: move the table to a board; pushed to everyone as `board`. On the devices, starts its auction (refused while another board is being played) |
| `POST /api/events/:code/skip-board` | Owner | `{ board }`: skip the current unscored board, in any kind of game (mid-auction or mid-play too, clearing its calls, cards and claim). Stores `SKIP` with no tricks, moves on if there's another board, pushes `boardSkipped`, and in a game played on the devices starts the next board. |
| `DELETE /api/events/:code/players/me` | A player | Leave the lobby (frees the place). If the creator leaves the lobby, the game is cancelled |
| `POST /api/events/:code/partnerships` | Owner | `{ seats: { N, E, S, W } }` (one player slot per seat) or `{ random: true }`. Assigns seats and starts play. Online, starts the first auction. Older clients can send `{ partnerSlot }`. |
| `PUT /api/events/:code/boards/:board` | Owner | Save or correct a result: `{ contract, declarer, tricks }`. `tricks: null` saves just the contract (bidding over, play not); passed out is always complete |
| `POST /api/events/:code/requests` | Anyone with the code | Ask to take over a player's seat (lobby or play), `{ name, slot }` → `{ requestId, playerId, status }`: `allowed` at once when nobody is connected, else `pending` |
| `GET /api/events/:code/requests/:id` | The requester (its `playerId`) | `{ status }`: pending, allowed, denied, cancelled or expired (10 minutes) |
| `DELETE /api/events/:code/requests/:id` | The requester | Withdraw the request |
| `POST /api/events/:code/requests/:id/answer` | A player | `{ allow }`. First answer wins. Allowing gives the seat (and its results) the requester's key and name; the old key stops working and the old device is disconnected |
| `POST /api/events/:code/boards/:board/play` | Owner | Start a board on the devices by hand: its auction, or its cards when the contract is already in (one board at a time) |
| `POST /api/events/:code/boards/:board/replay` | Owner | Practice only (every other player a bot): play the table's finished board again from its auction; its calls, cards and claim go, and the new result replaces the old |
| `POST /api/events/:code/boards/:board/calls` | The player whose turn it is (the creator for a bot) | `{ seq, call }`: make a call ("1H", "3NT", "PASS", "X", "XX"). `seq` is its number in the auction, so a double tap can't call twice. Checked with `core/auction.ts`; the last pass saves the contract (or the passed-out result) |
| `POST /api/events/:code/boards/:board/cards` | The player whose turn it is (declarer for dummy) | `{ seq, card }`: play a card. `seq` is its number on the board, so a double tap can't play twice. Checked with `core/play.ts` |
| `POST /api/events/:code/boards/:board/claim` | A player, not dummy (the owner for a bot) | `{ tricks, seat? }`: claim that many of the tricks left (`seat`: the bot's). Play stops until it's answered |
| `POST /api/events/:code/boards/:board/claim/answer` | The claimer's opponents, not dummy (the owner for a bot) | `{ accept, seat? }`. A refusal ends the claim |
| `DELETE /api/events/:code/boards/:board/claim` | The claimer | Take the claim back (until it's accepted) |
| `GET /api/events/:code/results?since=` | A player | Results changed at or after a timestamp, and the current board (catching up after a reconnect) |
| `POST /api/events/:code/continue` | Owner | New partners: online games with other people in them (not practice), between boards, with a board left. Ends this game (`ended`, with `continuedIn` set in the snapshot, pushed as `status`) and creates a new one from the next board, same boards and mode, with the owner as its owner → `{ code, playerId, slot }`. One way |
| `POST /api/events/:code/end` | Owner | End the game |
| `DELETE /api/events/:code` | Owner | Delete the game and its results |
| `POST /api/events/:code/live-ticket` | A player | `{ ticket }`: a single-use pass to open the WebSocket, valid for a minute. Browsers can't send headers on a WebSocket, and the secret `playerId` mustn't appear in an address (addresses end up in logs) |
| `GET /api/events/:code/live?ticket=` | A player (with a pass) | WebSocket for pushed updates |
| `POST /api/events/:code/test-players` | Dev only | Fill the empty places with test players |
| `POST /api/events/practice` | Anyone | `{ name, game, startBoard?, system?, play? }` → practice: you as South with three bots, bidding only (or, with `play`, bid and played on the devices), on `game` (random deals or an imported game), from its first board unless `startBoard` says otherwise |

Every write is validated in the Worker with the same `core/` functions the frontend uses (contract
parses, tricks 0–13, board exists in the game). Errors come back as `{ "error": "message" }` with
a 400, 403, 404 or 409 status.

**Pushed messages** (`PushMessage` in `api-types.ts`): `result` (a saved result), `players`
(someone joined, left or got a seat: refetch the snapshot), `status` (playing or ended),
`presence` (which slots are connected), `play` (a card played on a device), `claim` (a claim
made or answered; null when refused or taken back), `request` (someone asks for a seat), `requestClosed` (it
was allowed, denied or withdrawn; the table is told "Dana has replaced Joe", "Marc has moved to
another device" or "Ann didn't let Dana replace Joe"), `deleted`.

**Updates:** pushed by the game's Durable Object; see the decision below.

### Decided: push, via a Durable Object notifier (option B)

Options considered:

| Option | How it works | Pros | Cons |
|---|---|---|---|
| **A. Polling** | Devices call `GET /results?since=` every 5 s while open, plus immediately after saving and when returning to the app | Simplest: only Workers + D1; easy to debug | Up to ~5 s delay; many no-change requests (still ~10% of the free quota) |
| **B. D1 + Durable Object notifier** | Saves go to D1 as in A; the Worker then tells the event's Durable Object, which pushes the change over WebSockets to every device | Instant updates; additive to A (no rewrite); D1 stays the store of record and is easy to query | One more concept (Durable Objects, WebSockets); reconnect handling |
| **C. Durable Object per event as the store** | Each event's Durable Object keeps its own results in its built-in SQLite and broadcasts changes; no D1 | Instant; simplest infrastructure (no shared database); the join code maps straight to the object | Moving from A or B to C later means rewriting the storage layer |

**Whichever is chosen:**

- The frontend uses `SessionStore.subscribe(onChange)` and never polls directly. Polling or a
  WebSocket is an implementation detail inside the store.
- The `results?since=` catch-up endpoint exists. Phones and laptops sleep and drop sockets, so a push client
  must resync after reconnecting anyway.

**Upgrade paths:** A → B is additive: a small Durable Object class, one notify call in the save
endpoint, a WebSocket route, and one frontend file. A or B → C rewrites the backend's storage
layer (events only live 30 days, so moving data is small). **Choose C now if it's the likely end
state.**

### Security

- Join codes are 8 characters from a 31-symbol alphabet (~40 bits), so they can't be found by
  guessing. (Rate-limiting failed lookups is in the backlog.)
- A player's `playerId` is a random UUID, never shown to other players; it's the only way to act as
  that player.
- Only the owner can assign seats, enter results, move the table on, or end or delete the
  game. Anyone with the code can ask for a seat; with nobody connected it's granted at once.
- Events and their results expire 30 days after creation: expired games are treated as not found
  at once, and a nightly clean-up deletes them (03:00 UTC, logged).
- Data stored: display names chosen by players, and bridge results. No emails, no accounts.
- The dev-only test-players endpoint is off unless `ALLOW_TEST_PLAYERS` is `true` (only
  `npm run dev` turns it on).
- Same origin in production (the Worker serves the frontend and the API), so no CORS.

### Repo layout

```
bridge/
├── frontend/                 the frontend; `npm run dev` here starts the frontend and backend together
├── backend/                  the backend: the Worker
│   ├── src/index.ts          routes (Hono)
│   ├── src/api-types.ts      request/response/push types, shared with the frontend
│   ├── src/db.ts             all SQL
│   ├── src/hub.ts            EventHub Durable Object: WebSockets, presence, push
│   ├── src/seats.ts          manual and random seat assignment
│   ├── src/ids.ts            join codes and player IDs
│   ├── migrations/           D1 schema migrations (0001_init.sql, ...)
│   ├── test/                 API tests, run inside the Workers runtime
│   └── wrangler.jsonc        Worker config: D1 and Durable Object bindings
```

The backend imports `frontend/src/core` (scoring rules) and `frontend/src/providers/gameFile.ts`
(game file validation) directly. If that cross-folder import gets awkward, move them to a
top-level `shared/` package.

### Running it locally

Nothing on Cloudflare is needed: Wrangler runs the Worker, its Durable Objects and a local SQLite
copy of D1 on your machine.

```bash
cd backend && npm install
cd ../frontend && npm install
npm run dev     # starts the backend (:8787, with a local database) and the frontend (:5185)
```

`npm run dev` applies any new database migrations first, then starts both, with their output
labelled `[backend]` and `[frontend]`. The frontend's dev server forwards `/api` (including
WebSockets) to the backend, so other devices on your Wi-Fi only need the frontend's address. `npm run dev:frontend` starts the frontend alone.

The local database lives in `backend/.wrangler/` (gitignored); delete that folder to start fresh.
Backend tests: `cd backend && npm test`.

### Deploying

One Worker serves everything: the API under `/api`, and the built frontend (`frontend/dist`) for
every other path (`assets` in `backend/wrangler.jsonc`). Free Cloudflare plan: Workers, D1 and
SQLite-backed Durable Objects are all included.

The steps (releasing an update, fixing a failed deploy, logs, and first-time setup) are under
"Deploying" in the [README](../README.md). Merging into `main` deploys: GitHub Actions runs every
check, then `npm run deploy`, then checks the live site, and puts the previous version back if that
fails. `npm run deploy` builds the frontend,
applies new database migrations to the live database, then uploads the Worker and the frontend.
Games in progress carry on: the database isn't touched except by new migrations. The nightly
clean-up's schedule (`triggers` in `wrangler.jsonc`) is set by the same deploy.

In the live app, dev mode is off: no "Fill with test players" button, `?as=` is ignored, and the
backend refuses the test-players endpoint (`ALLOW_TEST_PLAYERS` is "false").

A custom domain (for example a subdomain of `navia-apps.com`, or a new domain) can be attached later
in the Cloudflare dashboard without code changes.

## Ideas and parked work

This file describes the existing app. What's left to build is in [BACKLOG.md](BACKLOG.md).

## Working notes for a new session

Context carried over from earlier sessions, so a new session starts with it:

- **How Marc likes to work:** he asks, from his phone or PC, and doesn't review changes: they're
  built, checked and released, then he gets a short summary with screenshots ("How changes are made"
  in AGENTS.md, decided 24 December 2026). Prefers practical, concrete examples over abstract
  explanations.
- **His environment:** Windows, VS Code, Git Bash (README commands are bash). The frontend runs
  on **port 5185** (fixed, `strictPort`) so it doesn't clash with his other apps; the backend on
  8787. The VS Code task that starts both is **"start bridge app"** (Ctrl+Shift+B); **"Start
  frontend"** and **"Start backend"** start one each.
- **Agent tooling limits:** sessions started remotely from his phone couldn't write into
  `.vscode/` or delete files. Sessions in the desktop app on his PC can do both (deletes via
  `git rm`, so they're recoverable).
- **UI rules he set:** MUI 9; colours, sizes and type only via the theme (MUI defaults today, light
  and dark); shared controls in `ui/controls/`; no back buttons, prefer pages and dismissable
  dialogs.
- **Data sources:**
  - The Common Game (TCG) sites sit behind Cloudflare bot protection. Don't scrape or try to get
    around it; Marc saves pages himself and imports them. He emailed TCG (via
    sara@thecommongame.com) asking for archived-set downloads with their blessing (archived sets
    only, never live games); no reply recorded yet.
  - **Importing a Common Game is a P1 scenario** (Marc, 24 December 2026): it's how most games start, on
    a phone too. Their bot protection is strong and turns away any automated visitor, so no check of
    ours can reach the real pages: the play-throughs use a stand-in. After changing anything on this
    path (the link, the saving steps, the importer), ask Marc to try it once on a phone.
  - A day's results page is at `https://thecommongame.com/Results/YYYYMMDDRank.html` (seen for 2023 and
    2024 dates in a web search; an automated check of 2026 dates was refused by the bot protection, so
    not confirmed). The 299er page's address isn't known, so the app sends people to the
    site for it.
  - The TCG page's own "Download Board N PBN" links say "download unavailable".
  - Samples in `private/`: `The Common Game Top 50 Page.html` (the regular archive's results page
    for Fri 16 Oct 2026, saved with the in-app steps; the main test page) and
    `261022HandRecord.pbn` (a hand record for a different set, 22 Oct 2026), and
    `The Common Game Top 50 Page.mht` (the results page for Mon 9 Nov 2026, saved by
    Chrome on an Android phone with ⋮ → Download: a MIME message whose first part is the page's
    HTML, stored unencoded, followed by its images and stylesheets), and
    `The Common Game Top 50 Page.webarchive` (the same page saved by Safari on an iPad: a binary
    property list whose `WebMainResource` holds the HTML as UTF-8 bytes in `WebResourceData`).
- **Hosting decisions:** Cloudflare Workers + D1 + Durable Objects, free tier; start on the free
  `bridge-replay.<account>.workers.dev` address. A custom domain later, possibly a subdomain of
  `navia-apps.com` (Marc buys domains from Cloudflare), though he may prefer a new name.
- **Branches:** work happens on `dev` (cloud sessions use a `claude/` branch); `main` is what's
  deployed. Merging a pull request into `main` deploys it; `dev` is then brought up to `main`. Big changes are staged on a
  branch of their own first (the switch to EPBot was staged on `bots`).
- **Bidding is EPBot's, not ours** (28 November 2026): our own SAYC rules were removed after EPBot
  beat them by about 2 IMPs a board head to head. Don't add bidding rules of our own; a bid we think
  wrong goes to Edward Piwowar. Marc plays SAYC and needs a SAYC engine; no paid servers while the
  app has a handful of users (so no Ben). Edward allows redistribution with no restrictions.
- **Testing several players on one computer:** all incognito windows share one storage area, so
  use different browsers or profiles (Edge, Edge incognito and a phone work); `?as=` is dev only.
- **Unused controls:** `CardList`, `ConfirmButton` and `SeatPicker` in `ui/controls/` are left over
  from solo mode; not yet decided whether to remove them.
- **Tooling notes:** npm 10 crashes resolving Vitest 4.1's optional peers, so both packages use
  Vitest 5. Workers tests use `@cloudflare/vitest-plugin` (the renamed
  `@cloudflare/vitest-pool-workers`). Dependency versions are pinned exactly.

## Common Game results page (findings)

First from a 299er-archive page for Thursday 22 Oct 2026 (since removed), then confirmed on the
regular archive's page for Friday 16 Oct 2026 (36 boards, 938 tables on board 1). The two archives
use the same markup. The 299er page's heading says "299ers Top 50 Ranking" (newer players only);
the regular page's says just "Top 50 Ranking", and includes all players; game titles add no label for it, and "(299er)" for the 299er page. The page names
the game only by its date: no set ID or session name.

- **Per board:** `<h2> Board N (10/22/26)</h2>`; dealer in `#board_setup_dealer` ("N Deals");
  vulnerability in `#board_setup_vul` ("None Vul", "N-S Vul", "E-W Vul", "Both Vul"); hands in
  `#board_N_setup_north|east|south|west`, one `<div>` per suit (spades, hearts, diamonds, clubs)
  holding the ranks with `T` for ten.
- **Results distribution:** a table per board with columns *N/S Result*, *# of Pairs*, *PCT*,
  *MP %* (rounded). Gives every N/S score and how many tables got it (board 1: 14 scores over 127
  tables), but **not the contracts**. Later boards have smaller fields (boards 34–36: 1 table).
- **Double dummy:** `#board_N_setup_dda` text, e.g. "NS 2N; EW 2♣; NS 1♠; EW 1♥; Optimal Contract
  +100: EW 3♣×−1". The first part is each strain's highest makeable contract, for the side that goes
  higher (not the full table), so we don't read it; we read the optimal contract: the score and
  each contract ("; " between; a side or one seat, × for doubled, then =, +n or −n). The
  hand-record PBN has full `DoubleDummyTricks` / `OptimumScore` / `ParContract`.
- **Expert analysis:** only on some boards (1 and 8 in that set), in `#mm_N_…` with the auction
  and a write-up; other boards only link to Bridge Winners.
- **Ignore:** the Top 50 tables (player names, clubs, and email addresses in popovers).
- Verified (22 Oct page): all 36 deals and dealers matched that set's hand-record PBN exactly.
- **Hand-record PBN** (`261022HandRecord.pbn`, BridgeComposer): deals, dealer, vulnerability,
  double dummy and par for all boards; `Event`/`Date` tags empty, but comments carry
  `%HRTitleEvent "THU 10/22/2026"` and `%HRTitleSetID "CG-2026-1085-1438"`. No results.
- Sample copies (if present) are in `private/` at the repo root, which is gitignored. Never commit
  TCG data.
