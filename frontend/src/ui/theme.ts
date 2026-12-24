// The MUI theme. Colours, typography sizes and spacing are MUI's defaults; components refer to
// theme tokens (palette roles like "error.main", spacing units, typography variants) rather than
// hard-coded values. App-wide adjustments live here and only here:
//
// - Font: Atkinson Hyperlegible, designed for low-vision readability (the screen lies next to your
//   cards). Sizes and weights stay MUI's defaults.
// - Buttons in sentence case (no ALL-CAPS), and at least 44px tall for tapping at the table.
// - Selected toggle buttons filled with the primary colour, so the picked level/strain/declarer
//   stands out at a glance. Unpicked ones in full text colour rather than MUI's grey, so an
//   enabled button never looks disabled.
// - Tabular digits for any element with class "num", so score columns line up.
// - Screen content with narrower side margins on a phone (8px), so the play table's boxes have room.
// - Printed hand records (components/HandRecords.tsx): print-only styles, in points and inches as
//   paper wants rather than theme units, and black ink on white whatever the screen's mode.
//
// - Colours (light and dark), the only custom ones in the app:
//   - Primary: table green, a mid green with a touch of blue, so it stays clearly green (not
//     red or brown) for red-green colour-blind eyes. Same as the app icon (public/icon.svg) and
//     the browser bar tint (index.html, manifest). White text on it passes WCAG AA (about 5:1).
//     Dark mode uses a lighter version so it reads on a dark page.
//   - Secondary: card-back gold, a warm accent for highlights.
//   - Background and paper: a faint green-grey page with near-white cards (dark mode: deep
//     green-black page, slightly lighter cards), rather than plain white or black.
//   - The header stays table green in both modes (MUI would otherwise make it near-black in dark
//     mode, the same as the page). Your avatar on it is a white circle with a green letter.
//   - Card faces (palette.card), for hands drawn as playing cards: a white face with near-black
//     and red ink, as on real cards, so they read the same in both modes. Dark mode dims the face
//     a little so the cards don't glare.
//   - The bidding box (BID_COLOURS): Pass shaded success green, X and XX shaded error red.
//   - Whose turn it is (palette.turn): a light green tint behind the seat box that plays next, not
//     MUI's grey "selected" shade, which read as greyed out (disabled).
//   Everything else (error red for hearts and diamonds, text colours) is MUI's default.
//
// Light unless you turn on Dark mode in the avatar menu (MUI's useColorScheme; MUI remembers the
// choice in the browser).

import { createTheme } from "@mui/material/styles";

/** A playing card's face: `face` background, `edge` border, `ink` for ♠♣, `red` for ♥♦. */
interface CardColours {
  face: string;
  edge: string;
  ink: string;
  red: string;
}

declare module "@mui/material/styles" {
  interface Palette {
    card: CardColours;
    /** The background of the seat box whose turn it is: a light tint of the primary green. */
    turn: string;
  }
  interface PaletteOptions {
    card?: CardColours;
    turn?: string;
  }
}

/**
 * The bidding box's shades, as on a club's bidding cards: Pass green, X and XX red. Palette roles,
 * so they follow light and dark mode; change them here.
 */
export const BID_COLOURS = { pass: "success", double: "error", redouble: "error" } as const;

/** Card-table green: the app icon, the header and the browser bar. */
export const TABLE_GREEN = "#1b7f5e";

/**
 * Printed hand records: never on screen; when printing, the only thing on the page. One seat per
 * page, six boards across in rows that are never split between pages: 36 boards fit a Letter or
 * A4 page per seat at 11pt.
 */
const HAND_RECORD_STYLES = {
  ".hand-records": { display: "none" },
  "@media print": {
    "@page": { size: "auto", margin: "0.4in" },
    "body:has(> .hand-records)": { background: "#ffffff" },
    "body:has(> .hand-records) > :not(.hand-records)": { display: "none !important" },
    ".hand-records": { display: "block", color: "#000000", fontSize: "11pt", lineHeight: 1.25 },
    ".hand-records-seat": { breakBefore: "page" },
    ".hand-records-seat:first-of-type": { breakBefore: "auto" },
    ".hand-records-heading": { display: "flex", justifyContent: "space-between", fontSize: "12pt", marginBottom: "10pt" },
    ".hand-records-row": { display: "grid", gridTemplateColumns: "repeat(6, 1fr)", columnGap: "8pt", marginBottom: "10pt", breakInside: "avoid" },
    ".hand-records-red": { color: "#c62828" },
    ".hand-records-cards": { color: "#000000", letterSpacing: "0.5pt" },
  },
} as const;

