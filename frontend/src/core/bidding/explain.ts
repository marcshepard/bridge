// A call in words, for a newcomer: what it is, what it adds to what the hand had shown, and for a
// judgment call why the bot chose it. Built from what the bidding engine (EPBot) reports, with no
// table of its words: its own name for a call is used as it comes ("Stayman", "takeout double"),
// so a new or renamed label still reads as EPBot wrote it. Only its two catch-all labels are
// replaced, and if those change they simply show as written.
//
// Deliberately short: a call's line says only what that call adds ("15–17 HCP, balanced hand"),
// never the whole description from the system card (no "at most 5 cards in any suit").

import { type Call, callName } from "../auction";
import { type Strain, type Suit, STRAINS, SUITS, SUIT_SYMBOLS } from "../types";
import type { Estimate, ReadCall } from "./engine";
import { type Range, type Shown, rangeWords, unknownHand } from "./model";

/** EPBot's label for a natural call that shows the suit it names. */
const NATURAL = "bidable suit";
/** EPBot's label for a call it chose by weighing up the hand, not by a rule of the system. */
const JUDGMENT = "calculated bid";

const SUIT_WORDS: Record<Suit, string> = { S: "spades", H: "hearts", D: "diamonds", C: "clubs" };

export interface CallWords {
  /** What the call is: the engine's name for it ("Stayman", "Takeout double"), "Natural" or "Judgment call". */
  heading: string;
  /** What this call adds to what its maker had shown ("15–17 HCP, balanced hand"); null if nothing. */
  shows: string | null;
  /** The alerted call of partner's that this one answers ("Answers partner's 2♣ (Stayman)"); null if none. */
  answers: string | null;
}

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** The engine's name for a call, tidied; "Natural" or "Judgment call" for its catch-all labels. */
export function headingOf(c: ReadCall): string {
  const m = c.meaning.trim();
  if (m.toLowerCase() === NATURAL) return "Natural";
  if (m.toLowerCase() === JUDGMENT) return "Judgment call";
  // A few of its names are in capitals ("SMOLEN"); short ones are abbreviations ("NMF") and stay.
  if (m) return capital(m.replace(/\b([A-Z])([A-Z]{4,})\b/g, (_, a: string, b: string) => a + b.toLowerCase()));
  return c.call.kind === "pass" ? "Pass" : "Natural";
}

/** The bot chose this call by judgment (so its estimate can say why). */
export function isJudgment(c: ReadCall): boolean {
  return c.meaning.trim().toLowerCase() === JUDGMENT;
}

/**
 * Call `i` of an auction in words. `calls` is the auction as read so far (partner's call two
 * before, if alerted, is the one this answers). `before` is what its maker had shown before it: by
 * default, what its maker's previous call had shown.
 */
export function explainCall(calls: readonly ReadCall[], i: number, before?: Shown): CallWords {
  const c = calls[i]!;
  const heading = headingOf(c);
  const was = before ?? calls[i - 4]?.shown ?? unknownHand();
  const shows = shownWords(c.shown, was, heading);
  // Partner's alerted call is one this answers, unless it was itself the answer to an alerted
  // call of ours (then this call carries on our own convention: Blackwood, then the slam).
  const p = calls[i - 2];
  const mine = calls[i - 4];
  const answers =
    p && p.call.kind !== "pass" && p.alert && p.meaning.trim() && !(mine?.alert && mine.call.kind !== "pass")
      ? `Answers partner's ${callName(p.call)} (${headingOf(p)})`
      : null;
  if (c.call.kind === "pass" && heading === "Pass") return { heading: shows ? "Pass" : "Nothing more to say", shows, answers };
  return { heading, shows, answers };
}

/** A call's words in one line, for the bidding box: "NT style. 15–17 HCP, balanced hand." */
export function oneLine(w: CallWords): string {
  return [w.heading, w.shows && capital(w.shows), w.answers].filter(Boolean).join(". ") + ".";
}

