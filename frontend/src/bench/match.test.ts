import { beforeAll, describe, expect, it } from "vitest";
import { epbotFromDisk } from "../epbot/node";
import type { EpbotEngine } from "../epbot/engine";
import { levelCard } from "../core/bidding/levels";
import { type MatchRunFile, bidBoard, boardImps, matchSummary } from "./match";
import { DEFAULT_WEAK_SET, encodeTable, weakDealSet } from "./weak";
import type { DoubleDummyTable } from "../core/doubleDummy";

let epbot: EpbotEngine;
beforeAll(async () => {
  epbot = await epbotFromDisk();
});

// North–South take `ns` tricks and East–West `ew`, in every strain.
const flat = (ns: number, ew: number) =>
  encodeTable(Object.fromEntries(["N", "E", "S", "W"].map((s) => [s, Object.fromEntries(["C", "D", "H", "S", "NT"].map((x) => [x, s === "N" || s === "S" ? ns : ew]))])) as DoubleDummyTable);

describe("the head-to-head match", () => {
  it("bids a board at both tables, each side by its own card, and scores it double dummy for card A", () => {
    const deal = weakDealSet({ ...DEFAULT_WEAK_SET, deals: 3 })[0]!;
    const b = bidBoard(epbot, deal, flat(7, 7), { a: levelCard("basic", "SAYC"), b: levelCard("advanced", "SAYC") });
    for (const t of [b.t1, b.t2]) {
      expect(t.auction.split(" ")).toHaveLength(t.reasons.length);
      expect(t.reading.key).toContain(t.auction.split(" ")[0]!);
    }
    // Same deal, same cards both ways round: when both tables bid the same, it's a push.
    if (b.t1.auction === b.t2.auction) expect(boardImps(b, "dd")).toBe(0);
    const run: MatchRunFile = { id: "x", set: "t", a: "basic", b: "advanced", commit: "", dirty: false, createdAt: "", ms: 0, played: false, boards: [b] };
    expect(matchSummary(run)).toContain("IMPs a board for basic");
  });
});