export const theme = createTheme({
  cssVariables: { colorSchemeSelector: "class" },
  colorSchemes: {
    light: {
      palette: {
        primary: { main: TABLE_GREEN },
        secondary: { main: "#c99a1e", contrastText: "#1f1a0b" },
        background: { default: "#eef3f0", paper: "#fafcfb" },
        card: { face: "#ffffff", edge: "#9aa59f", ink: "#1a1a1a", red: "#c62828" },
        turn: "#dcefe6",
      },
    },
    dark: {
      palette: {
        primary: { main: "#6fd1aa" },
        secondary: { main: "#e2bd57" },
        background: { default: "#0e1714", paper: "#16221d" },
        card: { face: "#e6ebe8", edge: "#0e1714", ink: "#1a1a1a", red: "#b71c1c" },
        turn: "#1f3b30",
      },
    },
  },
  typography: {
    fontFamily: '"Atkinson Hyperlegible", system-ui, -apple-system, "Segoe UI", sans-serif',
    button: { textTransform: "none" },
  },
  components: {
    MuiCssBaseline: {
      styleOverrides: {
        ".num": { fontVariantNumeric: "tabular-nums" },
        // Cards, bids and the play table: text you tap, never select. Selectable text makes Chrome on
        // Android look the word up ("Touch to Search") when you tap a card that isn't a button.
        ".no-select": { userSelect: "none", WebkitUserSelect: "none", WebkitTouchCallout: "none" },
        ...HAND_RECORD_STYLES,
      },
    },
    MuiAppBar: {
      styleOverrides: {
        // Repeated for dark mode, where MUI's own dark-mode rule would otherwise win.
        root: ({ theme }) => {
          const green = { backgroundColor: TABLE_GREEN, color: "#ffffff", backgroundImage: "none" };
          return { ...green, ...theme.applyStyles("dark", green) };
        },
      },
    },
    MuiContainer: {
      styleOverrides: {
        // Narrower side margins on a phone (8px, not MUI's 16px), so the play table's boxes have
        // room for a long suit on one line. Wider screens keep MUI's margins.
        root: ({ theme }) => ({
          [theme.breakpoints.down("sm")]: { paddingLeft: theme.spacing(1), paddingRight: theme.spacing(1) },
        }),
      },
    },
    MuiAvatar: {
      styleOverrides: { colorDefault: { backgroundColor: "#ffffff", color: TABLE_GREEN, fontWeight: 700 } },
    },
    // A <button> doesn't inherit the page font; without this, anything built on ButtonBase (a
    // playable card, a banner) switches to the browser's button font when it becomes tappable.
    MuiButtonBase: {
      styleOverrides: { root: { fontFamily: "inherit" } },
    },
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: { root: ({ theme }) => ({ minHeight: theme.spacing(5.5) }) },
    },
    // Everything you tap is at least 44px, as buttons are (docs/UX.md). A chip keeps its slim look:
    // its tap area reaches a little past it.
    MuiIconButton: {
      styleOverrides: { root: ({ theme }) => ({ minWidth: theme.spacing(5.5), minHeight: theme.spacing(5.5) }) },
    },
    MuiMenuItem: {
      styleOverrides: { root: ({ theme }) => ({ minHeight: theme.spacing(5.5), [theme.breakpoints.up("sm")]: { minHeight: theme.spacing(5.5) } }) },
    },
    MuiChip: {
      styleOverrides: {
        root: ({ theme }) => ({
          "&.MuiChip-clickable": { position: "relative" },
          "&.MuiChip-clickable::before": { content: '""', position: "absolute", inset: `${theme.spacing(-0.875)} 0` },
        }),
      },
    },
    MuiToggleButton: {
      styleOverrides: {
        // Selected: filled with the primary colour. A button with a colour of its own (the bidding
        // box's Pass and X / XX) keeps the same border and text as the rest and only takes a light
        // shade of that colour as its background until it's picked.
        root: ({ theme, ownerState }) => {
          const own = ownerState.color && ownerState.color !== "standard" ? theme.vars.palette[ownerState.color] : null;
          return {
            textTransform: "none",
            // Unpicked in full text colour, not MUI's grey, which looked nearly as off as a disabled button.
            color: theme.vars.palette.text.primary,
            ...(own && {
              "&:not(.Mui-disabled):not(.Mui-selected)": { backgroundColor: `rgba(${own.mainChannel} / 0.14)` },
              "&:not(.Mui-disabled):not(.Mui-selected):hover": { backgroundColor: `rgba(${own.mainChannel} / 0.24)` },
            }),
            "&.Mui-selected, &.Mui-selected:hover": {
              backgroundColor: theme.vars.palette.primary.main,
              color: theme.vars.palette.primary.contrastText,
            },
          };
        },
      },
    },
  },
});