const isBalanced = (s: Shown) => SUITS.every((suit) => s.len[suit][0] >= 2);
const pointsOf = (s: Shown): Range | undefined => s.strength?.find((k) => k.kind === "length")?.range;
const sameRange = (a?: Range, b?: Range) => a?.[0] === b?.[0] && a?.[1] === b?.[1];

/** A top this high is as good as none: "12+ points", not "12–29 points" (EPBot's tops run 29, 36, 37). */
const OPEN_TOP = 26;

/**
 * What `after` adds to `before`, briefly: points (HCP once the hand is shown balanced, since shape
 * then counts for nothing), "balanced hand", the suits it shows length in (3 or more cards), and
 * stoppers (not with a balanced hand just shown: a 2NT opening has them everywhere). Anything the
 * call's name (`heading`) already says is left out ("5+ ♠" after "5+ ♠", a stopper after "Cue bid,
 * a ♠ stopper"). Null if it adds nothing.
 */
export function shownWords(after: Shown, before: Shown = unknownHand(), heading = ""): string | null {
  const parts: string[] = [];
  const balanced = isBalanced(after);
  const pts = pointsOf(after);
  if (pts && !sameRange(pts, pointsOf(before))) parts.push(rangeWords(pts, balanced ? "HCP" : "points", OPEN_TOP));
  if (after.hcp[0] > before.hcp[0] || after.hcp[1] < before.hcp[1]) parts.push(rangeWords(after.hcp, "HCP", OPEN_TOP));
  const newlyBalanced = balanced && !isBalanced(before);
  if (newlyBalanced && !/balanced/i.test(heading)) parts.push("balanced hand");
  for (const suit of SUITS) {
    const [lo, hi] = after.len[suit];
    const words = lo === hi ? `${lo} ${SUIT_SYMBOLS[suit]}` : `${lo}+ ${SUIT_SYMBOLS[suit]}`;
    if (lo >= 3 && lo > before.len[suit][0] && !heading.includes(words)) parts.push(words);
  }
  if (!/stopper/i.test(heading) && !newlyBalanced) {
    const stops = SUITS.filter((s) => after.stoppers?.[s] === "shown" && before.stoppers?.[s] !== "shown").map((s) => SUIT_SYMBOLS[s]);
    if (stops.length === 1) parts.push(`a ${stops[0]} stopper`);
    else if (stops.length > 1) parts.push(`stoppers in ${stops.slice(0, -1).join(", ")} and ${stops.at(-1)}`);
  }
  return parts.length ? parts.join(", ") : null;
}

/**
 * Why the bot made a judgment call, from its own estimate of each strain: "With about 27 points
 * between the two hands, the bot judged spades best: likely 3♠, maybe 4♠." Only for a bid in the
 * strain the bot rated best (otherwise the estimate doesn't explain it, as with a cue bid on the
 * way to slam); null when there's nothing it can honestly say.
 */
export function judgmentWords(call: Call, e: Estimate): string | null {
  if (call.kind !== "bid") return null;
  const best = STRAINS.reduce<Strain>((b, s) => (e[s].score > e[b].score ? s : b), "NT");
  if (best !== call.strain) return null;
  const est = e[call.strain];
  if (est.score <= 0) return `The bot expected to go down in any contract here, and judged ${callName(call)} the least costly.`;
  const [lo, hi] = est.levels;
  const likely = est.likely;
  // A bid above every level the bot thought possible isn't explained by its estimate (a raise to
  // show support, a preempt): say nothing rather than something that reads as a contradiction.
  if (likely < 1 || hi > 7 || call.level > hi) return null;
  const sym = call.strain === "NT" ? "NT" : SUIT_SYMBOLS[call.strain];
  const where = call.strain === "NT" ? "notrump" : SUIT_WORDS[call.strain];
  const at = (l: number) => `${l}${sym}`;
  const levels = hi > likely ? `${at(likely)}, maybe ${at(hi)}` : lo < likely && lo >= 1 ? `${at(likely)}, perhaps only ${at(lo)}` : at(likely);
  return `With about ${est.points} points between the two hands, the bot judged ${where} best and expected to make ${levels}.`;
}
