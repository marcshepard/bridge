// Which convention on a card a call comes from, so the bidding review can say "That's Jacoby 2NT, on
// your card: don't play it? Turn it off". EPBot names a call's meaning but not the convention behind
// it, so we ask it: read the auction again with each convention the card plays turned off, one at a
// time, and the one that changes how the call reads is the call's convention.
//
// Only conventions a card can turn off are tried (the page's on/off choices and the switches), and
// only for an alerted call: a natural call has no convention to turn off. About 30 readings of the
// auction, so it's worked out for one call at a time, when the player opens it.

import type { Call } from "../auction";
import type { Hand, Seat } from "../types";
import { SWITCHES, switchOn } from "./conventions";
import type { BiddingEngine, Deal } from "./engine";
import { type SystemSettings, type TableSystems, SETTING_FIELDS } from "./system";

/** A convention a card plays and can turn off: its id on the Bidding system page, and the card without it. */
function turnOffs(card: SystemSettings): { id: string; without: SystemSettings }[] {
  const out: { id: string; without: SystemSettings }[] = [];
  for (const f of SETTING_FIELDS) {
    if (f.kind === "toggle" && card[f.key] === true) out.push({ id: f.id, without: { ...card, [f.key]: false } });
  }
  for (const s of SWITCHES) {
    if (switchOn(card.conventions, s.id)) out.push({ id: s.id, without: { ...card, conventions: { ...card.conventions, [s.id]: false } } });
  }
  return out;
}

/** Does a card play a convention, by its id on the page (an on/off choice or a switch)? */
export function playsConvention(card: SystemSettings, id: string): boolean {
  const f = SETTING_FIELDS.find((x) => x.id === id);
  if (f) return f.kind === "toggle" && card[f.key] === true;
  return switchOn(card.conventions, id);
}

/**
 * The convention call `i` of `calls` comes from, by the card its side bids by: its id on the page
 * (a choice's id, "jacoby2Nt", or a switch's, "Texas"), or null if it's natural or none of the
 * card's conventions changes it. `hand` and `seat` are whoever reads the auction (any seat will do).
 */
export function conventionOf(
  engine: BiddingEngine,
  hand: Hand,
  seat: Seat,
  deal: Deal,
  calls: Call[],
  i: number,
  systems: TableSystems,
  side: "NS" | "EW",
): string | null {
  const upTo = calls.slice(0, i + 1);
  const read = (s: TableSystems) => engine.read(hand, seat, deal, upTo, s).calls[i];
  const made = read(systems);
  if (!made?.alert) return null;
  for (const { id, without } of turnOffs(systems[side])) {
    const other = read({ ...systems, [side]: without });
    if (other && (other.meaning !== made.meaning || other.alert !== made.alert)) return id;
  }
  return null;
}
