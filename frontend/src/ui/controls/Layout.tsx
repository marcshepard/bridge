// Page and section layout used by every screen, so spacing and headings are the same everywhere.
// Sizes come from theme spacing units and typography variants only.

import { Box, Container, Paper, Typography } from "@mui/material";
import type { ReactNode } from "react";

/**
 * A screen: its main column (narrow enough to read on a phone, centred on bigger screens), and an
 * optional `footer` for the screen's main action (or why there's none yet).
 *
 * The app fills the window (see App.tsx): the header at the top and the footer at the bottom stay
 * put, and only the column between them scrolls, so the main action is never out of sight and
 * there's no page scroll round an inner one.
 */
export function Screen({ children, footer }: { children: ReactNode; footer?: ReactNode }) {
  return (
    <>
      <Box component="main" sx={{ flex: 1, minHeight: 0, overflowY: "auto" }}>
        {/* Little room above and below, least on a phone: height is what a phone is short of. */}
        <Container maxWidth="sm" sx={{ py: { xs: 1, sm: 2 } }}>
          {children}
        </Container>
      </Box>
      {footer && (
        <Box sx={{ flexShrink: 0, bgcolor: "background.default", borderTop: 1, borderColor: "divider" }}>
          <Container maxWidth="sm" sx={{ py: 1.5, textAlign: "center" }}>
            {footer}
          </Container>
        </Box>
      )}
    </>
  );
}

/**
 * A titled block of content within a screen. `action` sits at the right of the title (a toggle,
 * say). `tight` closes up the space above, for a section that belongs with the row before it.
 */
export function Section({
  title,
  children,
  id,
  action,
  tight = false,
}: {
  title?: ReactNode;
  children: ReactNode;
  id?: string;
  action?: ReactNode;
  tight?: boolean;
}) {
  return (
    <Box component="section" sx={{ mt: tight ? 1 : 4 }} aria-labelledby={title && id ? id : undefined}>
      {title && (
        <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 1 }}>
          <Typography variant="h6" component="h2" id={id} sx={{ flex: 1 }}>
            {title}
          </Typography>
          {action}
        </Box>
      )}
      {children}
    </Box>
  );
}

/** An outlined card for grouping related content. `highlight` marks it as yours (your result). */
export function Panel({ children, highlight = false }: { children: ReactNode; highlight?: boolean }) {
  return (
    <Paper
      variant="outlined"
      sx={{ p: 2, ...(highlight && { bgcolor: "action.selected", borderColor: "primary.main" }) }}
    >
      {children}
    </Paper>
  );
}

/**
 * The big headline: a large figure with a caption, and optional detail beside it (below it on
 * phones). Used for the board result and the session tally.
 */
export function StatPanel({
  figure,
  caption,
  aside,
  tone = "primary",
}: {
  figure: ReactNode;
  caption: ReactNode;
  aside?: ReactNode;
  tone?: "primary" | "error";
}) {
  return (
    <Panel>
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: { xs: "1fr", sm: aside ? "auto 1fr" : "1fr" },
          gap: 2,
          alignItems: "center",
        }}
      >
        <Box>
          <Typography variant="h3" component="p" className="num" color={tone}>
            {figure}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {caption}
          </Typography>
        </Box>
        {aside && (
          <Box
            sx={{
              borderColor: "divider",
              borderLeft: { sm: 1 },
              borderTop: { xs: 1, sm: 0 },
              pl: { sm: 2 },
              pt: { xs: 2, sm: 0 },
            }}
          >
            {aside}
          </Box>
        )}
      </Box>
    </Panel>
  );
}
