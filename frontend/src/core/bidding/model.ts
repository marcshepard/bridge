// What a call shows about a hand, in our terms: the bidding engine fills it in (src/epbot/), the
// card play deals the hidden hands to fit it, and the bidding review puts it into words.

import type { Suit } from "../types";

/** A range, inclusive. 0–37 HCP and 0–13 cards are "nothing known". */
export type Range = [number, number];

/** Strength measured with distribution, in the suit and at the trump length used for the call. */
export type AdjustedStrength = { kind: "length"; range: Range }
  | { kind: "support"; suit: Suit; range: Range }
  | { kind: "fit"; suit: Suit; shownTrumps: number; range: Range };

/**
 * How good a suit is: "decent", one of the top three
 * honours and two of the top five; "good", two of the top three or three of the top five.
 */
export type SuitQuality = "decent" | "good";

/** What the auction has shown about one hand. */
export interface Shown {
  hcp: Range;
  strength?: AdjustedStrength[];
  len: Record<Suit, Range>;
  balanced: boolean;
  /** Suits shown to be of at least this quality (an overcall's suit); absent says nothing. */
  quality?: Partial<Record<Suit, SuitQuality>>;
  /** Stoppers shown or denied (for notrump); absent says nothing. */
  stoppers?: Partial<Record<Suit, "shown" | "denied">>;
}

/** Does a suit's holding (ranks, any order) meet a quality? */
export function meetsQuality(ranks: string, q: SuitQuality): boolean {
  const top = [...ranks].filter((r) => "AKQ".includes(r)).length;
  const honours = [...ranks].filter((r) => "AKQJT".includes(r)).length;
  return q === "good" ? top >= 2 || honours >= 3 : top >= 1 && honours >= 2;
}

export const ANY_HCP: Range = [0, 37];
export const ANY_LEN: Range = [0, 13];

export function unknownHand(): Shown {
  return { hcp: [...ANY_HCP], len: { S: [...ANY_LEN], H: [...ANY_LEN], D: [...ANY_LEN], C: [...ANY_LEN] }, balanced: false };
}

/** "12–21", "15+", "at most 9". */
export function rangeWords(r: Range, unit: string, max = 37): string {
  if (r[0] === r[1]) return `${r[0]} ${unit}`;
  if (r[1] >= max) return `${r[0]}+ ${unit}`;
  if (r[0] <= 0) return `at most ${r[1]} ${unit}`;
  return `${r[0]}–${r[1]} ${unit}`;
}
