// A convention's level as dots: ● Basic, ●● Intermediate, ●●● Advanced. Small and plain, so a list
// of conventions stays easy to scan; the level's name is there for screen readers and as a tooltip.
// Always three dots wide (the missing ones hidden), so the names beside them line up.

import { Box } from "@mui/material";
import type { Level } from "../../core/bidding/levels";

export const LEVEL_WORDS: Record<Level, string> = { basic: "Basic", intermediate: "Intermediate", advanced: "Advanced" };
const FILLED: Record<Level, number> = { basic: 1, intermediate: 2, advanced: 3 };

export function LevelDots({ level }: { level: Level | null }) {
  const n = level ? FILLED[level] : 0;
  return (
    <Box
      component="span"
      role={level ? "img" : undefined}
      aria-label={level ? LEVEL_WORDS[level] : undefined}
      aria-hidden={level ? undefined : true}
      title={level ? LEVEL_WORDS[level] : undefined}
      sx={{ typography: "body2", color: "text.secondary", letterSpacing: "0.1em", whiteSpace: "nowrap" }}
    >
      {"●".repeat(n)}
      <Box component="span" sx={{ visibility: "hidden" }}>
        {"●".repeat(3 - n)}
      </Box>
    </Box>
  );
}

/** The dots as text, for a sentence: "every ● convention". */
export const levelDotsText = (level: Level) => "●".repeat(FILLED[level]);
