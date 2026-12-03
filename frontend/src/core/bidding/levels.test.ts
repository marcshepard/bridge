import { describe, expect, it } from "vitest";
import { SWITCHES } from "./conventions";
import { LEVELS, changesFrom, closestLevel, levelCard } from "./levels";
import { SAYC_DEFAULTS, TWO_OVER_ONE_DEFAULTS, isDefault, parseSystemSettings } from "./system";

describe("levels", () => {
  it("names each level's own card, with no changes, in either system", () => {
    for (const system of ["SAYC", "21GF"] as const) {
      for (const level of LEVELS) expect(closestLevel(levelCard(level, system))).toEqual({ level, changes: [] });
    }
  });

  it("makes Advanced the system as it comes", () => {
    expect(levelCard("advanced", "SAYC")).toEqual(SAYC_DEFAULTS);
    expect(levelCard("advanced", "21GF")).toEqual(TWO_OVER_ONE_DEFAULTS);
    expect(isDefault(levelCard("basic", "SAYC"))).toBe(false);
  });

  it("builds each level on the one below: Basic's conventions are all in Intermediate, and Intermediate's in Advanced", () => {
    const basic = levelCard("basic", "SAYC");
    const intermediate = levelCard("intermediate", "SAYC");
    expect(changesFrom(basic, "intermediate").every((c) => c.kind === "field")).toBe(true);
    // Basic turns off every switch but one (the 5NT king ask); Intermediate adds only choices on the page.
    expect(Object.keys(basic.conventions)).toHaveLength(SWITCHES.length - 1);
    expect(intermediate.conventions).toEqual(basic.conventions);
    expect(basic.blackwood).toBe("standard");
    expect(intermediate.blackwood).toBe("rkc1430");
  });

  it("sums up a card as the level it's fewest changes from", () => {
    const basic = levelCard("basic", "SAYC");
    const withTexas = { ...basic, conventions: { ...basic.conventions, Texas: true } };
    // A switch turned back on drops out of the stored changes (on is the default).
    const parsed = parseSystemSettings(withTexas);
    expect(parsed.conventions.Texas).toBeUndefined();
    expect(closestLevel(parsed)).toEqual({ level: "basic", changes: [{ kind: "switch", id: "Texas", on: true }] });
    // Advanced without Gerber: one change from Advanced.
    expect(closestLevel({ ...SAYC_DEFAULTS, gerber: false })).toEqual({ level: "advanced", changes: [{ kind: "field", key: "gerber", value: "false" }] });
  });

  it("leaves leads and signals out of the level", () => {
    expect(closestLevel({ ...levelCard("basic", "SAYC"), leadFromAk: "K", count: "upsideDown" }).changes).toEqual([]);
  });

  it("keeps only known switches turned off, from anything stored or sent", () => {
    const s = parseSystemSettings({ system: "SAYC", conventions: { Texas: false, Namyats: true, Nonsense: false, DOPI: "no" } });
    expect(s.conventions).toEqual({ Texas: false });
    expect(parseSystemSettings({ system: "SAYC" }).conventions).toEqual({});
    expect(parseSystemSettings({ system: "SAYC", blackwood: "standard" }).blackwood).toBe("standard");
  });
});
