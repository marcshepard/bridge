import { Box, ButtonBase, type Theme, Typography } from "@mui/material";
import { type PointerEvent, type ReactNode, useRef, useState } from "react";
import type { Card } from "../../core/play";
import { type Hand as HandT, type Seat, type Strain, type Suit, SEAT_NAMES, SUIT_SYMBOLS } from "../../core/types";
import { StrainSymbol, SUIT_NAMES } from "../controls/BridgeText";
import { PlayerName } from "../controls/PlayerName";
import { handSuitOrder } from "../labels";
import { cardSuitColour } from "../suitColours";

/** "AKT4" → "A K 10 4" */
function ranks(suit: string): string {
  return [...suit].map((r) => (r === "T" ? "10" : r)).join(" ");
}

const RANK_NAMES: Record<string, string> = { A: "ace", K: "king", Q: "queen", J: "jack", T: "10" };

/** How much wider than its visible strip each card is: the last card shows in full. */
const CARD_WIDTH = 2.4;
/** Dummy's narrower cards: room for the corner index, card-shaped at CARD_RATIO. */
const SHORT_CARD_WIDTH = 1.55;
/** How far a picked card lifts, in strips: enough to show its whole width above the fan. */
const LIFT = 1.2;
/** How far a card has to be swiped towards the table to play it, as a share of the card's height. */
const SWIPE_SHARE = 0.4;
/** Movement (px) below which a press is still a tap, not a swipe. */
const TAP_SLOP = 8;
/** A click this soon after a swipe ends is the swipe's own, not a tap. */
const CLICK_AFTER_SWIPE_MS = 400;

interface TilesProps {
  hand: HandT;
  trump: Strain | null;
  /** Names the fan for screen readers. */
  label?: string;
  /**
   * A shorter fan (for dummy): narrower cards, still card-shaped, so the fan is about as tall as the
   * old short one while the last card no longer looks wider than it is tall. No big suit at the
   * bottom right, which wouldn't fit under the corner index.
   */
  short?: boolean;
  /**
   * Makes the cards pickable: tap a card to pick it (it lifts); a Play button elsewhere plays it.
   * Swiping a card towards the table (finger, mouse or pen) plays it at once, through `onPlay`.
   * Cards `canPlay` rejects are greyed out; tapping or swiping one calls `onBlocked` (to say why).
   */
  play?: {
    canPlay: (card: Card) => boolean;
    /** The card picked in this hand, if any. */
    picked: Card | null;
    onPick: (card: Card) => void;
    onBlocked?: (card: Card) => void;
    /** Plays a card swiped towards the table. */
    onPlay?: (card: Card) => void;
    /** Where the table is from this hand: up from yours at the bottom (the default), down from one at the top. */
    towards?: "up" | "down";
  };
  /**
   * During card play: sized for a full 13 cards, centred, and always with room above for a picked
   * card to lift, so the fan keeps its size as cards are played and as turns come and go.
   */
  inPlay?: boolean;
}

/**
 * One hand as a fan of overlapping playing cards, sorted by suit (trumps first) then rank. Each
 * card shows its rank over its suit in the top-left corner, as real cards do, and the last card
 * shows in full.
 *
 * Every size is a multiple of one "strip" (the visible part of each card), worked out from the
 * row's width with container query units, so the cards fill the row exactly on any screen and the
 * corner index is as big as the strip allows. That's why the sizes here are ratios, not theme units.
 *
 * When playable, a picked card lifts without coming to the front, so you can see which it is, and
 * the cards beside it stay where they were.
 */
