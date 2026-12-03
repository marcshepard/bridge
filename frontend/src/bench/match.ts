// A head-to-head match between two cards (docs/BOT.md, "Measuring the bots"): each deal is bid at
// two tables, card A North–South against card B East–West, then the other way round, so the same
// cards are held by both cards and luck cancels out. Both contracts are played out by our card-play
// bots (all four seats, reading the auction by each side's card) and also scored double dummy. IMPs
// are for card A: table 1's North–South score against table 2's.
//
// Both cards bid with EPBot: only the system (SAYC or 2/1) and conventions differ, not the judgment.

import { auctionResult, callCode, parseCall } from "../core/auction";
import { type BiddingEngine, type Systems, botAuction } from "../core/bidding/engine";
import type { Shown } from "../core/bidding/model";
import { SAYC_DEFAULTS, type SystemSettings } from "../core/bidding/system";
import { playContext } from "../core/cardplay/context";
import { decideCard } from "../core/cardplay/decide";
import { contractCode } from "../core/contract";
import type { DoubleDummySolver } from "../core/doubleDummy";
import { imps } from "../core/imps";
import { isComplete, playCard, startPlay, tricksWon } from "../core/play";
import { scoreResult } from "../core/scoring";
import { type Seat, type Suit, type Vulnerability, SEATS } from "../core/types";
import { type BenchDeal, handsOf } from "./deals";
import { bootstrapCi } from "./report";
import { tableTricks } from "./weak";

/** What the play needs from the auction (a PlayContext without its functions, so it can go to a worker). */
export interface PlayReading {
  shown: Record<Seat, Shown>;
  bidSuits: Record<Seat, Suit[]>;
  key: string;
}

export interface MatchTable {
  auction: string;
  /** "4SX", or "PASS". */
  contract: string;
  declarer: Seat | null;
  /** North–South's score, double dummy. */
  dd: number;
  /** Tricks declarer took when played out (null: passed out, or not played yet). */
  tricks: number | null;
  /** North–South's score when played out. */
  played: number;
  reading: PlayReading;
  reasons: string[];
}

export interface MatchBoard {
  id: number;
  dealer: Seat;
  vul: Vulnerability;
  pbn: string;
  /** Card A North–South. */
  t1: MatchTable;
  /** Card A East–West. */
  t2: MatchTable;
  /** Both sides bid at either table. */
  contested: boolean;
}

export interface MatchRunFile {
  id: string;
  set: string;
  a: string;
  b: string;
  commit: string;
  dirty: boolean;
  createdAt: string;
  ms: number;
  played: boolean;
  boards: MatchBoard[];
}

const sideOf = (s: Seat) => (s === "N" || s === "S" ? "NS" : "EW");

/** One table's auction, bid by EPBot with each side's conventions in its engine. */
export function bidTable(engine: BiddingEngine, deal: BenchDeal, ddTable: string, systems: Systems = SAYC_DEFAULTS): MatchTable {
  const hands = handsOf(deal);
  const decisions = botAuction(engine, hands, deal, systems);
  const calls = decisions.map((d) => d.call);
  const end = auctionResult(deal.dealer, calls);
  const contract = end?.contract ?? null;
  const declarer = end?.declarer ?? null;
  const dd = contract && declarer ? scoreResult({ contract, declarer, tricks: tableTricks(ddTable, declarer, contract.strain) }, deal.vul).nsScore : 0;
  // The play reads the auction by the same cards the bidding used.
  const ctx = playContext(engine, deal, hands, calls, systems);
  return {
    auction: calls.map(callCode).join(" "),
    contract: contractCode(contract),
    declarer,
    dd,
    tricks: null,
    played: 0,
    reading: { shown: ctx.shown, bidSuits: ctx.bidSuits, key: ctx.key },
    reasons: decisions.map((d) => d.meaning),
  };
}

/** A board bid at both tables: card A North–South at table 1, East–West at table 2. */
export function bidBoard(engine: BiddingEngine, deal: BenchDeal, ddTable: string, cards: { a: SystemSettings; b: SystemSettings }): MatchBoard {
  const t1 = bidTable(engine, deal, ddTable, { NS: cards.a, EW: cards.b });
  const t2 = bidTable(engine, deal, ddTable, { NS: cards.b, EW: cards.a });
  const sidesBidding = (t: MatchTable) =>
    new Set(t.auction.split(" ").flatMap((c, k) => (/^\d/.test(c) ? [sideOf(SEATS[(SEATS.indexOf(deal.dealer) + k) % 4]!)] : []))).size;
  return { id: deal.id, dealer: deal.dealer, vul: deal.vul, pbn: deal.pbn, t1, t2, contested: sidesBidding(t1) === 2 || sidesBidding(t2) === 2 };
}

