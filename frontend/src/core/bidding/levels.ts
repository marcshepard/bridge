// Levels: three cards to start from, by how many conventions they play. They describe the card, not
// the player. Basic is what a newcomer learns first; Intermediate is about the SAYC convention card;
// Advanced is EPBot's card as it comes. Each works with SAYC or 2/1.
//
// A card doesn't store its level: a player starts from one and changes conventions one at a time,
// and the card is summed up as the level it's fewest changes from (closestLevel), "Basic + 3 changes".
//
// Measured with the harness (docs/BOT.md): Basic against Advanced cost about 0.1–0.2 IMPs a board,
// so the levels are about what a player knows, not how well the bots bid.

import { SWITCHES, cleanConventions, switchOn } from "./conventions";
import { type SystemName, type SystemSettings, SETTING_FIELDS, defaultsFor, fieldValue } from "./system";

export type Level = "basic" | "intermediate" | "advanced";
export const LEVELS: readonly Level[] = ["basic", "intermediate", "advanced"];

/** Switches Basic keeps on: everything else in SWITCHES is off. */
const BASIC_SWITCHES_ON = new Set(["King ask by 5NT"]);
const basicConventions = Object.fromEntries(SWITCHES.filter((s) => !BASIC_SWITCHES_ON.has(s.id)).map((s) => [s.id, false]));

/** A level's card in a system. */
export function levelCard(level: Level, system: SystemName): SystemSettings {
  const base = defaultsFor(system);
  if (level === "advanced") return base;
  const basic: SystemSettings = {
    ...base,
    transfersOverDouble: false,
    lebensohl: false,
    jacoby2Nt: false,
    bergen: false,
    splinters: false,
    invertedMinors: false,
    drury: false,
    fourthSuitForcing: false,
    michaels: false,
    unusualNt: false,
    defenceToNt: "natural",
    blackwood: "standard",
    conventions: basicConventions,
  };
  if (level === "basic") return basic;
  return { ...basic, jacoby2Nt: true, fourthSuitForcing: true, michaels: true, unusualNt: true, blackwood: "rkc1430" };
}

/** The lowest level whose card has something (a convention on, a choice's option), or null if none does. */
export function lowestLevel(system: SystemName, has: (card: SystemSettings) => boolean): Level | null {
  return LEVELS.find((l) => has(levelCard(l, system))) ?? null;
}

/** A difference between a card and a level: a choice on the page, or a switch. */
export type CardChange = { kind: "field"; key: keyof SystemSettings; value: string } | { kind: "switch"; id: string; on: boolean };

/** The bidding on a card: the system and its choices (not leads and signals, which are the card play's). */
const BIDDING_FIELDS = SETTING_FIELDS.filter((f) => f.group !== "Leads and signals");

/** How a card differs from a level's card in its system. */
export function changesFrom(card: SystemSettings, level: Level): CardChange[] {
  return differences(card, levelCard(level, card.system));
}

/** How one card's bidding differs from another's: each change is `card`'s side of it. */
export function differences(card: SystemSettings, base: SystemSettings): CardChange[] {
  const out: CardChange[] = [];
  for (const f of BIDDING_FIELDS) if (fieldValue(f, card) !== fieldValue(f, base)) out.push({ kind: "field", key: f.key, value: String(card[f.key]) });
  const mine = cleanConventions(card.conventions);
  for (const s of SWITCHES) {
    const on = switchOn(mine, s.id);
    if (on !== switchOn(cleanConventions(base.conventions), s.id)) out.push({ kind: "switch", id: s.id, on });
  }
  return out;
}

/** The level a card is fewest changes from (a tie goes to the lower level), and those changes. */
export function closestLevel(card: SystemSettings): { level: Level; changes: CardChange[] } {
  let best: { level: Level; changes: CardChange[] } | null = null;
  for (const level of LEVELS) {
    const changes = changesFrom(card, level);
    if (!best || changes.length < best.changes.length) best = { level, changes };
  }
  return best!;
}