export function HandTiles({ hand, trump, label = "Your cards", short = false, play, inPlay = false }: TilesProps) {
  const picked = play?.picked ? play.picked.suit + play.picked.rank : null;
  const cards = handSuitOrder(trump).flatMap((s) => [...hand[s]].map((r) => ({ suit: s, rank: r })));
  const strip = (k: number) => `calc(var(--strip) * ${k})`;
  const cardWidth = short ? SHORT_CARD_WIDTH : CARD_WIDTH;
  const cardHeight = cardWidth * CARD_RATIO;
  const faceSx = (suit: Suit) => ({
    display: "block",
    position: "relative",
    width: 1,
    height: strip(cardHeight),
    bgcolor: "card.face",
    border: 1,
    borderColor: "card.edge",
    borderRadius: strip(0.18),
    boxShadow: 1,
    color: cardSuitColour(suit),
    lineHeight: 1,
    textAlign: "left",
  }) as const;

  function tap(card: Card) {
    if (!play) return;
    if (!play.canPlay(card)) play.onBlocked?.(card);
    else play.onPick(card);
  }

  // Swiping a card towards the table (up, or down from a hand at the top) plays it: the card follows
  // the pointer (freely sideways, since a finger heads diagonally for the middle, but never away from
  // the table), and let go past SWIPE_SHARE of its height towards the table it's played; short of
  // that it drops back. Only the movement towards the table decides. Pointer events, so a finger, a
  // mouse or a pen all work the same. A press that hardly moves stays a tap (the click picks the card).
  const [drag, setDrag] = useState<{ key: string; dx: number; dy: number } | null>(null);
  const press = useRef<{ id: number; y: number; x: number; height: number; moved: boolean } | null>(null);
  // When the last swipe ended: the click the browser sends straight after it isn't a tap.
  const swipedAt = useRef(0);
  const down = play?.towards === "down";
  const swipeHandlers = (card: Card, key: string) =>
    play?.onPlay
      ? {
          onPointerDown: (e: PointerEvent<HTMLElement>) => {
            if (e.pointerType === "mouse" && e.button !== 0) return;
            press.current = { id: e.pointerId, y: e.clientY, x: e.clientX, height: e.currentTarget.offsetHeight, moved: false };
            e.currentTarget.setPointerCapture(e.pointerId);
          },
          onPointerMove: (e: PointerEvent<HTMLElement>) => {
            const pr = press.current;
            if (!pr || pr.id !== e.pointerId) return;
            const dx = e.clientX - pr.x;
            const dy = e.clientY - pr.y;
            if (!pr.moved && Math.hypot(dy, dx) < TAP_SLOP) return;
            pr.moved = true;
            setDrag({ key, dx, dy: down ? Math.max(0, dy) : Math.min(0, dy) });
          },
          onPointerUp: (e: PointerEvent<HTMLElement>) => {
            const pr = press.current;
            if (!pr || pr.id !== e.pointerId) return;
            press.current = null;
            setDrag(null);
            if (!pr.moved) return;
            swipedAt.current = Date.now();
            if ((down ? e.clientY - pr.y : pr.y - e.clientY) >= pr.height * SWIPE_SHARE) {
              if (play.canPlay(card)) play.onPlay!(card);
              else play.onBlocked?.(card);
            }
          },
          onPointerCancel: () => {
            press.current = null;
            setDrag(null);
          },
        }
      : {};
  /** A tap picks the card; the click that ends a swipe doesn't. */
  function click(card: Card) {
    if (Date.now() - swipedAt.current < CLICK_AFTER_SWIPE_MS) return;
    tap(card);
  }

  return (
    <Box className="no-select" sx={{ containerType: "inline-size" }}>
      <Box
        role="list"
        aria-label={label}
        sx={{
          "--strip": `calc(100cqi / ${Math.max(1, (inPlay ? 13 : cards.length) - 1 + cardWidth)})`,
          display: "flex",
          justifyContent: inPlay ? "center" : undefined,
          pt: play || inPlay ? strip(LIFT) : 0,
          // Room for one card even when the hand is empty.
          minHeight: inPlay ? strip(LIFT + cardHeight) : undefined,
        }}
      >
        {cards.map((card, i) => {
          const { suit, rank } = card;
          const name = `${RANK_NAMES[rank] ?? rank} of ${SUIT_NAMES[suit]}`;
          const isPicked = !!play && picked === suit + rank;
          const blocked = !!play && !play.canPlay(card);
          const face = (
            <>
              {/* The corner index: rank over suit, tight in the visible strip. */}
              <Box
                aria-hidden
                sx={{ position: "absolute", top: strip(0.1), left: strip(0.08), fontSize: strip(0.82), textAlign: "center" }}
              >
                <Box sx={{ fontWeight: "fontWeightBold", letterSpacing: rank === "T" ? "-0.12em" : undefined }}>
                  {rank === "T" ? "10" : rank}
                </Box>
                <Box>{SUIT_SYMBOLS[suit]}</Box>
              </Box>
              {/* A big suit at the bottom right: only the last card shows it, the rest are covered. */}
              {!short && (
                <Box aria-hidden sx={{ position: "absolute", right: strip(0.2), bottom: strip(0.15), fontSize: strip(1.5) }}>
                  {SUIT_SYMBOLS[suit]}
                </Box>
              )}
            </>
          );
          return (
            <Box
              key={suit + rank}
              role="listitem"
              aria-label={play ? undefined : name}
              sx={{ flexShrink: 0, width: strip(cardWidth), ml: i === 0 ? 0 : strip(1 - cardWidth) }}
            >
              {play ? (
                <ButtonBase
                  onClick={() => click(card)}
                  {...swipeHandlers(card, suit + rank)}
                  aria-label={isPicked ? `${name}, picked` : blocked ? `${name}, can't be played now` : name}
                  aria-pressed={isPicked}
                  sx={{
                    ...faceSx(suit),
                    borderColor: isPicked ? "primary.main" : "card.edge",
                    boxShadow: isPicked ? 4 : 1,
                    transform:
                      drag?.key === suit + rank
                        ? `translate(${drag.dx}px, calc(${isPicked ? strip(-LIFT) : "0px"} + ${drag.dy}px))`
                        : isPicked
                          ? `translateY(${strip(-LIFT)})`
                          : undefined,
                    // Following the pointer exactly while swiped; easing back otherwise.
                    transition: (t) =>
                      drag?.key === suit + rank ? "none" : t.transitions.create("transform", { duration: t.transitions.duration.shortest }),
                    ...(drag?.key === suit + rank && { zIndex: 1 }),
                    // The page doesn't scroll from a swipe that starts on a card you can play.
                    ...(play.onPlay && { touchAction: "none" }),
                    "&.Mui-focusVisible": { outline: (t) => `${t.spacing(0.25)} solid ${t.palette.primary.main}`, zIndex: 1 },
                    // Greyed out, still tappable (to say why it can't be played).
                    ...(blocked && { "& > *": { opacity: (t) => t.palette.action.disabledOpacity } }),
                  }}
                >
                  {face}
                </ButtonBase>
              ) : (
                <Box sx={faceSx(suit)}>{face}</Box>
              )}
            </Box>
          );
        })}
      </Box>
    </Box>
  );
}

