// SAYC or 2/1 game forcing, with a line saying what the chosen one is. Used on the Bidding system page
// and in "How do you play?".

import { Box, Typography } from "@mui/material";
import { type SystemName, SETTING_FIELDS, defaultsFor } from "../../core/bidding/system";
import { SuitString } from "./BridgeText";
import { ChoiceGroup } from "./ChoiceGroup";

const SYSTEMS: { value: SystemName; label: string }[] = [
  { value: "SAYC", label: "SAYC" },
  { value: "21GF", label: "2/1 game forcing" },
];

export function SystemChoice({ value, onChange }: { value: SystemName; onChange?: (v: SystemName) => void }) {
  // The system field's own words, which depend only on the system.
  const words = SETTING_FIELDS.find((f) => f.key === "system")!.help(defaultsFor(value));
  return (
    <Box>
      {onChange && <ChoiceGroup label="System" value={value} onChange={onChange} choices={SYSTEMS} />}
      <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
        <SuitString text={words} />
      </Typography>
    </Box>
  );
}
