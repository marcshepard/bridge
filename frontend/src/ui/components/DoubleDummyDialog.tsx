// A board's double dummy, opened from the optimal contract under the result: what each side can
// make, the optimal contract and why, and how your table's contract would have gone. Explained
// once, at the top, for someone who has never met double dummy.

import { Box, Stack, Typography } from "@mui/material";
import { formatTrickResult } from "../../core/contract";
import { type Par, bestMaking, makeable, parResult } from "../../core/doubleDummy";
import { scoreFor, scoreResult } from "../../core/scoring";
import { type Direction, type Seat, type TableResult, SEAT_NAMES, directionOf } from "../../core/types";
import type { Board } from "../../providers/types";
import { ContractText, ParText, ScoreText } from "../controls/BridgeText";
import { Section } from "../controls/Layout";
import { SheetDialog } from "../controls/SheetDialog";
import type { BoardDoubleDummy } from "../doubleDummy";
import { DoubleDummyTable } from "./DoubleDummyTable";

const SIDE_NAMES: Record<Direction, string> = { NS: "North–South", EW: "East–West" };
const other = (side: Direction): Direction => (side === "NS" ? "EW" : "NS");

interface Props {
  open: boolean;
  onClose: () => void;
  board: Board;
  seat: Seat;
  dd: BoardDoubleDummy;
  /** Your table's result. */
  result: TableResult;
}

export function DoubleDummyDialog({ open, onClose, board, seat, dd, result }: Props) {
  return (
    <SheetDialog open={open} onClose={onClose} title={`Board ${board.number}: double dummy`}>
      <Typography sx={{ mb: 2 }}>
        Double dummy shows what each contract makes when everyone can see all four hands and plays perfectly. Real players
        can't, so treat it as a guide to what was possible.
      </Typography>

      {dd.tricks && (
        <Section title="The most each side can make" id="dd-makeable">
          <Stack component="ul" spacing={0.5} sx={{ pl: 2.5, mt: 0, mb: 2 }}>
            {(["NS", "EW"] as const).map((side) => {
              const makes = makeable(dd.tricks!)[side];
              return (
                <li key={side}>
                  {SIDE_NAMES[side]}:{" "}
                  {makes.length === 0
                    ? "nothing"
                    : makes.map((c, i) => (
                        <span key={c.strain}>
                          {i > 0 && ", "}
                          <ContractText contract={c} />
                        </span>
                      ))}
                </li>
              );
            })}
          </Stack>
          <DoubleDummyTable tricks={dd.tricks} />
        </Section>
      )}

      {dd.par && (
        <Section title="Optimal contract" id="dd-par">
          <Typography>
            <strong>
              <ParText par={dd.par} /> (<ScoreText score={scoreFor(directionOf(seat), dd.par.nsScore)} />)
            </strong>
            {dd.par.contracts.length === 0 && dd.par.nsScore === 0
              ? ". Neither side can make anything."
              : ". This is the contract where neither side gains by bidding further."}{" "}
            <Why par={dd.par} dd={dd} board={board} />
          </Typography>
        </Section>
      )}

      {dd.tricks && (
        <Section title="Your contract" id="dd-yours">
          <Typography>
            <YourContract result={result} dd={dd} />
          </Typography>
        </Section>
      )}
    </SheetDialog>
  );
}

/**
 * Why a sacrifice is the optimal contract: what the other side would make, and what going down
 * costs instead, each from that side's own point of view. "North–South can make 2NT (+120), so
 * East–West do better to bid 3♣ and go 1 down doubled (−100)."
 */
function Why({ par, dd, board }: { par: Par; dd: BoardDoubleDummy; board: Board }) {
  const first = par.contracts[0];
  if (!first || !dd.tricks) return null;
  const down = first.contract.level + 6 - first.tricks;
  if (down <= 0) return null;
  const sacrificer: Direction = first.by === "NS" || first.by === "EW" ? first.by : directionOf(first.by);
  const best = bestMaking(dd.tricks, other(sacrificer), board.vul);
  if (!best) return null;
  const theirs = scoreFor(other(sacrificer), scoreResult(parResult(best), board.vul).nsScore);
  const ours = scoreFor(sacrificer, par.nsScore);
  return (
    <>
      {SIDE_NAMES[other(sacrificer)]} can make <ContractText contract={best.contract} /> (<ScoreText score={theirs} />), so{" "}
      {SIDE_NAMES[sacrificer]} do better to bid <ContractText contract={{ ...first.contract, doubling: "" }} /> and go{" "}
      {down} down doubled (<ScoreText score={ours} />).
    </>
  );
}

/** "4♠ by South takes 9 tricks double dummy (−1). Declarer took 10 at your table." */
function YourContract({ result, dd }: { result: TableResult; dd: BoardDoubleDummy }) {
  if (!result.contract || !result.declarer || !dd.tricks) return <>Passed out at your table.</>;
  const tricks = dd.tricks[result.declarer][result.contract.strain];
  return (
    <Box component="span">
      <ContractText contract={result.contract} /> by {SEAT_NAMES[result.declarer]} takes {tricks} tricks double dummy (
      {formatTrickResult({ ...result, tricks })}). Declarer took {result.tricks} at your table.
    </Box>
  );
}