/**
 * How a card's back looks, wherever one is drawn (hidden hands, the trick pile): the gold back with
 * a fine diagonal lattice in a darker gold, as printed card backs have, inside a thin pale frame.
 */
export function cardBackSx(t: Theme, frame: string) {
  const line = `rgba(${t.vars!.palette.secondary.darkChannel} / 0.45)`;
  const lattice = (angle: number) => `repeating-linear-gradient(${angle}deg, ${line} 0 1px, transparent 1px 5px)`;
  return {
    bgcolor: "secondary.main",
    backgroundImage: `${lattice(45)}, ${lattice(-45)}`,
    border: 1,
    borderColor: "card.edge",
    boxShadow: `inset 0 0 0 ${frame} ${t.vars!.palette.card.face}, ${t.vars!.shadows[1]}`,
  } as const;
}

/** A card is about 1.4 times as tall as it's wide, as real ones are. */
const CARD_RATIO = 1.4;

/**
 * A hand you can't see: its cards face down, as a fan with the same shape and proportions as
 * `HandTiles` (taller than wide, like real cards). Sized for 13 cards across the row, so a card
 * keeps its size as cards are played, and centred.
 */
export function CardBacksFan({ count }: { count: number }) {
  const strip = (k: number) => `calc(var(--strip) * ${k})`;
  return (
    <Box className="no-select" sx={{ containerType: "inline-size" }}>
      <Box
        aria-hidden
        sx={{
          "--strip": `calc(100cqi / ${12 + CARD_WIDTH})`,
          display: "flex",
          justifyContent: "center",
          minHeight: strip(CARD_WIDTH * CARD_RATIO),
        }}
      >
        {Array.from({ length: count }, (_, i) => (
          <Box
            key={i}
            sx={(t) => ({
              flexShrink: 0,
              width: strip(CARD_WIDTH),
              height: strip(CARD_WIDTH * CARD_RATIO),
              ml: i === 0 ? 0 : strip(1 - CARD_WIDTH),
              ...cardBackSx(t, strip(0.1)),
              borderRadius: strip(0.18),
            })}
          />
        ))}
      </Box>
    </Box>
  );
}

/**
 * How much bigger than the cards beside them the suit symbols are, by `size`. At the smaller sizes
 * it's the suit that's hard to make out (♣ against ♠), so the symbol gets a boost.
 */
