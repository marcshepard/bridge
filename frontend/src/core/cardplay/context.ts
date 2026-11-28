// What the bidding tells the play: what each hand showed (for dealing the hidden hands), the suits
// each seat bid naturally (an opening lead prefers partner's), and each side's card (leads and
// signals). Read by the bidding engine, by each side's own card, as the bidding review reads it.

import type { Call } from "../auction";
import type { BiddingEngine, Deal, Systems } from "../bidding/engine";
import { unknownHand } from "../bidding/model";
import { SAYC_DEFAULTS, systemFor } from "../bidding/system";
import type { Hand, Seat, Suit } from "../types";
import type { PlayContext } from "./decide";

/**
 * The play's view of an auction. `hands` are the deal's: what a call shows is public, but the engine
 * reads the auction from a seat, so it reads it from the dealer's. Without an engine (it couldn't
 * load), nothing is known about any hand.
 */
export function playContext(engine: BiddingEngine | null, deal: Deal, hands: Record<Seat, Hand>, calls: Call[], systems: Systems = SAYC_DEFAULTS): PlayContext {
  const bidSuits = { N: [], E: [], S: [], W: [] } as Record<Seat, Suit[]>;
  const read = engine && calls.length > 0 ? engine.read(hands[deal.dealer], deal.dealer, deal, calls, systems) : null;
  for (const r of read?.calls ?? []) {
    // Natural: a suit bid that shows three or more cards in the suit (not Stayman, not a transfer).
    if (r.call.kind !== "bid" || r.call.strain === "NT") continue;
    const suit = r.call.strain;
    if (r.shown.len[suit][0] >= 3 && !bidSuits[r.seat].includes(suit)) bidSuits[r.seat].push(suit);
  }
  return {
    shown: read?.shown ?? { N: unknownHand(), E: unknownHand(), S: unknownHand(), W: unknownHand() },
    bidSuits,
    systemFor: (seat) => systemFor(systems, seat),
    key: `${deal.dealer}|${deal.vul}|${calls.map((c) => (c.kind === "bid" ? `${c.level}${c.strain}` : c.kind)).join(" ")}`,
  };
}
