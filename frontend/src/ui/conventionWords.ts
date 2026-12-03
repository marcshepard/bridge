// Plain words for the conventions EPBot plays that aren't choices on the Bidding system page (its
// "Also played" list). EPBot gives only names, so these are ours, written from what EPBot actually
// did with each one on and off over 900 deals (28 November 2026), and from the convention's usual
// meaning where it never came up. Keyed by EPBot's own name; anything new in a later EPBot version
// shows under "Other" with its name only, until it's described here.

export interface ConventionWords {
  /** The page's heading it goes under. */
  group: "Notrump openings" | "Suit openings" | "Responses" | "Competition" | "Slams";
  /** What a player calls it. */
  label: string;
  /** What it means, for a learner, with an example. */
  words: string;
}

export const CONVENTION_WORDS: Record<string, ConventionWords> = {
  "1NT opening NT style": {
    group: "Notrump openings",
    label: "1NT: a balanced hand",
    words: "1NT is the usual balanced notrump opening, and partner replies with Stayman and transfers. For example, 1NT–2♦ asks you to bid 2♥.",
  },
  "1NT opening shape 5422": {
    group: "Notrump openings",
    label: "1NT with 5-4-2-2",
    words: "1NT can be opened with a five-card minor, a four-card suit and two doubletons, such as ♠95 ♥A7 ♦KQ94 ♣AQ854.",
  },
  "1N-2S transfer to clubs": {
    group: "Notrump openings",
    label: "Minor-suit transfers over 1NT",
    words: "Over 1NT, 2♠ asks opener to bid 3♣ and 3♣ asks for 3♦: a long minor, usually to play there with a weak hand.",
  },
  "1N-3C transfer to diamonds": {
    group: "Notrump openings",
    label: "Transfer to diamonds (1NT–3♣)",
    words: "Over 1NT, 3♣ asks opener to bid 3♦: a long diamond suit.",
  },
  "1N-3D natural": {
    group: "Notrump openings",
    label: "1NT–3♦ natural",
    words: "Over 1NT, 3♦ shows diamonds; it isn't a convention.",
  },
  "Minor Suit Transfers after 2NT": {
    group: "Notrump openings",
    label: "Minor-suit transfers over 2NT",
    words: "Over a 2NT opening, 3♠ transfers to clubs and 4♣ to diamonds, the same idea as the transfers over 1NT.",
  },
  Texas: {
    group: "Notrump openings",
    label: "Texas transfers",
    words: "Over 1NT, 4♦ asks opener to bid 4♥ and 4♥ asks for 4♠: a six-card or longer major, to play in game with opener declaring.",
  },
  SMOLEN: {
    group: "Notrump openings",
    label: "Smolen",
    words: "After 1NT–2♣–2♦ (no major), responder jumps to 3♥ or 3♠ in the four-card major to show five cards in the other one, forcing to game. Opener then bids the five-card major with three of it, or 3NT.",
  },
  "Super acceptance after NT": {
    group: "Notrump openings",
    label: "Super-accepting a transfer",
    words: "After 1NT–2♦ (or 2♥), opener jumps to 3 of the major instead of 2 with four of partner's major and a maximum.",
  },
  "Quantitative 4NT": {
    group: "Notrump openings",
    label: "Quantitative 4NT",
    words: "In a notrump auction with no suit agreed, 4NT invites 6NT: partner bids it with the top of their range. It isn't Blackwood.",
  },
  "Transfers if RHO bids clubs": {
    group: "Notrump openings",
    label: "Transfers on over their 2♣",
    words: "When they overcall our 1NT with 2♣, 2♦ and 2♥ are still transfers.",
  },
  "1m opening allows 5M": {
    group: "Suit openings",
    label: "1♣ or 1♦ may hold a five-card major",
    words: "With a longer minor, such as six diamonds and five spades, open the minor. So when opener rebids a major after 1♣ or 1♦, it may have five cards.",
  },
  Namyats: {
    group: "Suit openings",
    label: "Namyats",
    words: "4♣ opens a strong 4♥ and 4♦ a strong 4♠: a long, solid major with about eight tricks. A plain 4♥ or 4♠ opening is a weaker preempt.",
  },
  "4NT opening": {
    group: "Suit openings",
    label: "4NT opening",
    words: "Opening 4NT asks partner which aces they hold. It's rare.",
  },
  "1M-3M inviting": {
    group: "Responses",
    label: "Limit raises",
    words: "1♥–3♥ or 1♠–3♠: four or more trumps and about 10–12 points, inviting game.",
  },
  "Strong jump shifts 2": {
    group: "Responses",
    label: "Strong jump shifts",
    words: "Responder's jump in a new suit at the two level, such as 1♥–2♠, shows a strong hand with slam interest.",
  },
  Checkback: {
    group: "Responses",
    label: "Checkback",
    words: "After 1♣ or 1♦, a major, and 1NT, responder's 2♣ asks opener for three cards in responder's major or four in the other. For example, 1♦–1♠–1NT–2♣.",
  },
  "NMF after 2NT rebid": {
    group: "Responses",
    label: "New minor forcing after 2NT",
    words: "After 1♣ or 1♦, a major, and a 2NT rebid, responder's 3♣ asks opener about the majors.",
  },
  "Two way game tries": {
    group: "Responses",
    label: "Game tries",
    words: "After a raise, such as 1♠–2♠, a new suit asks partner to bid game if they can help in that suit.",
  },
  "Forcing 1NT": {
    group: "Responses",
    label: "Forcing 1NT",
    words: "In 2/1: 1NT over partner's 1♥ or 1♠ is forcing for one round, showing up to about 12 points.",
  },
  "Reverse Bergen": {
    group: "Responses",
    label: "Reverse Bergen raises",
    words: "In 2/1: over 1♥ or 1♠, 3♣ is a raise with four trumps and about 10–12 points and 3♦ a weaker one with about 7–9: Bergen with the two the other way round.",
  },
  "1X-(Y)-2Z forcing": {
    group: "Competition",
    label: "New suit forcing after their overcall",
    words: "When they overcall partner's opening, a new suit at the two level is forcing, as without the overcall.",
  },
  "1X-(1Y)-2Z weak": {
    group: "Competition",
    label: "Weak jump shift after their overcall",
    words: "When they overcall at the one level, a jump to two in a new suit, such as 1♣–(1♥)–2♠, is weak: a long suit and few points.",
  },
  "1X-(Y)-3Z weak": {
    group: "Competition",
    label: "Weak jump to three after their overcall",
    words: "When they overcall, a jump to three in a new suit, such as 1♣–(1♥)–3♦, is weak: a long suit and few points.",
  },
  "Fit showing jumps": {
    group: "Competition",
    label: "Fit-showing jumps",
    words: "In a competitive auction, a jump in a new suit shows that suit and support for partner's.",
  },
  "Mixed raise": {
    group: "Competition",
    label: "Mixed raise",
    words: "After partner overcalls, a jump in opener's suit shows four trumps and about 7–10 points: more than a preempt, less than a limit raise. For example, 1♣–(1♠)–Pass–(3♣).",
  },
  "Jordan Truscott 2NT": {
    group: "Competition",
    label: "Jordan 2NT",
    words: "When they double partner's opening, 2NT shows four or more trumps and a limit raise or better.",
  },
  "Support 1NT": {
    group: "Competition",
    label: "1NT as a raise after a double",
    words: "When they double, 1NT shows support for partner's suit with a weak hand (Jordan 2NT shows a stronger one).",
  },
  BROMAD: {
    group: "Competition",
    label: "Bergen raises after a double",
    words: "Bergen raises stay on when they double partner's 1♥ or 1♠.",
  },
  "Support double redouble": {
    group: "Competition",
    label: "Support doubles",
    words: "When they overcall after partner responds in a suit, opener's double shows exactly three cards in partner's suit (a redouble, after their double). For example, 1♥–Pass–1♠–(2♦)–Double.",
  },
  "Two suit takeout double": {
    group: "Competition",
    label: "Double of their two suits",
    words: "When they have bid two suits, a double asks partner to choose between the other two.",
  },
  "Unusual 1NT": {
    group: "Competition",
    label: "Unusual 1NT",
    words: "When they have bid two suits, such as 1♣–Pass–1♥, a 1NT overcall shows the other two.",
  },
  "Lebensohl after double": {
    group: "Competition",
    label: "Lebensohl after a double",
    words: "When partner doubles their weak two, 2NT asks partner to bid 3♣, to stop low with a weak hand in a long suit.",
  },
  "Lebensohl after 1m": {
    group: "Competition",
    label: "Lebensohl over a jump overcall",
    words: "When they make a jump overcall of partner's 1♣ or 1♦, 2NT asks opener to bid 3♣, to stop low with a weak hand in a long suit.",
  },
  "Strength Lawrence structure": {
    group: "Competition",
    label: "Strength Lawrence structure",
    words: "EPBot's own name for part of its system. Turning it off didn't change a single bid in 900 deals, or in the replies to 1♣, 1♥, 1NT, 2NT and 2♣ we tried, so it comes up rarely, if ever.",
  },
  "Cue bid": {
    group: "Slams",
    label: "Control bids (cuebids)",
    words: "With a trump suit agreed and slam in view, a new suit shows a control there (an ace, a king, or shortness). For example, 1♣–1♦–2♦–4♦–4♥.",
  },
  Exclusion: {
    group: "Slams",
    label: "Exclusion Blackwood",
    words: "A jump to five of a suit where you hold a void asks for key cards outside that suit.",
  },
  "5NT pick a slam": {
    group: "Slams",
    label: "5NT: pick a slam",
    words: "5NT, when it can't be asking for kings, asks partner to choose the slam.",
  },
  "King ask by 5NT": {
    group: "Slams",
    label: "5NT asks for kings",
    words: "After Blackwood, 5NT asks for kings, with all the key cards held: grand-slam interest.",
  },
  DOPI: {
    group: "Slams",
    label: "DOPI",
    words: "When they overcall our Blackwood 4NT, double shows no key card (or the first step) and pass one.",
  },
  ROPI: {
    group: "Slams",
    label: "ROPI",
    words: "When they double our Blackwood 4NT, redouble shows no key card (or the first step) and pass one.",
  },
  "Unusual 4NT": {
    group: "Slams",
    label: "Unusual 4NT",
    words: "In a competitive auction, a jump to 4NT can show two suits to compete or sacrifice in, rather than ask for key cards.",
  },
};

/**
 * EPBot's card-play signals, which our card-play bots don't use: they aren't shown in the list,
 * which is about bidding (our leads and signals are on the page as choices).
 */
export const CARD_PLAY_CONVENTIONS: ReadonlySet<string> = new Set([
  "Lavinthal from void",
  "Lavinthal on ace",
  "Lavinthal to void",
  "Mark on king",
  "Mark on queen",
  "Count signals",
  "Inverted count signals",
  "Smith Echo",
  "Reverse Smith Echo",
]);