const SUIT_SCALE = {
  normal: 1,
  diagram: 1.15,
  // The suits kept at 25% bigger than h6 cards would be (about 25px), beside cards only 10% bigger.
  side: (1.25 * 1.25) / 1.1,
  large: 1,
} as const;
/** The cards' typography, by `size`. */
const RANK_VARIANT = { normal: "body1", diagram: "body1", side: "body1", large: "h4" } as const;
/** How much bigger than their typography the cards are, by `size`. */
const RANK_SCALE = { normal: 1, diagram: 1, side: 1.1, large: 1 } as const;

/**
 * One hand, a suit per row: trumps first, then alternating colours (`handSuitOrder`). By `size`:
 * - "normal": body text.
 * - "diagram": the hand diagrams (SeatHand), with the suits a little bigger.
 * - "side": dummy on your left or right during play, read across the table: the cards 10% bigger,
 *   so a long suit still fits on a phone, and the suits bigger still (about 25px).
 * - "large": for reading at arm's length while sorting real cards.
 * A suit too long for the row wraps, and the next line starts under its first card, not under the
 * suit symbol.
 */
export function Hand({
  hand,
  size = "normal",
  trump = null,
}: {
  hand: HandT;
  size?: "normal" | "diagram" | "side" | "large";
  trump?: Strain | null;
}) {
  const large = size === "large";
  const scale = SUIT_SCALE[size];
  const variant = RANK_VARIANT[size];
  const rankScale = RANK_SCALE[size];
  return (
    <Box sx={{ display: "grid", gap: large ? 0.5 : 0 }}>
      {handSuitOrder(trump).map((s) => (
        <Typography
          key={s}
          variant={variant}
          component="div"
          // The symbol in a column of its own, so a long suit's ranks wrap beside it, under its first card.
          sx={(t) => ({
            display: "flex",
            gap: t.spacing(large ? 2 : 0.75),
            ...(rankScale !== 1 && { fontSize: `calc(${t.typography[variant].fontSize} * ${rankScale})` }),
          })}
        >
          {/* A bigger symbol on a line exactly as tall as the cards' line (its line height scaled down
              to match), so it's centred on the cards and the rows stay as close together. */}
          <Box
            component="span"
            sx={(t) => ({
              flexShrink: 0,
              ...(scale !== 1 && {
                fontSize: `${scale}em`,
                lineHeight: `calc(${t.typography[variant].lineHeight} / ${scale})`,
              }),
            })}
          >
            <StrainSymbol strain={s} />
          </Box>
          <Box component="span" sx={{ fontWeight: "fontWeightBold", minWidth: 0 }}>
            {hand[s].length === 0 ? (
              <Box component="span" sx={{ color: "text.secondary", fontWeight: "fontWeightRegular", fontStyle: "italic" }}>
                void
              </Box>
            ) : (
              ranks(hand[s])
            )}
          </Box>
        </Typography>
      ))}
    </Box>
  );
}

/**
 * A seat in the hand diagram: a heading strip, "West (Marc)", then the cards in suit rows (a long
 * suit wraps, its next line under its first card).
 */
export function SeatHand({
  seat,
  name,
  away = false,
  hand,
  trump,
  title,
}: {
  seat: Seat;
  /** The player's name, shown after the seat; none in the dev replay. */
  name?: string;
  /** A heading in place of "North (name)" (the play review: "Dummy: North (Ann)"). */
  title?: ReactNode;
  away?: boolean;
  hand: HandT;
  trump: Strain | null;
}) {
  return (
    <>
      <Typography
        variant="subtitle2"
        component="h3"
        noWrap
        sx={{ px: 1, py: { xs: 0.25, sm: 0.5 }, bgcolor: "action.hover", borderBottom: 1, borderColor: "divider", textAlign: "center" }}
      >
        {title ?? (
          <>
            {SEAT_NAMES[seat]} {name && <PlayerName name={`(${name})`} away={away} />}
          </>
        )}
      </Typography>
      {/* Centred as a block, with the suits lined up on the left inside it. */}
      <Box sx={{ width: "fit-content", maxWidth: 1, mx: "auto", px: 1, py: { xs: 0.5, sm: 1 } }}>
        <Hand hand={hand} trump={trump} size="diagram" />
      </Box>
    </>
  );
}
