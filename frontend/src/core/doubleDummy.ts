// Double dummy: how many tricks a contract makes when all four players see all the cards and play
// perfectly. The solver itself (DDS, in WebAssembly) lives outside core/ (src/dds/), behind this
// interface, so the bidding rules can use it without knowing about Web Workers or WebAssembly.

import type { Card } from "./play";
import { scoreResult } from "./scoring";
import { type Contract, type Direction, type Hand, type Seat, type Strain, type TableResult, type Vulnerability, STRAINS } from "./types";

/** One contract to solve: on this deal, how many tricks does `declarer` take in `strain`? */
export interface DoubleDummyJob {
  hands: Record<Seat, Hand>;
  strain: Strain;
  declarer: Seat;
}

export type DoubleDummyTable = Record<Seat, Record<Strain, number>>;

/**
 * A position part-way through the play: the cards each hand still holds (not counting the current
 * trick's), the trumps, who led the current trick, and the cards already in it (0–3).
 */
export interface CardPlayJob {
  hands: Record<Seat, Hand>;
  trump: Strain;
  leader: Seat;
  trick: Card[];
}

/** One legal card for the player to move, and the tricks their side then takes (this trick included). */
export interface CardScore {
  card: Card;
  tricks: number;
}

/**
 * One optimal (par) contract. `by` is a side when either player of it declares it the same, or one
 * seat when only that player does. A sacrifice is always doubled; `tricks` says how many it takes.
 */
export interface ParContract {
  contract: Contract;
  by: Seat | Direction;
  tricks: number;
}

/**
 * The optimal contract: where neither side gains by bidding further, on a double-dummy table.
 * Several contracts can score the same; none means it's passed out (or the source didn't say).
 */
export interface Par {
  /** From North–South's point of view. */
  nsScore: number;
  contracts: ParContract[];
}

const SIDE_SEATS: Record<Direction, [Seat, Seat]> = { NS: ["N", "S"], EW: ["E", "W"] };

/** The seats a par contract's `by` covers. */
export const parSeats = (by: Seat | Direction): Seat[] => (by === "NS" || by === "EW" ? SIDE_SEATS[by] : [by]);

/** A par contract as a table result (by its side's first seat, when either declares it), to score it. */
export const parResult = (c: ParContract): TableResult => ({ contract: c.contract, declarer: parSeats(c.by)[0]!, tricks: c.tricks });

/**
 * The highest contract each side makes in each strain, double dummy (from either of its seats):
 * what each side can make, highest first (ties in bidding order, NT first). A strain where the
 * side takes fewer than 7 tricks is left out.
 */
export function makeable(table: DoubleDummyTable): Record<Direction, Contract[]> {
  const out = { NS: [], EW: [] } as Record<Direction, Contract[]>;
  for (const side of ["NS", "EW"] as const) {
    for (const strain of [...STRAINS].reverse()) {
      const tricks = Math.max(...SIDE_SEATS[side].map((s) => table[s][strain]));
      if (tricks >= 7) out[side].push({ level: tricks - 6, strain, doubling: "" });
    }
    // Stable: equal levels stay NT, ♠, ♥, ♦, ♣.
    out[side].sort((a, b) => b.level - a.level);
  }
  return out;
}

/**
 * The best-scoring contract a side makes, double dummy (undoubled, with any overtricks), from
 * either of its seats; null when it makes nothing. Says why a sacrifice is the optimal contract:
 * "North–South can make 2NT (+120)".
 */
export function bestMaking(table: DoubleDummyTable, side: Direction, vul: Vulnerability): ParContract | null {
  // Bidding lower never scores more (the tricks score the same; only the bonuses differ), so each
  // strain's highest makeable contract is the one to weigh. Ties go to the first: higher, then NT.
  let best: { c: ParContract; score: number } | null = null;
  for (const contract of makeable(table)[side]) {
    const c: ParContract = { contract, by: side, tricks: contract.level + 6 };
    const score = Math.abs(scoreResult(parResult(c), vul).nsScore);
    if (!best || score > best.score) best = { c, score };
  }
  return best?.c ?? null;
}

export interface DoubleDummySolver {
  /** Declarer's tricks for each job, in order. */
  tricks(jobs: DoubleDummyJob[]): Promise<number[]>;
  /** Tricks for every declarer in every strain. */
  table(hands: Record<Seat, Hand>): Promise<DoubleDummyTable>;
  /** For each position, every legal card for the player to move, with its tricks. */
  cards(jobs: CardPlayJob[]): Promise<CardScore[][]>;
  /** The optimal contract on a table, the dealer's side getting in first (DDS's own par rules). */
  par(table: DoubleDummyTable, dealer: Seat, vul: Vulnerability): Promise<Par>;
}
