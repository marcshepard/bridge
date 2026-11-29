// A card on the table: one played to a trick, rank over a big suit as on a real card. Used by the
// play table and the play review's replay, so both look the same, and so is the trick's layout
// (trickTableSx, trickPlaceSx).

import { Box } from "@mui/material";
import type { SxProps, Theme } from "@mui/material/styles";
import type { ReactNode } from "react";
import type { Card } from "../../core/play";
import { SUIT_SYMBOLS } from "../../core/types";
import { cardSuitColour } from "../suitColours";

/** A card's size, in theme spacing units. */
const CARD = { width: 6.5, height: 9 };
/**
 * Each place on the trick table, smaller than a card: neighbouring cards overlap a little at the
 * corners, as on a real table, so the cards can be bigger in the same space. A card's rank and suit
 * are at its top centre, so a corner is all that's ever covered.
 */
const PLACE = { width: 5, height: 7 };
/** How far a card spills past its place on each side. */
const SPILL = { x: (CARD.width - PLACE.width) / 2, y: (CARD.height - PLACE.height) / 2 };

/** Where a card goes on the trick table: partner at the top, you at the bottom. */
export type TrickPlace = "top" | "left" | "right" | "bottom";

/**
 * Which card lies on which: yours on top, then the two opponents', then partner's at the bottom.
 * Each covers only the bottom corners of the one under it, so every rank and suit stays in view.
 */
const STACK: Record<TrickPlace, number> = { top: 1, left: 2, right: 2, bottom: 3 };

/**
 * The trick table: four places in a cross, a fixed size so nothing jumps about as cards come and
 * go, with room around it for the cards that spill past their places.
 */
export const trickTableSx: SxProps<Theme> = (t) => ({
  display: "grid",
  gridTemplateAreas: '". top ." "left middle right" ". bottom ."',
  gridTemplateColumns: `repeat(3, ${t.spacing(PLACE.width)})`,
  gridTemplateRows: `repeat(3, ${t.spacing(PLACE.height)})`,
  gap: t.spacing(0.5),
  justifyContent: "center",
  px: SPILL.x,
  py: SPILL.y,
});

/** One place on the trick table, for the card (or the button holding it) put there. */
export function trickPlaceSx(place: TrickPlace) {
  // Negative margins make the place a card's size, centred on its spot in the grid.
  return { gridArea: place, position: "relative", zIndex: STACK[place], mx: -SPILL.x, my: -SPILL.y };
}

interface Props {
  card: Card;
  /** It's winning (or won) the trick: a raised card with a primary-colour edge. */
  won?: boolean;
  /** It's the card being looked at (the play review): a thick primary-colour edge. */
  current?: boolean;
  label: string;
  /** A small mark in the top-right corner (the play review's). */
  badge?: ReactNode;
  /** A word at the foot of the card, such as "led". */
  note?: string;
}

export function PlayingCard({ card, won = false, current = false, label, badge, note }: Props) {
  return (
    <Box
      aria-label={label || undefined}
      className="no-select"
      sx={{
        position: "relative",
        width: (t) => t.spacing(CARD.width),
        height: (t) => t.spacing(CARD.height),
        bgcolor: "card.face",
        border: current ? 2 : 1,
        borderColor: won || current ? "primary.main" : "card.edge",
        boxShadow: won ? 4 : 1,
        borderRadius: 1,
        color: cardSuitColour(card.suit),
        typography: "h6",
        fontWeight: "fontWeightBold",
        lineHeight: 1,
        pt: 0.5,
      }}
    >
      {card.rank === "T" ? "10" : card.rank}
      {/* The suit bigger than the rank, like the pip on a real card: at this size it's the suit
          that's hard to make out (♣ against ♠), not the rank. */}
      <Box component="span" sx={{ display: "block", typography: "h4", lineHeight: 1 }}>
        {SUIT_SYMBOLS[card.suit]}
      </Box>
      {note && (
        <Box
          component="span"
          aria-hidden
          sx={{ position: "absolute", left: 0, right: 0, bottom: (t) => t.spacing(0.25), typography: "caption", lineHeight: 1, fontWeight: "fontWeightRegular", color: "card.ink" }}
        >
          {note}
        </Box>
      )}
      {badge && (
        <Box aria-hidden sx={{ position: "absolute", top: (t) => t.spacing(-1), right: (t) => t.spacing(-1) }}>
          {badge}
        </Box>
      )}
    </Box>
  );
}
