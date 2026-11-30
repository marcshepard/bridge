import { describe, expect, it } from "vitest";
import { type Call, parseCall } from "../auction";
import type { Seat, Strain } from "../types";
import type { Estimate, ReadCall, StrainEstimate } from "./engine";
import { explainCall, judgmentWords, oneLine, shownWords } from "./explain";
import { type Shown, unknownHand } from "./model";

const call = (s: string): Call => parseCall(s)!;

/** A hand shown with these points and these lengths (spades first, "2-5" or "5+"). */
function shown(points: [number, number] | null, lens: Partial<Record<"S" | "H" | "D" | "C", string>> = {}, stoppers?: Shown["stoppers"]): Shown {
  const s = unknownHand();
  if (points) s.strength = [{ kind: "length", range: points }];
  for (const [suit, l] of Object.entries(lens) as ["S" | "H" | "D" | "C", string][]) {
    const [lo, hi] = l.endsWith("+") ? [Number(l.slice(0, -1)), 13] : l.split("-").map(Number);
    s.len[suit] = [lo!, hi ?? lo!];
  }
  if (stoppers) s.stoppers = stoppers;
  return s;
}

const read = (seat: Seat, c: string, meaning: string, s: Shown = unknownHand(), alert = false): ReadCall => ({ seat, call: call(c), meaning, alert, shown: s });
const pass = (seat: Seat) => read(seat, "PASS", "");
const balanced1nt = shown([15, 17], { S: "2-5", H: "2-5", D: "2-5", C: "2-5" });

describe("explainCall", () => {
  it("1NT: EPBot's name, then only what it shows: HCP and a balanced hand, no suit-by-suit detail", () => {
    const w = explainCall([read("N", "1NT", "NT style", balanced1nt)], 0);
    expect(w).toEqual({ heading: "NT style", shows: "15–17 HCP, balanced hand", answers: null });
    expect(oneLine(w)).toBe("NT style. 15–17 HCP, balanced hand.");
  });

  it("names the convention a call answers: partner's alerted call two before", () => {
    const auction = [read("N", "1NT", "NT style", balanced1nt), pass("E"), read("S", "2C", "Stayman", shown([8, 37]), true), pass("W")];
    const twoH = read("N", "2H", "bidable suit", { ...balanced1nt, len: { ...balanced1nt.len, H: [4, 5] } });
    const w = explainCall([...auction, twoH], 4);
    expect(w.heading).toBe("Natural");
    expect(w.shows).toBe("4+ ♥");
    expect(w.answers).toBe("Answers partner's 2♣ (Stayman)");
  });

  it("doesn't call a reply to a natural call an answer", () => {
    const w = explainCall([read("N", "1H", "5+ ♥", shown([12, 21], { H: "5+" })), pass("E"), read("S", "2H", "bidable suit", shown([6, 10], { H: "3+" }))], 2);
    expect(w.answers).toBeNull();
    expect(w.shows).toBe("6–10 points, 3+ ♥");
  });

  it("keeps a double's type as EPBot names it", () => {
    const w = explainCall([read("N", "1H", "5+ ♥"), read("E", "X", "takeout double", shown([12, 37], { S: "3+", D: "3+", C: "3+" }))], 1);
    expect(w.heading).toBe("Takeout double");
    expect(w.shows).toBe("12+ points, 3+ ♠, 3+ ♦, 3+ ♣");
  });

  it("calls EPBot's judgment label a judgment call, and a pass with nothing shown 'Nothing more to say'", () => {
    expect(explainCall([read("S", "4S", "calculated bid")], 0).heading).toBe("Judgment call");
    expect(explainCall([pass("N")], 0).heading).toBe("Nothing more to say");
  });

  it("says only what a later call adds to the hand's earlier calls", () => {
    const first = read("N", "1S", "bidable suit", shown([12, 21], { S: "5+" }));
    const rebid = read("N", "2S", "bidable suit", shown([12, 15], { S: "6+" }));
    const w = explainCall([first, pass("E"), pass("S"), pass("W"), rebid], 4);
    expect(w.shows).toBe("12–15 points, 6+ ♠");
  });
});