/** Tricks declarer takes when our card-play bots play the contract out, all four seats. Null if passed out. */
export async function playOut(board: Pick<MatchBoard, "dealer" | "vul" | "pbn">, auction: string, reading: PlayReading, solver: DoubleDummySolver): Promise<number | null> {
  const calls = auction.split(" ").map((c) => parseCall(c)!);
  const end = auctionResult(board.dealer, calls);
  if (!end?.contract || !end.declarer) return null;
  // Leads and signals are ours and the same for every card, so SAYC's.
  // (2/1 as EPBot plays it differs from SAYC only in the bidding.)
  const ctx = { ...reading, systemFor: () => SAYC_DEFAULTS };
  let state = startPlay(handsOf({ ...board, id: 0 }), end.contract.strain, end.declarer);
  while (!isComplete(state)) state = playCard(state, (await decideCard(state, ctx, solver)).card);
  return tricksWon(state).declarer;
}

/** North–South's score for a table played out. */
export function playedScore(board: Pick<MatchBoard, "dealer" | "vul">, auction: string, tricks: number | null): number {
  const end = auctionResult(board.dealer, auction.split(" ").map((c) => parseCall(c)!));
  if (!end?.contract || !end.declarer || tricks === null) return 0;
  return scoreResult({ contract: end.contract, declarer: end.declarer, tricks }, board.vul).nsScore;
}

/** IMPs for card A on a board, double dummy or played out. */
export const boardImps = (b: MatchBoard, how: "dd" | "played") => imps(b.t1[how] - b.t2[how]);

const signed = (n: number, d = 2) => (Math.abs(n) < 0.5 * 10 ** -d ? (0).toFixed(d) : (n > 0 ? "+" : "−") + Math.abs(n).toFixed(d));

/** The match's report: IMPs a board for card A, overall and by kind of auction, and the biggest swings. */
export function matchSummary(r: MatchRunFile, top = 10): string {
  const lines: string[] = [];
  const hows = r.played ? (["played", "dd"] as const) : (["dd"] as const);
  lines.push(`Head-to-head on ${r.set}, ${r.boards.length} boards: ${r.a} against ${r.b} (EPBot both sides; only the system and conventions differ)`);
  lines.push(`IMPs a board for ${r.a} (negative: ${r.b} is ahead), with a 95% interval`);
  for (const how of hows) {
    lines.push(how === "played" ? "Played out by our card-play bots:" : "Double dummy:");
    const line = (label: string, bs: MatchBoard[]) => {
      if (!bs.length) return `  ${label.padEnd(30)} no boards`;
      const v = bs.map((b) => boardImps(b, how));
      const sum = v.reduce((a, b) => a + b, 0);
      const [lo, hi] = bootstrapCi(v);
      return `  ${label.padEnd(30)} ${String(bs.length).padStart(5)} boards  ${signed(sum / bs.length)} (${signed(lo)} to ${signed(hi)})  total ${sum >= 0 ? "+" : "−"}${Math.abs(sum)}`;
    };
    lines.push(line("All boards", r.boards));
    lines.push(line("Competitive auctions", r.boards.filter((b) => b.contested)));
    lines.push(line("Uncontested auctions", r.boards.filter((b) => !b.contested)));
    const won = r.boards.filter((b) => boardImps(b, how) > 0).length;
    const lost = r.boards.filter((b) => boardImps(b, how) < 0).length;
    lines.push(`  Boards won ${won}, lost ${lost}, tied ${r.boards.length - won - lost}`);
  }
  const same = r.boards.filter((b) => b.t1.auction === b.t2.auction);
  const sameContract = r.boards.filter((b) => b.t1.contract === b.t2.contract && b.t1.declarer === b.t2.declarer);
  lines.push(`Same auction at both tables: ${same.length} boards; same contract: ${sameContract.length}.`);
  if (r.played) {
    const fromPlay = sameContract.reduce((s, b) => s + boardImps(b, "played"), 0);
    lines.push(`  IMPs from the play alone on the same contract (the play's noise): ${fromPlay >= 0 ? "+" : "−"}${Math.abs(fromPlay)}`);
  }
  const how = r.played ? "played" : "dd";
  const toB = r.boards.filter((b) => boardImps(b, how) < 0).sort((x, y) => boardImps(x, how) - boardImps(y, how));
  const toA = r.boards.filter((b) => boardImps(b, how) > 0).sort((x, y) => boardImps(y, how) - boardImps(x, how));
  const show = (b: MatchBoard) =>
    `  Board ${b.id} (${b.dealer} deals, vul ${b.vul}): ${signed(boardImps(b, how), 0)} IMPs\n` +
    `    ${r.a} N–S: ${b.t1.auction}  → ${b.t1.contract}${b.t1.declarer ? ` by ${b.t1.declarer}` : ""}, N–S ${b.t1[how]}\n` +
    `    ${r.b} N–S: ${b.t2.auction}  → ${b.t2.contract}${b.t2.declarer ? ` by ${b.t2.declarer}` : ""}, N–S ${b.t2[how]}`;
  lines.push(`Biggest swings to ${r.b}:`, ...toB.slice(0, top).map(show));
  lines.push(`Biggest swings to ${r.a}:`, ...toA.slice(0, top).map(show));
  return lines.join("\n");
}
