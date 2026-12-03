// Playing a shared game. The owner runs the table: every device shows the board the table is on
// (`currentBoard`), and only the owner enters results and moves everyone on to the next board. The
// owner can also look back at an earlier board from the tally, to correct it.
//
// Bidding practice (mode "bidding") is the same table with bots in three seats: each board is only
// bid, then its result screen shows the bidding review. There's never a card play.

import { Alert, Button, Container, Typography } from "@mui/material";
import { useEffect, useMemo, useRef, useState } from "react";
import { type Seat, type TableResult, SEATS, directionOf } from "../../core/types";
import type { SystemSettings } from "../../core/bidding/system";
import {
  toStored,
  compareSessionBoard,
  corrections,
  fromStored,
  pendingContract,
  sessionFromShared,
  tableSystemHolders,
  tableSystems,
  tally as tallyOf,
} from "../../session/session";
import type { Game } from "../../providers/types";
import type { CallDto, ClaimDto, EventSnapshot, PlayDto, ResultDto, SkipBoardResponse } from "../../session/store";
import { callCode, isAuctionOver, parseCall } from "../../core/auction";
import { parseContract } from "../../core/contract";
import { cardCode, claimPassedBy, claimSeatsOf, parseCard } from "../../core/play";
import { doubleDummy, games, profile } from "../../services";
import { BoardInfoDialog, BreakdownDialog, FieldDialog } from "../components/BoardDialogs";
import { BiddingSystemDialog } from "../components/BiddingSystemDialog";
import { TallyDialog } from "../components/TallyDialog";
import { ResultText } from "../controls/BridgeText";
import type { NoticeMessage } from "../controls/Notice";
import { toneOf } from "../controls/ScoreChip";
import { SheetDialog } from "../controls/SheetDialog";
import { formatMargin, isAway } from "../labels";
import { PARTNER_CARD_NOTICE, sideCardNotice } from "../cardWords";
import { EnterResultDialog, type EntryStep } from "./EnterResult";
import { PlayBoard } from "./PlayBoard";

/** How long the finished table stays on screen after the play ends, before the result screen. */
const END_PAUSE_MS = 3000;

type Dialog = EntryStep | "tally" | "info" | "breakdown" | "field" | "skip" | "partners" | null;

interface Props {
  snapshot: EventSnapshot;
  game: Game;
  seat: Seat;
  /** Called with the saved result, so the screen updates without waiting for the live update. */
  onSaved: (result: ResultDto) => void;
  /** Called with the board the owner moved the table to, likewise. */
  onMoved: (board: number) => void;
  onSkipped: (skip: SkipBoardResponse) => void;
  /** Called with a call you made, likewise. */
  onCalled: (call: CallDto) => void;
  /** Called with a card you played, likewise. */
  onPlayed: (play: PlayDto) => void;
  /** Called with a claim you made or answered (null: refused or taken back), likewise. */
  onClaim: (board: number, claim: ClaimDto | null) => void;
  /** Show a notice about something someone else did (see controls/Notice). */
  onNotice: (notice: NoticeMessage) => void;
  /** The owner carried on in a new game with new partners: go to it (its join code). */
  onContinued: (code: string) => void;
  /** Your own card (not this game's, which is fixed), and opening it at a convention to turn it off. */
  myCard: SystemSettings;
  /** Open the Bidding system page (your partner's card first, when your side bids by it). */
  onCard: () => void;
  onTurnOff: (id: string) => void;
}

