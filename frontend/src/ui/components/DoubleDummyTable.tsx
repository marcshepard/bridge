import { Box, Table, TableBody, TableCell, TableHead, TableRow, Typography } from "@mui/material";
import type { DoubleDummyTable as Tricks } from "../../core/doubleDummy";
import type { Seat, Strain } from "../../core/types";
import { StrainSymbol } from "../controls/BridgeText";

const STRAIN_ORDER: Strain[] = ["NT", "S", "H", "D", "C"];
const SEAT_ORDER: Seat[] = ["N", "S", "E", "W"];

const cell = { textAlign: "center", border: 1, borderColor: "divider", px: 1.5 } as const;

/** Tricks each declarer takes in each strain, double dummy. A contract that makes (7 or more) stands out. */
export function DoubleDummyTable({ tricks }: { tricks: Tricks }) {
  return (
    <Box>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
        Tricks each player would take as declarer, double dummy
      </Typography>
      <Table size="small" sx={{ width: "auto" }}>
        <TableHead>
          <TableRow>
            <TableCell sx={cell} aria-label="Declarer" />
            {STRAIN_ORDER.map((s) => (
              <TableCell key={s} sx={cell}>
                <Typography variant="subtitle1" component="span">
                  <StrainSymbol strain={s} />
                </Typography>
              </TableCell>
            ))}
          </TableRow>
        </TableHead>
        <TableBody>
          {SEAT_ORDER.map((seat) => (
            <TableRow key={seat}>
              <TableCell component="th" scope="row" sx={{ ...cell, fontWeight: "fontWeightBold" }}>
                {seat}
              </TableCell>
              {STRAIN_ORDER.map((s) => {
                const n = tricks[seat][s];
                return (
                  <TableCell
                    key={s}
                    className="num"
                    sx={{ ...cell, ...(n >= 7 && { bgcolor: "action.selected", fontWeight: "fontWeightBold" }) }}
                  >
                    {n}
                  </TableCell>
                );
              })}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Box>
  );
}
