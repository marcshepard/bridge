// The bidding engine: what the bots bid, and what every call means. The app uses EPBot (Edward
// Piwowar's engine, src/epbot/), wired in services.ts; core code sees only this interface, so it
// stays pure and the tests can use EPBot in Node the same way.
//
// Every method is synchronous: EPBot runs on the page's own thread (a call takes a millisecond or
// two on a computer, a few times that on a phone). Only loading it is asynchronous (services.ts).

import { type Call, isAuctionOver } from "../auction";
import { SEATS } from "../types";
import type { Hand, Seat, Strain, Vulnerability } from "../types";
import { type Shown, unknownHand } from "./model";
import type { SystemName, SystemSettings, TableSystems } from "./system";

export interface Deal {
  dealer: Seat;
  vul: Vulnerability;
}

/** Either side's card: one card for both, or each side's own. */
export type Systems = SystemSettings | TableSystems;

/** How the bots weigh a close call: by IMPs (the default) or matchpoints. */
export type Scoring = "imps" | "matchpoints";

/** A call as the engine reads it. */
export interface ReadCall {
  seat: Seat;
  call: Call;
  /** What it means, in the engine's words ("5+ ♠", "Stayman", "calculated bid"). */
  meaning: string;
  /** Opponents should be told (an artificial or unusual call). */
  alert: boolean;
  /** What its maker has shown, this call included. */
  shown: Shown;
}

/** One call of an auction, explained: its meaning, and what the bot would have bid in that seat. */
export interface ReviewedCall {
  seat: Seat;
  call: Call;
  /** The call as made. */
  made: ReadCall;
  /** What the auction had shown about each hand before this call. */
  shownBefore: Record<Seat, Shown>;
  /** What the bot would have bid with this seat's hand here (the actual call, for a bot). */
  bot: ReadCall;
  /** The call matches what the bot would have bid. */
  agrees: boolean;
  /** How the bot weighed its call (`bot`) with this seat's hand: its estimate for each strain. */
  estimate?: Estimate;
}

/** The bot's estimate of one strain for its side: what it weighs a judgment call by. */
export interface StrainEstimate {
  /** The side's points together, as the bot counts them with this strain as trumps. */
  points: number;
  /** The level it thought the side likeliest to make (0 or less: not even one). */
  likely: number;
  /** The levels it thought possible, lowest and highest (the likeliest included). */
  levels: [number, number];
  /** The score it expected there, for its side. */
  score: number;
}

export type Estimate = Record<Strain, StrainEstimate>;

export interface BiddingEngine {
  /** The bot's call for `seat`, holding `hand`, after `calls`. */
  bid(hand: Hand, seat: Seat, deal: Deal, calls: Call[], systems: Systems, scoring?: Scoring): ReadCall;
  /** Every call as `seat` (holding `hand`) reads it, and what each hand has shown by the end. */
  read(hand: Hand, seat: Seat, deal: Deal, calls: Call[], systems: Systems): { calls: ReadCall[]; shown: Record<Seat, Shown> };
  /** Every call of an auction, explained (all four hands known: after the board). */
  review(hands: Record<Seat, Hand>, deal: Deal, calls: Call[], systems: Systems, scoring?: Scoring): ReviewedCall[];
  /** Every convention the engine knows for a system, and whether it plays it as the system comes. */
  conventions(system: SystemName): { name: string; on: boolean }[];
}

/**
 * The whole auction as the bots would bid it, all four seats (or only some: `silent` seats pass
 * throughout, as the harness's opponents do). Stops at the end of the auction, or after 60 calls
 * as a safety net.
 */
export function botAuction(engine: BiddingEngine, hands: Record<Seat, Hand>, deal: Deal, systems: Systems, silent: Seat[] = []): ReadCall[] {
  const out: ReadCall[] = [];
  const calls: Call[] = [];
  for (let i = 0; i < 60 && !isAuctionOver(calls); i++) {
    const seat = SEATS[(SEATS.indexOf(deal.dealer) + i) % 4]!;
    const d = silent.includes(seat)
      ? { seat, call: { kind: "pass" } as const, meaning: "the opponents are silent in this test", alert: false, shown: unknownHand() }
      : engine.bid(hands[seat], seat, deal, calls, systems);
    out.push(d);
    calls.push(d.call);
  }
  return out;
}
