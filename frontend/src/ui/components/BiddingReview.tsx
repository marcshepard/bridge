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
import { type CallWords, explainCall, isJudgment, judgmentWords, oneLine, shownWords } from "../../core/bidding/explain";
import { conventionOf, playsConvention } from "../../core/bidding/conventionOf";
import type { SystemSettings, TableSystems } from "../../core/bidding/system";
import { type Seat, SEATS, SEAT_NAMES, directionOf } from "../../core/types";
import type { Board } from "../../providers/types";
import { CallText, SuitString } from "../controls/BridgeText";
import { SheetDialog } from "../controls/SheetDialog";
import { conventionLabel } from "../cardWords";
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
  /** Your own card, and opening it at a convention to turn it off: for a call of your side's that comes from one. */
  myCard?: SystemSettings;
  onTurnOff?: (id: string) => void;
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

export function BiddingReview({ board, calls, seat, names, bots, systems, onSystem, myCard, onTurnOff, meaningsOnly = false }: Props) {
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
          review={review}
          i={open}
          me={seat}
          names={names}
          isMine={!meaningsOnly && mine(review[open])}
          showWhy={!meaningsOnly}
          convention={
            !meaningsOnly && directionOf(review[open].seat) === directionOf(seat) ? { board, calls, systems, myCard, onTurnOff } : undefined
          }
          onPrev={open > 0 ? () => setOpen(open - 1) : undefined}
          onNext={open < review.length - 1 ? () => setOpen(open + 1) : undefined}
          onClose={() => setOpen(null)}
        />
      )}
    </Box>
  );
}

/** The calls as made, for reading call `i` (or, with `instead`, the bot's call in its place) in context. */
function wordsAt(review: ReviewedCall[], i: number, instead?: ReadCall): CallWords {
  const r = review[i]!;
  const calls = review.slice(0, i).map((x) => x.made);
  return explainCall([...calls, instead ?? r.made], i, r.shownBefore[r.seat]);
}

/**
 * What a call means: its name (the engine's, or "Natural" / "Judgment call"), "Alerted" for an
 * artificial or unusual call, which convention of partner's it answers, and what it shows.
 */
function Meaning({ c, w, variant }: { c: ReadCall; w: CallWords; variant?: "body2" }) {
  return (
    <>
      <Typography variant={variant} sx={{ fontWeight: "fontWeightMedium" }}>
        <SuitString text={w.heading} />
        {c.alert && <Chip size="small" label="Alerted" sx={{ ml: 1 }} />}
      </Typography>
      {w.answers && (
        <Typography variant="body2" color="text.secondary">
          <SuitString text={w.answers} />
        </Typography>
      )}
      {w.shows && (
        <Typography variant={variant}>
          Shows <SuitString text={w.shows} />
        </Typography>
      )}
    </>
  );
}

/**
 * What a call in the auction means, and what the bidding had shown before it, shown in place under
 * the auction during the bidding (a dialog there would cover the auction and your hand, which you
 * want to read it against). Meanings only. Closed with its ×, or replaced by tapping another call.
 */
export function CallMeaning({ review, i, me, onClose }: { review: ReviewedCall[]; i: number; me: Seat; onClose: () => void }) {
  const r = review[i]!;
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
        <Meaning c={r.made} w={wordsAt(review, i)} variant="body2" />
      </Box>
      <Box sx={{ mt: 1, pr: 1 }}>
        <ShownBefore r={r} me={me} small />
      </Box>
    </Paper>
  );
}

function CallDialog({
  review,
  i,
  me,
  names,
  isMine,
  showWhy,
  convention,
  onPrev,
  onNext,
  onClose,
}: {
  review: ReviewedCall[];
  i: number;
  me: Seat;
  names: Record<Seat, string>;
  isMine: boolean;
  /** Why a judgment call was made, from the bot's view of the hand: only once every hand is known. */
  showWhy: boolean;
  /** For a call of your side's: what's needed to name its convention and offer to turn it off. */
  convention?: ConventionContext;
  onPrev?: () => void;
  onNext?: () => void;
  onClose: () => void;
}) {
  const r = review[i]!;
  // The bot's estimate explains a judgment call only if the bot would have made it too.
  const why = showWhy && r.agrees && isJudgment(r.made) && r.estimate ? judgmentWords(r.call, r.estimate) : null;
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
          <Meaning c={r.made} w={wordsAt(review, i)} />
          {why && (
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
              <SuitString text={why} />
            </Typography>
          )}
          {convention && r.made.alert && <FromConvention key={i} i={i} me={me} {...convention} />}
        </Box>

        {isMine && <BotVerdict review={review} i={i} />}

        <ShownBefore r={r} me={me} />
      </Stack>
    </SheetDialog>
  );
}

type ConventionContext = {
  board: Board;
  calls: Call[];
  systems: TableSystems;
  myCard?: SystemSettings;
  onTurnOff?: (id: string) => void;
};

/**
 * The convention on your side's card an alerted call comes from ("From Jacoby 2NT"), and, if your
 * own card plays it, a way to turn it off there. Worked out when the call is opened (conventionOf).
 */
function FromConvention({ i, me, board, calls, systems, myCard, onTurnOff }: ConventionContext & { i: number; me: Seat }) {
  const { engine } = useBiddingEngine();
  const id = useMemo(() => {
    if (!engine) return null;
    try {
      return conventionOf(engine, board.hands[me], me, { dealer: board.dealer, vul: board.vul }, calls, i, systems, directionOf(me));
    } catch {
      return null;
    }
  }, [engine, board, calls, i, systems, me]);
  if (!id) return null;
  const mine = !!myCard && playsConvention(myCard, id);
  return (
    <Box sx={{ mt: 1 }}>
      <Typography variant="body2" color="text.secondary">
        <SuitString text={`From ${conventionLabel(id)}${mine ? ", on your card" : ""}.`} />
      </Typography>
      {mine && onTurnOff && (
        <Button variant="outlined" sx={{ mt: 1 }} onClick={() => onTurnOff(id)}>
          Don't play this? Turn it off
        </Button>
      )}
    </Box>
  );
}

/** For your own call: whether the bot would have bid the same, and if not, what, what it means and (a judgment call) why. */
function BotVerdict({ review, i }: { review: ReviewedCall[]; i: number }) {
  const r = review[i]!;
  if (r.agrees) return <Alert severity="success">The bot would bid the same.</Alert>;
  const why = isJudgment(r.bot) && r.estimate ? judgmentWords(r.bot.call, r.estimate) : null;
  return (
    <Alert severity="warning">
      The bot would have bid <strong>{callName(r.bot.call)}</strong>: <SuitString text={oneLine(wordsAt(review, i, r.bot))} />
      {why && (
        <>
          {" "}
          <SuitString text={why} />
        </>
      )}
    </Alert>
  );
}

/**
 * What the bidding had shown before a call, hand by hand ("West (left-hand opponent): 12–21 points,
 * 5+ ♥"): in the call's dialog and in the panel under the auction. Nothing when nobody had shown
 * anything yet. `small`: body2 text, for the panel.
 */
export function ShownBefore({ r, me, small = false }: { r: ReviewedCall; me: Seat; small?: boolean }) {
  const known = SEATS.filter((s) => shownWords(r.shownBefore[s]));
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
              {seatWithRelation(me, s)}: <SuitString text={shownWords(r.shownBefore[s])!} />
            </Typography>
          </li>
        ))}
      </Box>
    </Box>
  );
}