describe("explainCall, kept short", () => {
  it("leaves out what the call's name already says", () => {
    const w = explainCall([read("N", "1S", "5+ ♠", shown([11, 20], { S: "5+" }))], 0);
    expect(oneLine(w)).toBe("5+ ♠. 11–20 points.");
  });

  it("treats a very high top as no top: 12+ points", () => {
    expect(shownWords(shown([12, 36], { C: "5+" }))).toBe("12+ points, 5+ ♣");
  });

  it("writes EPBot's names in capitals in sentence case, but keeps abbreviations", () => {
    expect(explainCall([read("N", "3S", "SMOLEN")], 0).heading).toBe("Smolen");
    expect(explainCall([read("N", "2D", "NMF after 2NT rebid")], 0).heading).toBe("NMF after 2NT rebid");
  });

  it("doesn't call a step in our own convention an answer to partner's reply", () => {
    const auction = [read("S", "4NT", "Blackwood 0314, for ♦", unknownHand(), true), pass("W"), read("N", "5H", "A=2/5 or 5/5, Q(D)=0", unknownHand(), true), pass("E")];
    expect(explainCall([...auction, read("S", "6D", "calculated bid")], 4).answers).toBeNull();
    expect(explainCall(auction, 2).answers).toBe("Answers partner's 4NT (Blackwood 0314, for ♦)");
  });
});

describe("shownWords", () => {
  it("adds a stopper, unless the call's name already says so", () => {
    const nt = shown([10, 12], {}, { H: "shown" });
    expect(shownWords(nt)).toBe("10–12 points, a ♥ stopper");
    expect(shownWords(nt, unknownHand(), "Cue bid, a ♥ stopper")).toBe("10–12 points");
    expect(shownWords(shown(null, {}, { H: "shown", S: "shown", C: "denied" }))).toBe("stoppers in ♠ and ♥");
  });

  it("lists no stoppers with a balanced hand just shown (a 2NT opening)", () => {
    const twoNt = { ...shown([20, 21], { S: "2-5", H: "2-5", D: "2-5", C: "2-5" }), stoppers: { S: "shown", H: "shown", D: "shown", C: "shown" } as const };
    expect(shownWords(twoNt)).toBe("20–21 HCP, balanced hand");
  });

  it("is null when the call adds nothing", () => {
    expect(shownWords(balanced1nt, balanced1nt)).toBeNull();
  });
});

describe("judgmentWords", () => {
  const est = (points: number, likely: number, lo: number, hi: number, score: number): StrainEstimate => ({ points, likely, levels: [lo, hi], score });
  const poor = est(18, 1, 1, 1, -100);
  const estimate = (strain: Strain, e: StrainEstimate): Estimate => ({ C: poor, D: poor, H: poor, S: poor, NT: poor, [strain]: e });

  it("says why from the bot's estimate when the bid is in the strain it rated best", () => {
    expect(judgmentWords(call("3S"), estimate("S", est(27, 3, 3, 4, 140)))).toBe("With about 27 points between the two hands, the bot judged spades best and expected to make 3♠, maybe 4♠.");
    expect(judgmentWords(call("3NT"), estimate("NT", est(27, 3, 3, 3, 400)))).toBe("With about 27 points between the two hands, the bot judged notrump best and expected to make 3NT.");
  });

  it("says nothing when the estimate doesn't explain the call (a cue bid, a double, a raise above it)", () => {
    expect(judgmentWords(call("3S"), estimate("H", est(42, 6, 6, 6, 980)))).toBeNull();
    expect(judgmentWords(call("X"), estimate("H", est(22, 1, 1, 1, 50)))).toBeNull();
    expect(judgmentWords(call("2S"), estimate("S", est(21, 1, 1, 1, 80)))).toBeNull();
  });

  it("says so when every contract looked like going down", () => {
    expect(judgmentWords(call("2S"), estimate("S", est(18, 0, 0, 0, -50)))).toBe("The bot expected to go down in any contract here, and judged 2♠ the least costly.");
  });
});
