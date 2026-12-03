// "How do you play?": the bidding card in two taps, asked once on a device with no card saved, just
// before the player first bids with bots or other devices (practice, or starting or joining an
// online game; never a real-cards game, where the card isn't used). A system and a level, Basic
// picked; any single convention can be changed later on the Bidding system page.

import { Button, Stack, Typography } from "@mui/material";
import { useEffect, useState } from "react";
import { type Level, LEVELS, levelCard } from "../../core/bidding/levels";
import type { SystemName, SystemSettings } from "../../core/bidding/system";
import { SuitString } from "../controls/BridgeText";
import { ChoiceGroup } from "../controls/ChoiceGroup";
import { LEVEL_WORDS, LevelDots } from "../controls/LevelDots";
import { SheetDialog } from "../controls/SheetDialog";
import { SystemChoice } from "../controls/SystemChoice";

/** What each level plays, for someone choosing. */
const LEVEL_MEANS: Record<Level, string> = {
  basic: "What most players learn first: Stayman, Jacoby transfers, strong 2♣, weak twos, limit raises, standard Blackwood and Gerber.",
  intermediate: "Basic, plus about what's on the SAYC convention card: Jacoby 2NT, Michaels, unusual 2NT, fourth suit forcing and Roman Key Card Blackwood.",
  advanced: "Everything the bots know, such as Bergen raises, splinters, inverted minors, lebensohl and Texas transfers.",
};

interface Props {
  open: boolean;
  /** Something follows once it's saved (practice, a game): "Save and continue"; else just "Save". */
  goesOn: boolean;
  /** The card chosen. */
  onDone: (card: SystemSettings) => void;
  /** Closed without choosing: nothing starts. */
  onClose: () => void;
}

export function HowDoYouPlayDialog({ open, goesOn, onDone, onClose }: Props) {
  const [system, setSystem] = useState<SystemName>("SAYC");
  const [level, setLevel] = useState<Level>("basic");
  useEffect(() => {
    if (open) {
      setSystem("SAYC");
      setLevel("basic");
    }
  }, [open]);
  const card = levelCard(level, system);

  return (
    <SheetDialog
      open={open}
      title="How do you play?"
      onClose={onClose}
      actions={
        <Button variant="contained" size="large" fullWidth onClick={() => onDone(card)}>
          {goesOn ? "Save and continue" : "Save"}
        </Button>
      }
    >
      <Stack spacing={2.5}>
        <Typography>
          Pick the bidding you know. Your bot partner bids this way, and the bidding review and hints read your bids by it. If you're
          not sure, keep SAYC and Basic.
        </Typography>
        <SystemChoice value={system} onChange={setSystem} />
        <div>
          <ChoiceGroup
            label="Conventions"
            value={level}
            onChange={setLevel}
            choices={LEVELS.map((l) => ({ value: l, label: LEVEL_WORDS[l], sub: <LevelDots level={l} /> }))}
          />
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
            <SuitString text={LEVEL_MEANS[level]} />
          </Typography>
        </div>
        <Typography variant="body2" color="text.secondary">
          You can turn single conventions on or off any time: tap your initial at the top right, then Bidding system.
        </Typography>
      </Stack>
    </SheetDialog>
  );
}
