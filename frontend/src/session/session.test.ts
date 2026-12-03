import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { tableResult } from "../core/contract";
import { parseGameFile } from "../providers/gameFile";
import {
  boardOrderFrom,
  corrections,
  marginFor,
  boardNet,
  newSession,
  nextUnplayed,
  pendingContract,
  sessionFromShared,
  tableSystemHolders,
  tableSystems,
  tally,
  toStored,
} from "./session";
import { SAYC_DEFAULTS, type SystemSettings } from "../core/bidding/system";
import type { Seat } from "../core/types";

const game = parseGameFile(
  JSON.parse(readFileSync(resolve(__dirname, "../../public/games/sample-synthetic-01.json"), "utf-8")),
);

describe("sessions", () => {
  it("plays from the starting board and wraps round", () => {
    expect(boardOrderFrom([1, 2, 3, 4, 5], 4)).toEqual([4, 5, 1, 2, 3]);
  });

  it("tracks the next unplayed board and the running tally", () => {
    const s = newSession(game, "E", 23);
    expect(s.boardOrder.slice(0, 3)).toEqual([23, 24, 1]);
    expect(nextUnplayed(s)).toBe(23);

    // Copy the field's most common result on two boards: our score must equal one in the field.
    for (const n of [23, 24]) {
      const board = game.boards.find((b) => b.number === n)!;
      s.results[n] = toStored(board.field[0]!.result!);
    }
    expect(nextUnplayed(s)).toBe(1);

    const t = tally(s, game);
    expect(t.played).toBe(2);
    expect(t.rows.map((r) => r.board)).toEqual([23, 24]);
    expect(t.averagePct).toBeGreaterThan(0);
    expect(t.averagePct).toBeLessThan(100);
    expect(t.averageScore).toBe((t.rows[0]!.comparison.ourScore + t.rows[1]!.comparison.ourScore) / 2);
    // Margin is the sum of each board's net as shown (ours − theirs, i.e. 2 × MP% − 100, to one decimal).
    const shown = t.rows.reduce((n, r) => n + boardNet(r.comparison.mpPct), 0);
    expect(t.margin).toBeCloseTo(shown, 9);
    expect(Number.isInteger(Math.round(t.margin * 10))).toBe(true);
  });

  it("margin: 83% is 83 − 17 = +66, average is 0, no field counts as 0", () => {
    expect(marginFor(83)).toBe(66);
    expect(marginFor(50)).toBe(0);
    expect(marginFor(20)).toBe(-60);
    expect(marginFor(null)).toBe(0);
  });

  it("builds your view of a shared game from the table's results", () => {
    const s = sessionFromShared(game, "S", 3, [
      { board: 3, contract: "PASS", declarer: null, tricks: 0 },
      { board: 4, contract: "4S", declarer: "N", tricks: 10 },
    ]);
    expect(s.boardOrder[0]).toBe(3);
    expect(Object.keys(s.results)).toEqual(["3", "4"]);
    expect(nextUnplayed(s)).toBe(5);
    expect(tally(s, game).played).toBe(2);
  });

  it("treats a board with only its contract as still in play", () => {
    const shared = [
      { board: 3, contract: "4S", declarer: "N" as const, tricks: null },
      { board: 4, contract: "3NT", declarer: "E" as const, tricks: 9 },
    ];
    const s = sessionFromShared(game, "S", 3, shared);
    expect(Object.keys(s.results)).toEqual(["4"]);
    expect(nextUnplayed(s)).toBe(3);
    expect(pendingContract(shared, 3)).toEqual({ contract: { level: 4, strain: "S", doubling: "" }, declarer: "N" });
    expect(pendingContract(shared, 4)).toBeNull(); // finished
    expect(pendingContract(shared, 5)).toBeNull(); // nothing yet
  });

  it("keeps a skipped board out of the running tally", () => {
    const scored = { board: 4, contract: "3NT", declarer: "E" as const, tricks: 9 };
    const skipped = { board: 3, contract: "SKIP", declarer: null, tricks: null };
    expect(tally(sessionFromShared(game, "S", 3, [skipped, scored]), game))
      .toEqual(tally(sessionFromShared(game, "S", 3, [scored]), game));
  });

  it("spots corrections by someone else to finished boards", () => {
    const entry = (board: number, tricks: number | null, enteredBy: number, updatedAt: string) => ({
      board,
      contract: "4S",
      declarer: "N" as const,
      tricks,
      enteredBy,
      updatedAt,
    });
    const before = [entry(1, 10, 1, "t1"), entry(2, null, 1, "t1"), entry(3, 9, 2, "t1")];
    const after = [
      entry(1, 9, 2, "t2"), // corrected by slot 2: news
      entry(2, 10, 2, "t2"), // first result after the contract: not a correction
      entry(3, 8, 1, "t2"), // corrected by me (slot 1): no news
      entry(4, 10, 2, "t2"), // a new board: not a correction
    ];
    expect(corrections(before, after, 1).map((r) => r.board)).toEqual([1]);
  });

  it("round-trips a stored result", () => {
    const r = tableResult("4SX", "N", 8);
    expect(toStored(r)).toEqual({ contract: "4SX", declarer: "N", tricks: 8 });
  });
});

