// Under the top row of the board screen and the result screen: the setup (your seat, the dealer,
// who's vulnerable). Which game and board this is lives in the top row (BoardChip), on every screen.
//
// Before the result the setup is what you need to deal and bid, so it stands out: a line each, in
// bigger type, labels lined up in a column beside a primary-colour rule (`stacked`). On the result
// screen the hands need the room, so it's one small line ("Dealer East (Joe, on your right) ·
// Vulnerable We (N/S)").

import { Box, Typography } from "@mui/material";
import { Fragment, type ReactNode } from "react";

interface Props {
  /** The setup, label and value: ["Dealer", "East (Joe, on your right)"]. */
  rows: [string, ReactNode][];
  /** A line each, in bigger type (the board screen), rather than one small line. */
  stacked?: boolean;
}

export function BoardHeader({ rows, stacked = false }: Props) {
  return (
    <Box sx={{ mb: stacked ? 2.5 : { xs: 1, sm: 1.5 } }}>
      {stacked ? (
        <Box
          component="dl"
          sx={{
            m: 0,
            pl: 1.5,
            borderLeft: 3,
            borderColor: "primary.main",
            display: "grid",
            gridTemplateColumns: "auto 1fr",
            columnGap: 2,
            rowGap: 0.5,
            alignItems: "baseline",
          }}
        >
          {rows.map(([label, value]) => (
            <Box key={label} sx={{ display: "contents" }}>
              <Typography component="dt" variant="body1" color="text.secondary">
                {label}
              </Typography>
              <Typography component="dd" variant="h6" sx={{ m: 0, minWidth: 0, lineHeight: 1.4 }}>
                {value}
              </Typography>
            </Box>
          ))}
        </Box>
      ) : (
        <Typography variant="body2" color="text.secondary">
          {rows.map(([label, value], i) => (
            <Fragment key={label}>
              {i > 0 && " · "}
              {label}{" "}
              <Box component="span" sx={{ color: "text.primary", fontWeight: "fontWeightMedium" }}>
                {value}
              </Box>
            </Fragment>
          ))}
        </Typography>
      )}
    </Box>
  );
}
