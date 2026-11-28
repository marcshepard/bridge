// The bidding review: a finished board's auction, each call tappable for what it means and what it
// showed. For yours, whether the bot would have bid the same, and if not, what. The bidding engine
// (EPBot) works it out from the hands and the auction each time, so nothing is stored.
//
// What other people at the table bid is explained (its meaning) but not judged: feedback is only
// for the player it's about.

import CloseIcon from "@mui/icons-material/Close";
import { Alert, Box, Button, Chip, IconButton, Paper, Stack, Typography } from "@mui/material";
import { useMemo, useState } from "react";
import { type Call, callName } from "../../core/auction";
import type { ReadCall, ReviewedCall } from "../../core/bidding/engine";
import { type Shown, rangeWords } from "../../core/bidding/model";
import type { TableSystems } from "../../core/bidding/system";
import { type Seat, SEATS, SEAT_NAMES, SUITS, SUIT_SYMBOLS } from "../../core/types";
import type { Board } from "../../providers/types";
import { CallText, SuitString } from "../controls/BridgeText";
import { SheetDialog } from "../controls/SheetDialog";
import { seatWithRelation } from "../labels";
import { useBiddingEngine } from "../useBiddingEngine";
import { AuctionTable, type CallMark, MarkLegend } from "./Auction";

interface Props {
  board: Board;
  calls: Call[];
  /** Your seat. */
  seat: Seat;
  names: Record<Seat, string>;
  /** Seats held by bots. */
  bots: Seat[];
  /** The card each side bids by. */
  systems: TableSystems;
  /** Open the bidding system page. */
  onSystem?: () => void;
  /**
   * During the play: what each bid means and what the bidding had shown, nothing more. No marks and
   * no comparisons, which would give away the hands nobody can see yet.
   */
  meaningsOnly?: boolean;
}

/** Every call of the auction explained, once the bidding engine has loaded (null until then). */
export function useReviewedAuction(board: Board, calls: Call[], systems: TableSystems): { review: ReviewedCall[] | null; failed: boolean } {
  const { engine, failed } = useBiddingEngine();
  const review = useMemo(() => {
    if (!engine) return null;
    try {
      return engine.review(board.hands, { dealer: board.dealer, vul: board.vul }, calls, systems);
    } catch {
      return null;
    }
  }, [engine, board, calls, systems]);
  return { review, failed };
}

export function BiddingReview({ board, calls, seat, names, bots, systems, onSystem, meaningsOnly = false }: Props) {
  const { review, failed } = useReviewedAuction(board, calls, systems);
  const [open, setOpen] = useState<number | null>(null);
  const isBot = (s: Seat) => bots.includes(s);
  const mine = (r: ReviewedCall) => r.seat === seat && !isBot(seat);

  // Marks are for your own calls only: a bot's call is the bot's view by definition.
  const markOf = (i: number): CallMark | null => {
    const r = review?.[i];
    return r && !meaningsOnly && mine(r) && !r.agrees ? "differs" : null;
  };
  const marks = (review ?? []).map((_, i) => markOf(i)).filter((m): m is CallMark => !!m);
  const differs = (review ?? []).filter((r) => mine(r) && !r.agrees).length;

  return (
    <Box>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
        {failed ? (
          "The bidding bot couldn't load, so the bids can't be explained. Check your connection and reopen the board."
        ) : !review ? (
          "Loading the bidding bot…"
        ) : meaningsOnly ? (
          "Tap a bid to see what it means."
        ) : (
          <>
            Tap a bid to see the{" "}
            {onSystem ? (
              // Opens the bidding system each side bid by: a button that reads as part of the sentence.
              <Button onClick={onSystem} sx={{ p: 0, minWidth: 0, verticalAlign: "baseline", typography: "body2", textTransform: "none" }}>
                bot's evaluation
              </Button>
            ) : (
              "bot's evaluation"
            )}
            .
            {review.some(mine) &&
              (differs === 0 ? " The bot agrees with all your bids." : ` The bot would bid ${differs === 1 ? "one of yours" : `${differs} of yours`} differently.`)}
          </>
        )}
      </Typography>
      <AuctionTable dealer={board.dealer} vul={board.vul} names={names} calls={calls} seat={seat} onOpenCall={review ? setOpen : undefined} marks={markOf} />
      <MarkLegend marks={marks} />
      {open !== null && review?.[open] && (
        <CallDialog
          r={review[open]}
          me={seat}
          names={names}
          isMine={!meaningsOnly && mine(review[open])}
          onPrev={open > 0 ? () => setOpen(open - 1) : undefined}
          onNext={open < review.length - 1 ? () => setOpen(open + 1) : undefined}
          onClose={() => setOpen(null)}
        />
      )}
    </Box>
  );
}

/** What a call means, in the engine's words, with "Alerted" for an artificial or unusual call. */
function Meaning({ c, variant }: { c: ReadCall; variant?: "body2" }) {
  return (
    <>
      <Typography variant={variant}>
        <SuitString text={meaningOf(c)} />
      </Typography>
      {c.alert && <Chip size="small" label="Alerted" sx={{ mt: 0.5 }} />}
    </>
  );
}

/**
 * What a call in the auction means, and what the bidding had shown before it, shown in place under
 * the auction during the bidding (a dialog there would cover the auction and your hand, which you
 * want to read it against). Meanings only. Closed with its ×, or replaced by tapping another call.
 */
