// The colour of each suit's symbol, in one place. Hearts and diamonds red; spades and clubs black
// (the text colour, or the card face's ink). The colours themselves are in theme.ts.

import type { Suit } from "../core/types";

/** A suit's palette colour on the page ("text.primary", "error.main"). */
export function suitColour(suit: Suit): string {
  return suit === "H" || suit === "D" ? "error.main" : "text.primary";
}

/** A suit's palette colour on a playing card's face ("card.ink", "card.red"). */
export function cardSuitColour(suit: Suit): string {
  return suit === "H" || suit === "D" ? "card.red" : "card.ink";
}
