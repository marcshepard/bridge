import { describe, expect, it } from "vitest";
import { type DoubleDummyTable, bestMaking, makeable, parResult, parSeats } from "./doubleDummy";

// Board 2 of a Common Game: North–South make 2NT and 1♠, East–West 2♣ and 1♥ (and nobody 1♦).
const ns = { NT: 8, S: 7, H: 6, D: 6, C: 5 };
const nsSouth = { NT: 7, S: 7, H: 6, D: 5, C: 5 };
const ew = { NT: 4, S: 6, H: 7, D: 6, C: 8 };
const table: DoubleDummyTable = { N: ns, S: nsSouth, E: ew, W: ew };

describe("what each side can make", () => {
  it("is the highest contract in each strain, from either seat, highest first", () => {
    expect(makeable(table)).toEqual({
      NS: [
        { level: 2, strain: "NT", doubling: "" },
        { level: 1, strain: "S", doubling: "" },
      ],
      EW: [
        { level: 2, strain: "C", doubling: "" },
        { level: 1, strain: "H", doubling: "" },
      ],
    });
  });

  it("puts no trumps first among equal levels", () => {
    const seven = { NT: 7, S: 7, H: 7, D: 7, C: 7 };
    const six = { NT: 6, S: 6, H: 6, D: 6, C: 6 };
    expect(makeable({ N: seven, S: seven, E: six, W: six }).NS.map((c) => c.strain)).toEqual(["NT", "S", "H", "D", "C"]);
  });
});

describe("the best-scoring contract a side makes", () => {
  it("weighs the score, not the level: 2NT (+120 vulnerable) beats 1♠ (+80)", () => {
    expect(bestMaking(table, "NS", "NS")).toEqual({ contract: { level: 2, strain: "NT", doubling: "" }, by: "NS", tricks: 8 });
  });

  it("prefers a game in a major to a higher partscore", () => {
    const n = { NT: 8, S: 10, H: 6, D: 11, C: 5 };
    // 4♠ (+420) beats 5♦ (+400).
    expect(bestMaking({ N: n, S: n, E: ew, W: ew }, "NS", "None")?.contract).toEqual({ level: 4, strain: "S", doubling: "" });
  });

  it("is null when the side makes nothing", () => {
    const six = { NT: 6, S: 6, H: 6, D: 6, C: 6 };
    expect(bestMaking({ N: six, S: six, E: six, W: six }, "EW", "None")).toBeNull();
  });
});

describe("par contracts", () => {
  it("cover a side or one seat", () => {
    expect(parSeats("EW")).toEqual(["E", "W"]);
    expect(parSeats("S")).toEqual(["S"]);
  });

  it("score as a result by the side's first seat", () => {
    expect(parResult({ contract: { level: 3, strain: "C", doubling: "X" }, by: "EW", tricks: 8 })).toEqual({
      contract: { level: 3, strain: "C", doubling: "X" },
      declarer: "E",
      tricks: 8,
    });
  });
});