export function CallMeaning({ r, me, onClose }: { r: ReviewedCall; me: Seat; onClose: () => void }) {
  const whose = r.seat === me ? "your" : `${SEAT_NAMES[r.seat]}'s`;
  return (
    <Paper variant="outlined" sx={{ mt: 1, p: 1.5, pr: 0.5 }} aria-live="polite">
      <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
        <Typography variant="subtitle1" component="h3" sx={{ flex: 1, fontWeight: "fontWeightBold" }}>
          What {whose} <CallText call={r.call} /> means
        </Typography>
        <IconButton aria-label="Close" onClick={onClose} sx={{ my: -1 }}>
          <CloseIcon />
        </IconButton>
      </Box>
      <Box sx={{ pr: 1 }}>
        <Meaning c={r.made} variant="body2" />
      </Box>
      <Box sx={{ mt: 1, pr: 1 }}>
        <ShownBefore r={r} me={me} small />
      </Box>
    </Paper>
  );
}

function CallDialog({
  r,
  me,
  names,
  isMine,
  onPrev,
  onNext,
  onClose,
}: {
  r: ReviewedCall;
  me: Seat;
  names: Record<Seat, string>;
  isMine: boolean;
  onPrev?: () => void;
  onNext?: () => void;
  onClose: () => void;
}) {
  const shows = describeShown(r.made.shown);
  return (
    <SheetDialog
      open
      title={
        <>
          {SEAT_NAMES[r.seat]} ({names[r.seat]}): <CallText call={r.call} />
        </>
      }
      onClose={onClose}
      actions={
        <Stack direction="row" spacing={1} sx={{ width: 1 }}>
          <Button variant="outlined" fullWidth disabled={!onPrev} onClick={onPrev}>
            Previous bid
          </Button>
          <Button variant="outlined" fullWidth disabled={!onNext} onClick={onNext}>
            Next bid
          </Button>
        </Stack>
      }
    >
      <Stack spacing={2}>
        <Box>
          <Typography variant="subtitle2" component="h3" color="text.secondary">
            What it means
          </Typography>
          <Meaning c={r.made} />
          {shows && (
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
              So far this hand has shown: <SuitString text={shows} />
            </Typography>
          )}
        </Box>

        {isMine && <BotVerdict r={r} />}

        <ShownBefore r={r} me={me} />
      </Stack>
    </SheetDialog>
  );
}

/** For your own call: whether the bot would have bid the same, and if not, what and what it means. */
function BotVerdict({ r }: { r: ReviewedCall }) {
  if (r.agrees) return <Alert severity="success">The bot would bid the same.</Alert>;
  return (
    <Alert severity="warning">
      The bot would have bid <strong>{callName(r.bot.call)}</strong>: <SuitString text={meaningOf(r.bot)} />.
    </Alert>
  );
}

/**
 * What the bidding had shown before a call, hand by hand ("West (left-hand opponent): 12–21 points,
 * 5+ ♥"): in the call's dialog and in the panel under the auction. Nothing when nobody had shown
 * anything yet. `small`: body2 text, for the panel.
 */
export function ShownBefore({ r, me, small = false }: { r: ReviewedCall; me: Seat; small?: boolean }) {
  const known = SEATS.filter((s) => describeShown(r.shownBefore[s]));
  if (known.length === 0) return null;
  return (
    <Box>
      <Typography variant="subtitle2" component="h3" color="text.secondary">
        What the bidding had shown before this
      </Typography>
      <Box component="ul" sx={{ m: 0, pl: 2.5 }}>
        {known.map((s) => (
          <li key={s}>
            <Typography variant={small ? "body2" : "body1"}>
              {seatWithRelation(me, s)}: <SuitString text={describeShown(r.shownBefore[s])!} />
            </Typography>
          </li>
        ))}
      </Box>
    </Box>
  );
}

/** A call's meaning as a sentence; a call the engine gives no words to (most passes) says what it shows instead. */
function meaningOf(c: ReadCall): string {
  if (c.meaning) return c.meaning.charAt(0).toUpperCase() + c.meaning.slice(1);
  if (c.call.kind === "pass") return "Nothing more to say.";
  return describeShown(c.shown) ?? "Natural.";
}

/** What the auction has shown about a hand, in a line ("12–21 points · 5+ ♠"), or null if nothing yet. */
export function describeShown(s: Shown): string | null {
  const parts: string[] = [];
  if (s.hcp[0] > 0 || s.hcp[1] < 37) parts.push(rangeWords(s.hcp, "HCP"));
  for (const strength of s.strength ?? []) {
    const unit = strength.kind === "length" ? "points" : `points with a ${SUIT_SYMBOLS[strength.suit]} fit`;
    parts.push(rangeWords(strength.range, unit));
  }
  for (const suit of SUITS) {
    const [lo, hi] = s.len[suit];
    if (lo > 0 && hi < 13) parts.push(lo === hi ? `${lo} ${SUIT_SYMBOLS[suit]}` : `${lo}–${hi} ${SUIT_SYMBOLS[suit]}`);
    else if (lo > 0) parts.push(`${lo}+ ${SUIT_SYMBOLS[suit]}`);
    else if (hi < 13) parts.push(`at most ${hi} ${SUIT_SYMBOLS[suit]}`);
  }
  if (s.balanced) parts.push("balanced");
  return parts.length ? parts.join(" · ") : null;
}
