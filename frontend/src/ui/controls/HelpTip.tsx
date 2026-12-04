// A "?" beside a heading or a number that opens a short explanation of it, so the screen itself
// stays free of explanatory text. A tap (or click, or Enter) opens it, and a tap anywhere else
// closes it. For a longer explanation that should push the content down, use a Collapse instead.
//
// With `text`, the thing itself opens it instead of a "?": a name in a list (a convention on the
// bidding card) as a text button in the primary colour, as items in a list that open something are.
//
// With `trigger`, any button of the caller's opens it (the board chip in the board screen's top row,
// a convention's name under a bid): the caller draws it and spreads in the props it's given.
//
// `children` can be a function of `close`, for a bubble with a button in it (Skip board in the board
// details) that closes the bubble before it acts.

import HelpOutlineIcon from "@mui/icons-material/HelpOutlineOutlined";
import { Box, Button, IconButton, Popover } from "@mui/material";
import { useId, useState, type ReactNode } from "react";

interface Props {
  /** What the button explains, for screen readers: "About matchpoints". */
  label: string;
  /** What it says; a function gets `close`, for a button in the bubble. */
  children: ReactNode | ((close: () => void) => ReactNode);
  /** The words to tap, in place of the "?" (they are then the button's name, and `label` isn't used). */
  text?: ReactNode;
  /** Draws the button that opens it, in place of the "?" or `text`: spread `props` onto it. */
  trigger?: (props: TriggerProps) => ReactNode;
}

/** What a caller's own button needs to open the tip and say so to screen readers. */
export interface TriggerProps {
  onClick: (e: React.MouseEvent<HTMLElement>) => void;
  "aria-expanded": boolean;
  "aria-controls": string | undefined;
  "aria-haspopup": "dialog";
}

export function HelpTip({ label, children, text, trigger }: Props) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const id = useId();
  // A name or the caller's button: the tip lines up under its start; under a "?", centred.
  const alignLeft = text !== undefined || trigger !== undefined;
  return (
    <>
      {trigger ? (
        trigger({
          onClick: (e) => setAnchor(e.currentTarget),
          "aria-expanded": anchor !== null,
          "aria-controls": anchor ? id : undefined,
          "aria-haspopup": "dialog",
        })
      ) : text !== undefined ? (
        // The words are the button's name, so a screen reader hears "Gerber", not the label.
        <Button
          aria-expanded={anchor !== null}
          aria-controls={anchor ? id : undefined}
          aria-haspopup="dialog"
          onClick={(e) => setAnchor(e.currentTarget)}
          sx={{ justifyContent: "flex-start", textAlign: "left", textTransform: "none", typography: "body1" }}
        >
          {/* One span, so the button's spacing doesn't pull the words apart (suit symbols). */}
          <Box component="span">{text}</Box>
        </Button>
      ) : (
        <IconButton
          aria-label={label}
          aria-expanded={anchor !== null}
          aria-controls={anchor ? id : undefined}
          onClick={(e) => setAnchor(e.currentTarget)}
          // A 44px tap target that doesn't push the heading's line taller than the text.
          sx={{ p: 1.5, my: -1.5, color: "text.secondary" }}
        >
          <HelpOutlineIcon fontSize="small" />
        </IconButton>
      )}
      <Popover
        id={id}
        open={anchor !== null}
        anchorEl={anchor}
        onClose={() => setAnchor(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: alignLeft ? "left" : "center" }}
        transformOrigin={{ vertical: "top", horizontal: alignLeft ? "left" : "center" }}
      >
        <Box sx={{ p: 2, maxWidth: (t) => t.spacing(40), typography: "body2", display: "grid", gap: 1 }}>
          {typeof children === "function" ? children(() => setAnchor(null)) : children}
        </Box>
      </Popover>
    </>
  );
}