export function Play({ snapshot, game, seat, onSaved, onMoved, onSkipped, onCalled, onPlayed, onClaim, onNotice, onContinued, myCard, onCard, onTurnOff }: Props) {
  const session = useMemo(
    () => sessionFromShared(game, seat, snapshot.startBoard, snapshot.results),
    [game, seat, snapshot.startBoard, snapshot.results],
  );
  const order = session.boardOrder;
  const isOwner = snapshot.you?.isCreator ?? false;
  const practice = snapshot.mode === "bidding";
  const bots = snapshot.players.filter((pl) => pl.isBot && pl.seat).map((pl) => pl.seat!);
  // On your own with three bots, bidding and playing (practice, or an online game filled with bots):
  // the result screen shows the bidding and play reviews, not buttons for them.
  const practicePlay = isOwner && bots.length === 3 && snapshot.mode === "devices";
  // The card each side bids by (fixed when the game started), for the bots and the review.
  const systems = useMemo(() => tableSystems(snapshot.players), [snapshot.players]);
  const holders = useMemo(() => tableSystemHolders(snapshot.players), [snapshot.players]);
  const [cardsOpen, setCardsOpen] = useState(false);
  // The owner's device makes the bots' calls.
  const autoSeats: Seat[] = isOwner ? bots : [];
  const tableBoard = snapshot.currentBoard;
  // The owner looking back at an earlier board (from the tally); everyone else stays on the table's.
  const [lookingAt, setLookingAt] = useState<number | null>(null);
  const current = isOwner && lookingAt !== null ? lookingAt : tableBoard;
  const [dialog, setDialog] = useState<Dialog>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [skipping, setSkipping] = useState(false);

  // When the table moves on, any look back ends, and so do dialogs about the old board.
  useEffect(() => {
    setLookingAt(null);
    setDialog((d) => (d === "tally" ? d : null));
  }, [tableBoard]);

  // When the play ends (the last card, or a claim accepted), the backend saves the result. The
  // finished table stays on screen for a moment, showing how it went, before the result screen.
  // Noticed while rendering, not in an effect: an effect runs after the screen has redrawn, so the
  // play table would be taken away for one redraw and come back as a fresh copy (with the last
  // trick turned face down).
  const liveBoard = snapshot.results.find((r) => r.onDevices && r.tricks === null)?.board;
  const [ending, setEnding] = useState<number | null>(null);
  const [wasLive, setWasLive] = useState(liveBoard);
  if (wasLive !== liveBoard) {
    setWasLive(liveBoard);
    const r = wasLive === undefined ? undefined : snapshot.results.find((x) => x.board === wasLive);
    if (r?.onDevices && r.tricks !== null) setEnding(r.board);
  }
  // Ended by a claim you neither made nor answered (your partner's, or any while you're dummy), the
  // finished table stays, the claimer's cards face up, until you tap Continue: you weren't asked,
  // so you get a moment to take it in. Only your screen waits: the result is saved, and the table
  // moving on to another board ends it.
  const endedBy = ending === null ? undefined : snapshot.claims.find((k) => k.board === ending);
  const endDeclarer = ending === null ? null : (snapshot.results.find((r) => r.board === ending)?.declarer ?? null);
  const holdEnd =
    !!endedBy && !!endDeclarer && claimPassedBy(endedBy, endDeclarer, claimSeatsOf(seat, endDeclarer, (s) => bots.includes(s)));
  useEffect(() => {
    if (ending === null || holdEnd) return;
    const timer = setTimeout(() => setEnding(null), END_PAUSE_MS);
    return () => clearTimeout(timer);
  }, [ending, holdEnd]);
  useEffect(() => {
    if (ending !== null && ending !== tableBoard) setEnding(null);
  }, [tableBoard]);

  // When the game starts, tell a player whose side bids by their partner's card, if theirs differs:
  // the bots, hints and the review read their bids by their partner's. Only before any board has a
  // result, so it's said once at the start rather than every time the game is opened. (An online
  // board has a row in `results` from its first call, with no tricks yet: that doesn't count.)
  useEffect(() => {
    const started = snapshot.results.some((r) => r.tricks !== null);
    const notice = started ? null : sideCardNotice(snapshot);
    if (!notice) return;
    onNotice({
      key: PARTNER_CARD_NOTICE + snapshot.code,
      text: notice.text,
      severity: "warning",
      persistent: true,
      action: { label: `See ${notice.holder}'s card`, onClick: onCard, help: true },
    });
  }, [snapshot.code]); // once a game

  // Tell everyone else when the owner corrects a board the table has moved on from: it changes
  // the tally.
  const seen = useRef(snapshot.results);
  useEffect(() => {
    const fixed = corrections(seen.current, snapshot.results, snapshot.you?.slot ?? null)
      .filter((r) => r.tricks !== null && r.board !== tableBoard)
      .at(-1);
    seen.current = snapshot.results;
    if (!fixed || fixed.tricks === null) return;
    const who = snapshot.players.find((p) => p.slot === fixed.enteredBy)?.name ?? "Someone";
    onNotice({
      key: `${fixed.board}-${fixed.updatedAt}`,
      text: (
        <>
          {who} corrected board {fixed.board}: now <ResultText result={fromStored({ ...fixed, tricks: fixed.tricks })} />
        </>
      ),
    });
  }, [snapshot.results]); // only on new results, not when you change board

  const board = game.boards.find((b) => b.number === current) ?? game.boards[0]!;
  const comparison = compareSessionBoard(session, game, board.number);
  const tally = useMemo(() => tallyOf(session, game), [session, game]);
  const dir = directionOf(seat);

  const names = Object.fromEntries(
    SEATS.map((s) => [s, snapshot.players.find((p) => p.seat === s)?.name ?? "?"]),
  ) as Record<Seat, string>;
  const mySlot = snapshot.you?.slot ?? null;
  const away = Object.fromEntries(
    SEATS.map((st) => {
      const p = snapshot.players.find((x) => x.seat === st);
      return [st, !!p && isAway(p, mySlot)];
    }),
  ) as Record<Seat, boolean>;
  const owner = snapshot.players.find((p) => p.isCreator)?.name ?? "the owner";
  const shared = snapshot.results.find((r) => r.board === board.number);
  const enteredBy = shared ? (snapshot.players.find((p) => p.slot === shared.enteredBy)?.name ?? null) : null;
  const contract = pendingContract(snapshot.results, board.number);

  // Bidding practice on a game file without double dummy (a Common Game page): the owner's device
  // works out the contract's tricks with perfect play and saves the result, as the owner would
  // enter it with real cards. Everyone else's screen waits for it.
  const unscored = practice && !!shared && !shared.onDevices && shared.tricks === null && !!contract;
  const [scoring, setScoring] = useState<"working" | "failed" | null>(null);
  useEffect(() => {
    if (!unscored || !contract) return setScoring(null);
    if (!isOwner || !doubleDummy) return setScoring(doubleDummy && !isOwner ? "working" : "failed");
    let cancelled = false;
    setScoring("working");
    void doubleDummy
      .tricks([{ hands: board.hands, strain: contract.contract.strain, declarer: contract.declarer }])
      .then(async ([tricks]) => {
        if (cancelled) return;
        onSaved(await games.saveResult(snapshot.code, board.number, toStored({ contract: contract.contract, declarer: contract.declarer, tricks: tricks! })));
      })
      .catch(() => !cancelled && setScoring("failed"));
    return () => {
      cancelled = true;
    };
  }, [unscored, board.number]);

  const position = order.indexOf(board.number);
  const next = order[order.indexOf(tableBoard) + 1] ?? null;
  const skipped = shared?.contract === "SKIP";
  const canSkip = isOwner && snapshot.mode === "cards" && board.number === tableBoard && !comparison && !skipped;
  // Carrying on with new partners: an online game with other people in it (not practice), between
  // boards, with a board left. The new game starts from the next board.
  const people = snapshot.players.filter((p) => !p.isBot).length;
  const canSwap = isOwner && snapshot.mode === "devices" && people >= 2 && next !== null && board.number === tableBoard;
  const [swapping, setSwapping] = useState(false);

  // Your game history (the avatar menu): an online game with other people in it, not practice or
  // real cards. Updated after each board with the running tally and who's at the table.
  const historyOn = snapshot.mode === "devices" && people >= 2 && tally.played > 0;
  useEffect(() => {
    if (!historyOn) return;
    const at = (s: Seat) => {
      const p = snapshot.players.find((x) => x.seat === s);
      return { name: p?.name ?? "?", bot: p?.isBot ?? false };
    };
    profile.recordGame({
      code: snapshot.code,
      startedAt: snapshot.createdAt,
      title: snapshot.title,
      direction: dir,
      net: tally.margin,
      boards: tally.played,
      partner: at(SEATS.find((s) => s !== seat && directionOf(s) === dir)!),
      opponents: SEATS.filter((s) => directionOf(s) !== dir).map(at),
    });
  }, [historyOn, tally.played, tally.margin, snapshot.players]);
  async function newPartners() {
    if (!canSwap || swapping) return;
    setSwapping(true);
    setDialog(null);
    try {
      await act("Couldn't start the new game", async () => onContinued(await games.continueWithNewPartners(snapshot.code)));
    } finally {
      setSwapping(false);
    }
  }

  const tallyLabel = tally.played === 0 ? `${dir}: no boards yet` : `${dir} ${formatMargin(tally.margin)}`;

  const live = !!shared && shared.onDevices && shared.tricks === null;
  // Playing the board again: practice only (you and three bots), from the table's board once it's
  // over, so you can try again after the reviews. The new result replaces the old.
  const canReplay =
    isOwner && bots.length === 3 && snapshot.mode !== "cards" && board.number === tableBoard && !!shared && !live && shared.contract !== "" && !skipped;
  // Being bid on the devices: the result has no contract yet. Passed out, the finished auction
  // stays on screen for the moment after, like the play table.
  const bidding =
    (live && shared.contract === "") || (ending === board.number && shared?.contract === "PASS" && snapshot.calls.some((k) => k.board === board.number));
  // The contract on the play table: also for the moment after play ends, once the result is in.
  const playContract =
    contract ??
    (ending === board.number && shared?.declarer && parseContract(shared.contract)
      ? { contract: parseContract(shared.contract)!, declarer: shared.declarer }
      : null);
  const calls = useMemo(
    () =>
      snapshot.calls
        .filter((k) => k.board === board.number)
        .sort((a, b) => a.seq - b.seq)
        .map((k) => parseCall(k.call)!),
    [snapshot.calls, board.number],
  );
  const cards = useMemo(
    () =>
      snapshot.plays
        .filter((p) => p.board === board.number)
        .sort((a, b) => a.seq - b.seq)
        .map((p) => parseCard(p.card)!),
    [snapshot.plays, board.number],
  );

  /** For the board's buttons: a failure shows above the board, like a failed save. */
  async function act(what: string, run: () => Promise<void>) {
    setSaveError(null);
    try {
      await run();
    } catch (e) {
      setSaveError(`${what}: ${(e as Error).message}`);
    }
  }

  async function save(result: TableResult, contractOnly: boolean) {
    setSaveError(null);
    try {
      const stored = toStored(result);
      onSaved(await games.saveResult(snapshot.code, board.number, contractOnly ? { ...stored, tricks: null } : stored));
      setDialog(null);
    } catch (e) {
      setSaveError(`Couldn't save the result: ${(e as Error).message}`);
    }
  }

  async function skip() {
    if (!canSkip || skipping) return;
    setSkipping(true);
    setDialog(null);
    try {
      await act("Couldn't skip the board", async () => onSkipped(await games.skipBoard(snapshot.code, board.number)));
    } finally {
      setSkipping(false);
    }
  }

  return (
    <>
      {/* Above the screen, outside the part that scrolls, so it can't be missed. */}
      {saveError && (
        <Container maxWidth="sm" sx={{ pt: 2, flexShrink: 0 }}>
          <Alert severity="error" onClose={() => setSaveError(null)}>
            {saveError}
          </Alert>
        </Container>
      )}
      <PlayBoard
        // A new board is a fresh screen, scrolled to the top.
        key={board.number}
        code={snapshot.code}
        title={snapshot.title}
        board={board}
        position={position + 1}
        seat={seat}
        names={names}
        away={away}
        tally={{
          label: tallyLabel,
          tone: tally.played > 0 ? toneOf(tally.margin) : "neutral",
          ariaLabel: `Running tally: ${tallyLabel}. Show board by board.`,
        }}
        comparison={comparison}
        contract={playContract}
        isOwner={isOwner}
        owner={owner}
        onTally={() => setDialog("tally")}
        onBoardInfo={() => setDialog("info")}
        onEnterResult={() => setDialog("result")}
        onEnterContract={() => setDialog("contract")}
        onSkip={canSkip ? () => setDialog("skip") : undefined}
        skipping={skipping}
        skipped={skipped}
        onStartPlay={
          isOwner && snapshot.mode !== "cards"
            ? () => void act("Couldn't start playing", async () => onSaved(await games.startCardPlay(snapshot.code, board.number)))
            : undefined
        }
        bidding={
          bidding
            ? {
                bots,
                autoSeats,
                systems,
                calls,
                onCall: async (seq, call) => onCalled(await games.call(snapshot.code, board.number, seq, callCode(call))),
              }
            : null
        }
        scoring={scoring}
        review={
          !bidding && calls.length > 0 && isAuctionOver(calls) && (practice || comparison)
            ? { calls, bots, systems, inline: practice || practicePlay, onSystem: () => setCardsOpen(true), myCard, onTurnOff }
            : null
        }
        playReview={
          !bidding && !live && ending !== board.number && comparison && shared?.onDevices && cards.length > 0
            ? { calls, cards, bots, systems }
            : null
        }
        play={
          !practice && !bidding && (live || ending === board.number) && playContract
            ? {
                bots,
                playsForBots: isOwner,
                calls,
                systems,
                cards,
                claim: snapshot.claims.find((k) => k.board === board.number) ?? null,
                onPlay: async (seq, card) => onPlayed(await games.playCard(snapshot.code, board.number, seq, cardCode(card))),
                onClaim: async (tricks, seat) => onClaim(board.number, await games.claim(snapshot.code, board.number, tricks, seat)),
                onAnswerClaim: async (accept, seat) => onClaim(board.number, await games.answerClaim(snapshot.code, board.number, accept, seat)),
                onWithdrawClaim: async () => {
                  await games.withdrawClaim(snapshot.code, board.number);
                  onClaim(board.number, null);
                },
                onContinue: holdEnd && ending === board.number ? () => setEnding(null) : undefined,
              }
            : null
        }
        onCorrect={isOwner && !practice ? () => setDialog("correct") : undefined}
        onBreakdown={() => setDialog("breakdown")}
        onField={() => setDialog("field")}
        next={next}
        // Moving on is the owner's, from the table's board; from one they're looking back at, it's back.
        backTo={board.number !== tableBoard ? { board: tableBoard, onBack: () => setLookingAt(null) } : null}
        onNext={
          isOwner && next !== null && board.number === tableBoard
            ? () =>
                void act("Couldn't move to the next board", async () => {
                  await games.moveTo(snapshot.code, next);
                  onMoved(next);
                })
            : undefined
        }
        onNewPartners={canSwap && !swapping ? () => setDialog("partners") : undefined}
        onReplay={
          canReplay
            ? () => void act("Couldn't replay the board", async () => onSaved(await games.replayBoard(snapshot.code, board.number)))
            : undefined
        }
      />

      {canSwap && dialog === "partners" && (
        <SheetDialog
          open
          title="Play on with new partners?"
          onClose={() => setDialog(null)}
          actions={
            <>
              <Button onClick={() => setDialog(null)}>Cancel</Button>
              <Button variant="contained" onClick={() => void newPartners()}>
                Start new game
              </Button>
            </>
          }
        >
          <Typography>
            This game ends here, and a new one starts at board {next}, with the same boards. Everyone here is asked to
            join it, and you choose the seats in its lobby as usual. This game's tally is kept: each game shows in
            everyone's game history.
          </Typography>
        </SheetDialog>
      )}

      {canSkip && dialog === "skip" && (
        <SheetDialog
          open
          title={`Skip board ${board.number}?`}
          onClose={() => setDialog(null)}
          actions={
            <>
              <Button onClick={() => setDialog(null)}>Cancel</Button>
              <Button variant="contained" onClick={() => void skip()}>Skip board</Button>
            </>
          }
        >
          <Typography>
            This board won't count in the score. {next === null ? "This is the last board." : `Everyone will move to board ${next}.`}
          </Typography>
        </SheetDialog>
      )}

      {isOwner && (dialog === "contract" || dialog === "result" || dialog === "correct") && (
        <EnterResultDialog
          open
          // The result after the contract needs only the tricks; without one (shouldn't happen: its
          // button waits for the contract), it takes both.
          step={dialog === "result" ? (contract ? "result" : "full") : dialog}
          board={board}
          seat={seat}
          names={names}
          initial={comparison ? comparison.ours.result : contract ? { ...contract, tricks: null } : null}
          onSave={(r, contractOnly) => void save(r, contractOnly)}
          lastSavedBy={enteredBy}
          onClose={() => setDialog(null)}
        />
      )}
      <BiddingSystemDialog
        open={cardsOpen}
        onClose={() => setCardsOpen(false)}
        cards={[
          { label: "Your side", system: systems[directionOf(seat)], holder: holders[directionOf(seat)] },
          { label: "Opponents", system: systems[directionOf(seat) === "NS" ? "EW" : "NS"], holder: holders[directionOf(seat) === "NS" ? "EW" : "NS"] },
        ]}
      />
      <TallyDialog
        open={dialog === "tally"}
        onClose={() => setDialog(null)}
        tally={tally}
        direction={dir}
        // Only the owner looks back at earlier boards: everyone else keeps to the table's.
        onOpenBoard={
          isOwner
            ? (b) => {
                setLookingAt(b === tableBoard ? null : b);
                setDialog(null);
              }
            : undefined
        }
      />
      <BoardInfoDialog
        open={dialog === "info"}
        onClose={() => setDialog(null)}
        board={board}
        position={position + 1}
        title={snapshot.title}
        game={game}
      />
      {comparison && (
        <>
          <BreakdownDialog open={dialog === "breakdown"} onClose={() => setDialog(null)} board={board} seat={seat} c={comparison} />
          <FieldDialog open={dialog === "field"} onClose={() => setDialog(null)} board={board} seat={seat} c={comparison} />
        </>
      )}
    </>
  );
}
