// Importing a game file (a PBN file or a saved Common Game results page), the same way wherever a
// game is imported (Start a game, Practice with bots): the button, and a "?" beside it that opens the
// steps for getting a Common Game results page. The screen reads the file it's handed.

import HelpOutlineIcon from "@mui/icons-material/HelpOutlineOutlined";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import { Alert, Box, Button, Collapse, IconButton, Link, Stack, TextField, Typography } from "@mui/material";
import { type ReactNode, useState } from "react";
import { ButtonPicture } from "../controls/ButtonPicture";
import { ACCEPTED_FILES } from "../../providers/importFile";
import { latestTcgDate, tcgResultsUrl } from "../../providers/tcgPage";
import { useInstall } from "../install";
import { SafariShareStep } from "./SafariShareStep";

interface Props {
  /** A file is already loaded: the button offers a different one. */
  loaded: boolean;
  onFile: (file: File) => void;
  /** More help, after the steps, for this screen only. */
  extraHelp?: ReactNode;
}

export function GameFileUpload({ loaded, onFile, extraHelp }: Props) {
  const [showHelp, setShowHelp] = useState(false);
  return (
    <Stack spacing={2}>
      <Box>
        <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
          <Button variant="outlined" component="label">
            {loaded ? "Import a different file" : "Import game file"}
            <input
              hidden
              type="file"
              accept={ACCEPTED_FILES}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onFile(f);
                e.target.value = "";
              }}
            />
          </Button>
          {!loaded && (
            <IconButton aria-label="How to get a game file" aria-expanded={showHelp} onClick={() => setShowHelp((s) => !s)}>
              <HelpOutlineIcon />
            </IconButton>
          )}
        </Stack>
        {!loaded && (
          <Typography variant="caption" color="text.secondary" component="p" sx={{ mt: 0.5 }}>
            A Common Game results page you've saved, or a PBN file
          </Typography>
        )}
      </Box>
      <Collapse in={showHelp && !loaded} unmountOnExit>
        <TcgSteps extra={extraHelp} />
      </Collapse>
    </Stack>
  );
}

/** "2026-12-22" → "Dec 22", as this device writes it. */
const shortDay = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric" });

/**
 * Getting a past Common Game, as one path from choosing the day to importing the page. Each control is
 * in the step it belongs to, so it's clear what it's for. How to save comes before the button that
 * leaves for their site: a phone shows one site at a time.
 */
function TcgSteps({ extra }: { extra?: ReactNode }) {
  const { platform, mac, standalone } = useInstall();
  const [latest] = useState(() => latestTcgDate(new Date()));
  const [date, setDate] = useState(latest);
  // A half-typed date is "", and a computer's keyboard can type one past the latest.
  const ready = date !== "" && date <= latest;
  return (
    <Alert severity="info" icon={false} sx={{ "& .MuiAlert-message": { flex: 1, minWidth: 0 } }}>
      <Typography variant="body2" sx={{ mb: 1 }}>
        In <strong>The Common Game</strong>, clubs across North America play the same boards. To replay one:
      </Typography>
      <Box component="ol" sx={{ m: 0, pl: 2.5, display: "grid", gap: 1.5 }}>
        <li>
          Choose which day's game to play.
          <TextField
            type="date"
            size="small"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            error={date > latest}
            helperText={date > latest ? "Too recent: it may still be being played." : undefined}
            slotProps={{ htmlInput: { max: latest, "aria-label": "Day of the game" } }}
            sx={{ display: "block", mt: 1 }}
          />
        </li>
        <li>
          Open that day's results on their site.{" "}
          {platform === "ios" ? (
            <>
              There, in Safari, save the page:
              <Box component="ul" sx={{ m: 0, mt: 0.5, pl: 2.5, display: "grid", gap: 0.5 }}>
                <li>
                  <SafariShareStep />
                </li>
                <li>
                  Tap <strong>Options</strong>, <strong>Web Archive</strong>, <strong>Done</strong>.
                  {standalone && " No Options? Open the page in Safari first."}
                </li>
                <li>
                  Tap <strong>Save to Files</strong>, then <strong>Save</strong>.
                </li>
              </Box>
            </>
          ) : platform === "android" && standalone ? (
            <>
              There:
              {/* The installed app opens links in a small browser of its own, which can't save a page. */}
              <Box component="ul" sx={{ m: 0, mt: 0.5, pl: 2.5, display: "grid", gap: 0.5 }}>
                <li>
                  Tap <ButtonPicture of="menu" />, then <strong>Open in Chrome</strong>.
                </li>
                <li>
                  Tap <ButtonPicture of="menu" /> again, then the download button (<ButtonPicture of="download" />).
                </li>
              </Box>
            </>
          ) : platform === "android" ? (
            <>
              There, in Chrome, save the page: tap <ButtonPicture of="menu" />, then the download button (<ButtonPicture of="download" />).
            </>
          ) : (
            <>
              There, press <strong>{mac ? "Cmd+S" : "Ctrl+S"}</strong> to save the page. Leave the file type as it is.
            </>
          )}
          <Box sx={{ mt: 1 }}>
            <Button
              variant="outlined"
              endIcon={<OpenInNewIcon />}
              disabled={!ready}
              href={tcgResultsUrl(date)}
              target="_blank"
              rel="noopener noreferrer"
            >
              {ready ? `Open the ${shortDay(date)} results` : "Open the results"}
            </Button>
          </Box>
        </li>
        <li>
          Come back to {standalone ? "Bridge Replay" : "this page"}, tap <strong>Import game file</strong> above, and pick the page you saved.
          {platform === "android" && (
            <>
              {" "}
              Can't see it? Search for <strong>mht</strong>.
            </>
          )}
          {platform === "ios" && (
            <>
              {" "}
              It's in <strong>Recents</strong>.
            </>
          )}
        </li>
      </Box>
      <Typography variant="body2" sx={{ mt: 1.5 }}>
        No results, or want the newer players' (299er) ones? Try <strong>Archived Common Game</strong> at{" "}
        <Link href="https://thecommongame.com/" target="_blank" rel="noopener noreferrer">
          thecommongame.com
        </Link>
        .
      </Typography>
      {extra}
    </Alert>
  );
}
