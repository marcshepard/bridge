// Printed hand records for a real-cards game, for players who'd rather not use a phone at the table:
// one sheet per seat ("Hands for East"), each with that seat's hand on every board, so each player
// can deal their own cards from paper. All four seats go in one print job, each starting a new page.
//
// The layout is print only and lives in the theme (ui/theme.ts, "Printed hand records"): six boards
// across, so a 36-board set fits one page per seat, and a row of boards is never split between
// pages. On screen it isn't shown at all.
//
// `printHandRecords` puts the sheets on the page (a portal on <body>, beside the app), opens the
// browser's print dialog, and takes them away again once printing is done.

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { type Seat, type Suit, type Vulnerability, SEATS, SEAT_NAMES } from "../../core/types";
import type { Game } from "../../providers/types";
import { handSuitOrder } from "../labels";

const SUIT_SYMBOLS: Record<Suit, string> = { S: "♠", H: "♥", D: "♦", C: "♣" };
const VUL_WORDS: Record<Vulnerability, string> = { None: "None", NS: "N/S", EW: "E/W", Both: "Both" };
/** Boards in a row: six fit a 36-board set on one page per seat. Matches the theme's grid. */
const PER_ROW = 6;
/** The suits in the app's order, colours alternating (♠ ♥ ♣ ♦), as the players see hands on screen. */
const SUIT_ORDER = handSuitOrder(null);

/** One seat's sheet: its hand on every board, in rows of six. */
function SeatSheet({ game, title, seat }: { game: Game; title: string; seat: Seat }) {
  const rows: Game["boards"][] = [];
  for (let i = 0; i < game.boards.length; i += PER_ROW) rows.push(game.boards.slice(i, i + PER_ROW));
  return (
    <section className="hand-records-seat" aria-label={`Hands for ${SEAT_NAMES[seat]}`}>
      <header className="hand-records-heading">
        <span>{title}</span>
        <strong>Hands for {SEAT_NAMES[seat]}</strong>
      </header>
      {rows.map((row) => (
        <div className="hand-records-row" key={row[0]!.number}>
          {row.map((b) => (
            <div className="hand-records-board" key={b.number}>
              <strong>Board {b.number}</strong>
              <div>Dealer: {b.dealer}</div>
              <div>Vul: {VUL_WORDS[b.vul]}</div>
              {SUIT_ORDER.map((s) => (
                <div key={s} className={s === "H" || s === "D" ? "hand-records-red" : undefined}>
                  {SUIT_SYMBOLS[s]} <span className="hand-records-cards">{b.hands[seat][s] || "—"}</span>
                </div>
              ))}
            </div>
          ))}
        </div>
      ))}
    </section>
  );
}

/** The four sheets, on <body> beside the app, only while printing. */
export function HandRecords({ game, title }: { game: Game; title: string }) {
  return createPortal(
    <div className="hand-records">
      {SEATS.map((s) => (
        <SeatSheet key={s} game={game} title={title} seat={s} />
      ))}
    </div>,
    document.body,
  );
}

/**
 * Printing the hand records: `printing` while the sheets are on the page (render <HandRecords> then),
 * and `print()` to start. The print dialog opens once they're drawn; they go when it closes.
 */
export function usePrintHandRecords(): { printing: boolean; print: () => void } {
  const [printing, setPrinting] = useState(false);
  useEffect(() => {
    if (!printing) return;
    const done = () => setPrinting(false);
    window.addEventListener("afterprint", done);
    // After this render has reached the page, so the sheets are there to print.
    const timer = setTimeout(() => window.print());
    return () => {
      clearTimeout(timer);
      window.removeEventListener("afterprint", done);
    };
  }, [printing]);
  return { printing, print: () => setPrinting(true) };
}
