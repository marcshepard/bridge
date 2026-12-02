// One copy of DDS (the WebAssembly in dds.wasm), with plain calls: a full table, one contract's
// tricks, every card's tricks part-way through the play, or the par on a table. Synchronous: it runs inside a Web Worker in the browser (worker.ts), or directly in Node
// for tests and the bidding report (syncSolver.ts).

import { handToString } from "../core/deal";
import type { CardPlayJob, CardScore, DoubleDummyJob, DoubleDummyTable, Par, ParContract } from "../core/doubleDummy";
import { nextSeat } from "../core/play";
import type { Direction, Hand, Seat, Strain, Vulnerability } from "../core/types";
import type { DdsModule } from "./dds.js";

const SEATS: Seat[] = ["N", "E", "S", "W"];
/** DDS's order of strains. */
const DDS_STRAINS: Strain[] = ["S", "H", "D", "C", "NT"];

/** The deal as DDS reads it: "N:<north> <east> <south> <west>". */
export const toPbn = (hands: Record<Seat, Hand>) => "N:" + SEATS.map((s) => handToString(hands[s])).join(" ");

export interface Engine {
  table(hands: Record<Seat, Hand>): DoubleDummyTable;
  /** Declarer's tricks in one contract. */
  tricks(job: DoubleDummyJob): number;
  /** Every legal card for the player to move, with the tricks their side then takes. */
  cards(job: CardPlayJob): CardScore[];
  /** The optimal contract on a table (DDS's DealerParBin). */
  par(table: DoubleDummyTable, dealer: Seat, vul: Vulnerability): Par;
}

/** DDS's vulnerability codes. */
const DDS_VUL: Record<Vulnerability, number> = { None: 0, Both: 1, NS: 2, EW: 3 };
/** DDS's par strains (denom): no trumps first, unlike its tables. */
const PAR_STRAINS: Strain[] = ["NT", "S", "H", "D", "C"];
/** DDS's par seats: one player, or either of a side. */
const PAR_SEATS: (Seat | Direction)[] = ["N", "E", "S", "W", "NS", "EW"];

const DDS_SUITS = ["S", "H", "D", "C"] as const;
const RANKS_LOW_TO_HIGH = "23456789TJQKA";
/** DDS ranks: 2..14 (ace 14). */
const ddsRank = (rank: string) => RANKS_LOW_TO_HIGH.indexOf(rank) + 2;

export function makeEngine(m: DdsModule): Engine {
  const tableBuf = m._malloc(20 * 4);
  const strBuf = m._malloc(128);
  const suitsBuf = m._malloc(3 * 4);
  const ranksBuf = m._malloc(3 * 4);
  const cardsBuf = m._malloc((1 + 13 * 3) * 4);
  const parBuf = m._malloc((2 + 10 * 5) * 4);
  const put = (hands: Record<Seat, Hand>) => m.stringToUTF8(toPbn(hands), strBuf, 128);
  return {
    table(hands) {
      put(hands);
      const rc = m._bd_table(strBuf, tableBuf);
      if (rc !== 1) throw new Error(`Double dummy failed (${rc})`);
      const out = {} as DoubleDummyTable;
      SEATS.forEach((seat, h) => {
        out[seat] = {} as Record<Strain, number>;
        DDS_STRAINS.forEach((strain, s) => (out[seat][strain] = m.getValue(tableBuf + (s * 4 + h) * 4, "i32")));
      });
      return out;
    },
    tricks({ hands, strain, declarer }) {
      put(hands);
      // The opening leader is declarer's left-hand opponent; DDS gives the defenders' tricks.
      const defence = m._bd_tricks(strBuf, DDS_STRAINS.indexOf(strain), SEATS.indexOf(nextSeat(declarer)));
      if (defence < 0) throw new Error("Double dummy failed");
      return 13 - defence;
    },
    cards({ hands, trump, leader, trick }) {
      put(hands);
      trick.forEach((c, i) => {
        m.setValue(suitsBuf + i * 4, DDS_SUITS.indexOf(c.suit), "i32");
        m.setValue(ranksBuf + i * 4, ddsRank(c.rank), "i32");
      });
      const rc = m._bd_cards(strBuf, DDS_STRAINS.indexOf(trump), SEATS.indexOf(leader), trick.length, suitsBuf, ranksBuf, cardsBuf);
      if (rc !== 1) throw new Error(`Double dummy failed (${rc})`);
      const n = m.getValue(cardsBuf, "i32");
      return Array.from({ length: n }, (_, i) => {
        const at = cardsBuf + (1 + 3 * i) * 4;
        return {
          card: { suit: DDS_SUITS[m.getValue(at, "i32")]!, rank: RANKS_LOW_TO_HIGH[m.getValue(at + 4, "i32") - 2]! },
          tricks: m.getValue(at + 8, "i32"),
        };
      });
    },
    par(table, dealer, vul) {
      SEATS.forEach((seat, h) => DDS_STRAINS.forEach((strain, s) => m.setValue(tableBuf + (s * 4 + h) * 4, table[seat][strain], "i32")));
      const rc = m._bd_par(tableBuf, SEATS.indexOf(dealer), DDS_VUL[vul], parBuf);
      if (rc !== 1) throw new Error(`Double dummy par failed (${rc})`);
      const get = (i: number) => m.getValue(parBuf + i * 4, "i32");
      // Passed out comes back as one contract at level 0.
      const contracts: ParContract[] = Array.from({ length: get(2) === 0 ? 0 : Math.min(get(1), 10) }, (_, i) => {
        const [level, denom, seats, under, over] = [0, 1, 2, 3, 4].map((k) => get(2 + 5 * i + k)) as [number, number, number, number, number];
        return {
          // A sacrifice (going down) is doubled.
          contract: { level, strain: PAR_STRAINS[denom]!, doubling: under > 0 ? "X" : "" },
          by: PAR_SEATS[seats]!,
          tricks: level + 6 + over - under,
        };
      });
      return { nsScore: get(0), contracts };
    },
  };
}
