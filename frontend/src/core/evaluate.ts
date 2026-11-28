// Hand facts: points, shape and playing tricks. Pure functions of one hand; nothing here knows the
// auction. The card play uses them to check sampled hands against what the bidding showed.

import { hcp as hcpOf } from "./deal";
import { type Hand, type Suit, SUITS } from "./types";
import type { AdjustedStrength } from "./bidding/model";

export interface HandFacts {
  hand: Hand;
  hcp: number;
  len: Record<Suit, number>;
  /** Suit lengths, longest first, e.g. [5, 4, 2, 2]. */
  shape: number[];
  /** 4-3-3-3, 4-4-3-2 or 5-3-3-2. */
  balanced: boolean;
  /** Balanced, or 5-4-2-2 / 6-3-2-2: fine for notrump at a pinch. */
  semiBalanced: boolean;
  /** One point for each card over four in a suit. */
  lengthPoints: number;
  /**
   * Shortness for the long-suit hand once partner supports its suit: 3 for a void, 2 for a
   * singleton, 1 for a doubleton. (Raising partner's suit counts `supportPoints` instead.)
   */
  shortnessPoints: number;
  /** HCP plus length points: the measure for opening, overcalling and your own long suit. */
  points: number;
  /**
   * Playing tricks: what the hand takes on its own with its long suit as trumps. In a suit of five
   * or more, its length less its losers among the top three cards; in a shorter suit, only its
   * sure winners (A, AK, AKQ, KQ). For hands where points mislead, like a long solid suit.
   */
  tricks: number;
  aces: number;
  kings: number;
  /** Controls: 2 for an ace, 1 for a king (12 in the pack). */
  controls: number;
}

export function evaluate(hand: Hand): HandFacts {
  const len = Object.fromEntries(SUITS.map((s) => [s, hand[s].length])) as Record<Suit, number>;
  const shape = SUITS.map((s) => len[s]).sort((a, b) => b - a);
  const key = shape.join("");
  const hcp = hcpOf(hand);
  const lengthPoints = SUITS.reduce((n, s) => n + Math.max(0, len[s] - 4), 0);
  const shortnessPoints = SUITS.reduce((n, s) => n + (len[s] <= 2 ? [3, 2, 1][len[s]]! : 0), 0);
  return {
    shortnessPoints,
    tricks: SUITS.reduce((n, s) => n + suitTricks(hand[s]), 0),
    hand,
    hcp,
    len,
    shape,
    balanced: key === "4333" || key === "4432" || key === "5332",
    semiBalanced: ["4333", "4432", "5332", "5422", "6322"].includes(key),
    lengthPoints,
    points: hcp + lengthPoints,
    aces: SUITS.filter((s) => hand[s].includes("A")).length,
    kings: SUITS.filter((s) => hand[s].includes("K")).length,
    controls: SUITS.reduce((n, s) => n + (hand[s].includes("A") ? 2 : 0) + (hand[s].includes("K") ? 1 : 0), 0),
  };
}

/**
 * Playing tricks in one suit ("AKQJ987" → 7). Five or more cards: the length less the losers among
 * the top three (a missing ace, king or queen, each a loser), so KQJ1098 is 5. Shorter: sure
 * winners only, A, AK, AKQ, or KQ (K542 is none: its length won't make tricks by itself).
 */
export function suitTricks(ranks: string): number {
  const n = ranks.length;
  if (n >= 5) return n - ["A", "K", "Q"].filter((r) => !ranks.includes(r)).length;
  if (ranks.startsWith("AKQ")) return 3;
  if (ranks.startsWith("AK")) return 2;
  if (ranks.startsWith("A")) return 1;
  if (ranks.startsWith("KQ")) return 1;
  return 0;
}

/**
 * Points for raising partner's suit: HCP plus shortness, which is worth more the more trumps you
 * hold (void 5, singleton 3, doubleton 1 with four trumps; 3, 2 and 1 with three).
 */
export function supportPoints(h: HandFacts, trump: Suit): number {
  const trumps = h.len[trump];
  if (trumps < 3) return h.hcp;
  const scale = trumps >= 4 ? [5, 3, 1] : [3, 2, 1];
  const shortness = SUITS.filter((s) => s !== trump).reduce((n, s) => n + (h.len[s] <= 2 ? scale[h.len[s]]! : 0), 0);
  return h.hcp + shortness;
}

/**
 * Points for the hand whose suit partner has supported (usually opener): HCP, shortness (3 for a
 * void, 2 for a singleton, 1 for a doubleton) and 1 for each trump beyond what the auction has
 * shown for this hand (`shown`). Length points aren't added on top: the extra trumps already count
 * the long suit, and counting both would value a flat 5-3-3-2 minimum as more than a minimum.
 */
export function fitPoints(h: HandFacts, trump: Suit, shown: number): number {
  const shortness = SUITS.filter((s) => s !== trump).reduce((n, s) => n + (h.len[s] <= 2 ? [3, 2, 1][h.len[s]]! : 0), 0);
  return h.hcp + shortness + Math.max(0, h.len[trump] - shown);
}

export function adjustedPoints(h: HandFacts, strength: AdjustedStrength): number {
  if (strength.kind === "length") return h.points;
  if (strength.kind === "support") return supportPoints(h, strength.suit);
  return fitPoints(h, strength.suit, strength.shownTrumps);
}
