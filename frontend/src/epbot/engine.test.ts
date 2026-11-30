import { beforeAll, describe, expect, it } from "vitest";
import { type Call, parseCall } from "../core/auction";
import type { BiddingEngine } from "../core/bidding/engine";
import { CHOSEN_CONVENTIONS, SAYC_DEFAULTS, TWO_OVER_ONE_DEFAULTS, epbotCard, parseSystemSettings } from "../core/bidding/system";
import { parseHand, parsePbnDeal } from "../core/deal";
import type { Seat } from "../core/types";
import { epbotFromDisk } from "./node";

const calls = (s: string): Call[] => s.split(" ").filter(Boolean).map((c) => parseCall(c)!);
const both = { NS: SAYC_DEFAULTS, EW: SAYC_DEFAULTS };

let epbot: BiddingEngine;
beforeAll(async () => {
  epbot = await epbotFromDisk();
});

describe("EPBot", () => {
  it("opens 1NT with a balanced 15–17 and reads it as 15–17", () => {
    const d = epbot.bid(parseHand("AQ.987.9843.AKQ8"), "N", { dealer: "N", vul: "None" }, [], both);
    expect(d.call).toEqual({ kind: "bid", level: 1, strain: "NT" });
    expect(d.shown.strength?.[0]?.range).toEqual([15, 17]);
    for (const suit of ["S", "H", "D", "C"] as const) expect(d.shown.len[suit]).toEqual([2, 5]);
  });

  it("explains a person's call as well as its own: Stayman, alerted", () => {
    const r = epbot.read(parseHand("KJ62.AK53.T2.J72"), "S", { dealer: "N", vul: "None" }, calls("1NT PASS 2C"), both);
    expect(r.calls[2]!.meaning).toMatch(/Stayman/);
    expect(r.calls[2]!.alert).toBe(true);
    expect(r.shown.N.strength?.[0]?.range).toEqual([15, 17]);
  });

  it("reviews an auction: what the bot would bid in each seat, and what was shown before", () => {
    const hands = parsePbnDeal("N:AQ.987.9843.AKQ8 K875.QJ62.K65.65 JT62.AK53.T2.J72 943.T4.AQJ7.T943");
    const review = epbot.review(hands, { dealer: "N", vul: "None" }, calls("1NT PASS 3NT PASS PASS PASS"), both);
    expect(review).toHaveLength(6);
    expect(review[0]!.agrees).toBe(true);
    // South holds four spades and four hearts: the bot would ask with Stayman, not jump to 3NT.
    expect(review[2]!.seat).toBe<Seat>("S");
    expect(review[2]!.bot.call).toEqual({ kind: "bid", level: 2, strain: "C" });
    expect(review[2]!.agrees).toBe(false);
    expect(review[2]!.shownBefore.N.strength?.[0]?.range).toEqual([15, 17]);
  });

  it("says how it weighed a judgment call, and which stoppers a call showed", () => {
    // 1NT–3NT with 10 HCP and no major: notrump rated best, game likely (Interop.cs, Estimate).
    const hands = parsePbnDeal("N:AQ.987.9843.AKQ8 K875.QJ62.K65.65 KT8.QJ6.A954.T73 J96432.AKT54.QJ.");
    const review = epbot.review(hands, { dealer: "N", vul: "None" }, calls("1NT PASS 3NT PASS PASS PASS"), both);
    const threeNt = review[2]!;
    expect(threeNt.agrees).toBe(true);
    expect(threeNt.estimate).toBeDefined();
    const nt = threeNt.estimate!.NT;
    expect(nt.score).toBeGreaterThan(0);
    expect(nt.likely).toBe(3);
    // Fourth suit, then 3NT: opener shows a heart stopper.
    const r = epbot.read(parseHand("AQ874.K5.AJ63.82"), "N", { dealer: "N", vul: "None" }, calls("1S PASS 2C PASS 2D PASS 2H PASS 3NT"), both);
    expect(r.calls[8]!.shown.stoppers?.H).toBe("shown");
  });

  it("plays the card's choices: a 3NT opening is Gambling only when the card says so", () => {
    const hand = parseHand("5.92.84.AKQJT732");
    const deal = { dealer: "N" as const, vul: "None" as const };
    const gambling = { ...SAYC_DEFAULTS, threeNt: "gambling" as const };
    const threeNt = { kind: "bid", level: 3, strain: "NT" };
    expect(epbot.bid(hand, "N", deal, [], { NS: gambling, EW: SAYC_DEFAULTS }).call).toEqual(threeNt);
    expect(epbot.bid(hand, "N", deal, [], both).call).not.toEqual(threeNt);
  });

  it("overcalls their 1NT naturally when the card says Natural, by Multi-Landy by default", () => {
    const spades = parseHand("AQJT85.K3.Q72.95");
    const deal = { dealer: "N" as const, vul: "None" as const };
    const natural = { NS: SAYC_DEFAULTS, EW: { ...SAYC_DEFAULTS, defenceToNt: "natural" as const } };
    expect(epbot.bid(spades, "E", deal, calls("1NT"), natural).call).toEqual({ kind: "bid", level: 2, strain: "S" });
    expect(epbot.bid(spades, "E", deal, calls("1NT"), both).call).toEqual({ kind: "bid", level: 2, strain: "D" });
  });

  it("knows every convention the page's choices control", () => {
    const names = new Set(epbot.conventions("SAYC").map((c) => c.name));
    for (const name of CHOSEN_CONVENTIONS) expect(names, name).toContain(name);
  });

  it("starts each system from EPBot's own defaults: an unchanged card sends no conventions", () => {
    const on = new Map(epbot.conventions("SAYC").map((c) => [c.name, c.on]));
    expect(epbotCard(SAYC_DEFAULTS).conventions).toEqual({});
    expect(epbotCard(TWO_OVER_ONE_DEFAULTS).conventions).toEqual({});
    expect(on.get("Bergen")).toBe(true);
    const on21 = new Map(epbot.conventions("21GF").map((c) => [c.name, c.on]));
    expect(on21.get("Bergen")).toBe(false);
    expect(on21.get("Forcing 1NT")).toBe(true);
  });
});

describe("settings for EPBot", () => {
  it("sends only the choices that differ, a choice's other options off", () => {
    const c = epbotCard({ ...SAYC_DEFAULTS, blackwood: "rkc1430", splinters: false });
    expect(c).toEqual({ system: 1, conventions: { "Blackwood 0314": false, "Blackwood 1430": true, Splinter: false } });
  });

  it("plays natural overcalls of their 1NT as all three conventions off", () => {
    expect(epbotCard({ ...SAYC_DEFAULTS, defenceToNt: "natural" }).conventions).toEqual({ "Multi-Landy": false, Landy: false, Cappelletti: false });
  });

  it("reads stored settings, dropping anything it doesn't know (such as our engine's old ones)", () => {
    expect(parseSystemSettings({ system: "21GF", oneNt: "14-16", oneNtMin: 16, blackwood: "plain" })).toEqual({
      ...TWO_OVER_ONE_DEFAULTS,
      oneNt: "14-16",
    });
    expect(parseSystemSettings(null)).toEqual(SAYC_DEFAULTS);
  });
});
