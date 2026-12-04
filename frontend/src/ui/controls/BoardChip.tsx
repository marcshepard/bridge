// Which board this is and how many results it's scored against ("Board 7 · 938 results"), at the top
// left of every board screen, beside the running tally's ScoreChip. Tapping it opens a small bubble
// (HelpTip) with the board details: the game, where the board comes in our game, its results, and
// the join code, for anyone rejoining. A board with few results (FEW_RESULTS or fewer) or none
// shows a warning, on the chip and in the bubble, so you know before you bid that its matchpoints
// rest on few tables, or that there are none. For the owner, the bubble ends with Skip board (the
// caller confirms it): the place to leave a board with too few results to be worth playing.

import WarningIcon from "@mui/icons-material/WarningAmberRounded";
import { Box, Button, Chip, Typography } from "@mui/material";
import { formatJoinCode } from "../labels";
import { HelpTip } from "./HelpTip";

/** At or below this many results, a board's matchpoints rest on too few tables to mean much. */
export const FEW_RESULTS = 9;

interface Props {
  /** The original game's board number. */
  board: number;
  /** Where this board comes in our game, from 1 (shown when it differs from `board`). */
  position: number;
  /** How many boards the game has. */
  boards: number;
  /** The board's results in the original field; null when the game has none on any board (random deals). */
  results: number | null;
  /** The game's title: "The Common Game 10/16/26". */
  title: string;
  /** The game's join code. */
  code: string;
  /** Skip the board (the owner, before its result): the bubble closes and the caller confirms. */
  onSkip?: () => void;
  /** A skip is on its way. */
  skipping?: boolean;
}

/** "938 results", "1 result", "no results". */
export function resultsWords(n: number): string {
  return n === 0 ? "no results" : `${n} ${n === 1 ? "result" : "results"}`;
}

export function BoardChip({ board, position, boards, results, title, code, onSkip, skipping = false }: Props) {
  const few = results !== null && results <= FEW_RESULTS;
  const label = results === null ? `Board ${board}` : `Board ${board} · ${resultsWords(results)}`;
  return (
    <HelpTip
      label="Board details"
      trigger={(props) => (
        <Chip
          {...props}
          label={label}
          color={few ? "warning" : "default"}
          variant={few ? "filled" : "outlined"}
          icon={few ? <WarningIcon /> : undefined}
          aria-label={`${label}${few ? ", few to compare with" : ""}. Show the board details`}
          className="num"
          sx={{ minWidth: 0, maxWidth: "100%" }}
        />
      )}
    >
      {(close) => (
        <>
          <Typography variant="subtitle2" component="p">
            {title}
          </Typography>
          <Box component="span" className="num">
            Board {board} of {boards}
            {position !== board && ` (our board ${position})`}
          </Box>
          <Box component="span" className="num">
            {results === null ? "No results: random deals" : `${resultsWords(results).replace(/^no/, "No")} in the original game`}
          </Box>
          {few && (
            // The sign in the warning colour, the words in full-strength text so they read in both modes.
            <Box component="span" sx={{ display: "flex", gap: 0.5, alignItems: "flex-start", fontWeight: "fontWeightMedium" }}>
              <WarningIcon fontSize="small" sx={{ color: "warning.main" }} aria-hidden />
              {results === 0
                ? "So this board won't be scored against the field: no matchpoints or IMPs."
                : "So the matchpoints on this board rest on very few tables."}
            </Box>
          )}
          <Box component="span">
            Join code <strong className="num">{formatJoinCode(code)}</strong>
          </Box>
          {onSkip && (
            <Button
              variant="outlined"
              fullWidth
              disabled={skipping}
              onClick={() => {
                close();
                onSkip();
              }}
            >
              {skipping ? "Skipping…" : "Skip board"}
            </Button>
          )}
        </>
      )}
    </HelpTip>
  );
}
