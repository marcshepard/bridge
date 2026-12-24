// Importing a game file (a PBN file or a saved Common Game results page), the same way wherever a
// game is imported (Start a game, Practice with bots): the button, and "Where do I get one?" beside it, which opens
// the steps for getting a Common Game results page. The screen reads the file it's handed.

import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import { Alert, Box, Button, Collapse, Link, Stack, TextField, Typography } from "@mui/material";
import { type ReactNode, useState } from "react";
import { ACCEPTED_FILES } from "../../providers/importFile";
import { latestTcgDate, tcgResultsUrl } from "../../providers/tcgPage";
import { type Platform, useInstall } from "../install";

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
      <Stack direction="row" useFlexGap spacing={1} sx={{ flexWrap: "wrap" }}>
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
          <Button variant="outlined" aria-expanded={showHelp} onClick={() => setShowHelp((s) => !s)}>
            Where do I get one?
          </Button>
        )}
      </Stack>
      <Collapse in={showHelp && !loaded} unmountOnExit>
        <TcgHelp extra={extraHelp} />
      </Collapse>
    </Stack>
  );
}

/**
 * What a game file is, then getting a Common Game results page. A phone shows one site at a time, so
 * there's as little as possible to remember while away: the page opens at the right day, what to tap
 * there is read just before leaving, and what to do next is waiting on return (`opened`).
 */
function TcgHelp({ extra }: { extra?: ReactNode }) {
  const { platform } = useInstall();
  const [latest] = useState(() => latestTcgDate(new Date()));
  const [date, setDate] = useState(latest);
  const [opened, setOpened] = useState(false);
  // A half-typed date is "", and a computer's keyboard can type one past the latest.
  const ready = date !== "" && date <= latest;
  return (
    <Alert severity="info" icon={false} sx={{ "& .MuiAlert-message": { flex: 1, minWidth: 0 } }}>
      {opened ? (
        <Stack spacing={1.5} sx={{ alignItems: "flex-start" }}>
          <Typography variant="body2">
            <strong>Saved the page?</strong> Tap <strong>Import game file</strong> above and pick it.
            {platform === "android" && (
              <>
                {" "}
                Not in the list? Tap the search button and type <strong>mht</strong>.
              </>
            )}
            {platform === "ios" && (
              <>
                {" "}
                Look in <strong>Recents</strong>, or the folder you saved it to.
              </>
            )}
          </Typography>
          <Typography variant="body2">
            <strong>No page for that day?</strong> Try another day, or look under{" "}
            <strong>Archived Common Game</strong> at <TcgLink />.
          </Typography>
          <Button variant="outlined" onClick={() => setOpened(false)}>
            Show the steps again
          </Button>
        </Stack>
      ) : (
        <Stack spacing={1.5} sx={{ alignItems: "flex-start" }}>
          <Typography variant="body2">
            Get the hands and results of a past Common Game: open its results page, save it, and import it here. A PBN
            file works too.
          </Typography>
          <TextField
            type="date"
            label="Day of the game"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            error={date > latest}
            helperText={date > latest ? "Too recent: it may still be being played." : undefined}
            slotProps={{ inputLabel: { shrink: true }, htmlInput: { max: latest } }}
          />
          <Box>
            <Typography variant="subtitle2" component="p" sx={{ mb: 0.5 }}>
              On the page that opens
            </Typography>
            <SaveSteps platform={platform} />
          </Box>
          <Button
            variant="outlined"
            endIcon={<OpenInNewIcon />}
            disabled={!ready}
            href={tcgResultsUrl(date)}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => setOpened(true)}
          >
            Open the results page
          </Button>
          <Typography variant="body2">
            Want to be compared with newer players only? Find the 299er page at <TcgLink />.
          </Typography>
        </Stack>
      )}
      {extra}
    </Alert>
  );
}

const TcgLink = () => (
  <Link href="https://thecommongame.com/" target="_blank" rel="noopener noreferrer">
    thecommongame.com
  </Link>
);

/** Saving a web page, on the device it's being read on. */
function SaveSteps({ platform }: { platform: Platform }) {
  const steps: ReactNode[] =
    platform === "ios"
      ? [
          <>
            Tap <strong>Share</strong> (the square with an up arrow). Can't see it? Tap <strong>…</strong> first.
          </>,
          <>
            Tap <strong>Options</strong>, <strong>Web Archive</strong>, <strong>Done</strong>.
          </>,
          <>
            Tap <strong>Save to Files</strong>, then <strong>Save</strong>.
          </>,
          <>Come back here.</>,
        ]
      : platform === "android"
        ? [
            <>
              Tap <strong>⋮</strong> at the top right.
            </>,
            <>
              Tap the download button (<strong>↓</strong>) at the top of the menu.
            </>,
            <>Come back here.</>,
          ]
        : [
            <>
              Press <strong>Ctrl+S</strong> (<strong>Cmd+S</strong> on a Mac).
            </>,
            <>
              Choose <strong>Webpage, HTML only</strong> and save.
            </>,
            <>Come back here.</>,
          ];
  return (
    <Box component="ol" sx={{ m: 0, pl: 2.5, display: "grid", gap: 0.5 }}>
      {steps.map((step, i) => (
        <li key={i}>{step}</li>
      ))}
    </Box>
  );
}