describe("tableSystems", () => {
  const mine: SystemSettings = { ...SAYC_DEFAULTS, oneNt: "14-16" };
  const player = (slot: number, seat: Seat, o: { isBot?: boolean; isCreator?: boolean; system?: typeof mine | null } = {}) => ({
    slot,
    seat,
    isBot: o.isBot ?? false,
    isCreator: o.isCreator ?? false,
    system: o.system ?? null,
  });

  it("gives your side your card, and a side of bots the owner's", () => {
    const t = tableSystems([player(1, "S", { isCreator: true, system: mine }), player(2, "W", { isBot: true }), player(3, "N", { isBot: true }), player(4, "E", { isBot: true })]);
    expect(t.NS).toEqual(mine);
    expect(t.EW).toEqual(mine);
    // An owner without a card (a game from before cards): SAYC as it comes.
    expect(tableSystems([player(1, "S", { isCreator: true }), player(2, "W", { isBot: true }), player(4, "E", { isBot: true })]).EW).toEqual(SAYC_DEFAULTS);
  });

  it("gives a side of bots the owner's card even when the owner's side bids by nobody's", () => {
    const other = { ...SAYC_DEFAULTS, weakTwos: false };
    // Two people North–South (Bob joined first, the owner Ann is East); West is a bot: East–West bid Ann's.
    const t = tableSystems([player(1, "E", { isCreator: true, system: mine }), player(2, "N", { system: other }), player(3, "S", { system: SAYC_DEFAULTS }), player(4, "W", { isBot: true })]);
    expect(t).toEqual({ NS: other, EW: mine });
  });

  it("names whose card each side bids by: the owner's, else the first to join", () => {
    const named = (name: string, pl: ReturnType<typeof player>) => ({ ...pl, name });
    const h = tableSystemHolders([
      named("Ann", player(1, "S", { isCreator: true, system: mine })),
      named("Bob", player(2, "N", { system: SAYC_DEFAULTS })),
      named("Cat", player(4, "E", { system: SAYC_DEFAULTS })),
      named("Dan", player(3, "W", { system: mine })),
    ]);
    expect(h).toEqual({ NS: "Ann", EW: "Dan" });
    expect(tableSystemHolders([named("Bot", player(2, "W", { isBot: true }))]).EW).toBeNull();
    // A side of bots bids by the owner's card.
    expect(tableSystemHolders([named("Ann", player(1, "S", { isCreator: true, system: mine })), named("Bot", player(2, "W", { isBot: true }))]).EW).toBe("Ann");
  });

  it("prefers the owner's card on their side, then the first person by place", () => {
    const other = { ...SAYC_DEFAULTS, weakTwos: false };
    const t = tableSystems([player(1, "N", { system: other }), player(2, "S", { isCreator: true, system: mine }), player(3, "E", { system: other }), player(4, "W")]);
    expect(t.NS).toEqual(mine);
    expect(t.EW).toEqual(other);
  });
});
