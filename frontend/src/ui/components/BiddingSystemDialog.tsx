// The bidding system: SAYC or 2/1 game forcing as the bidding engine (EPBot) plays them, with each
// choice in plain words, and everything else it plays listed as it comes.
//
// Two ways to open it. Your own card (from the menu or the practice screen): you can change the
// choices, and they're kept on this device for the games you start or join. A game's cards (from a
// bidding review): read-only, the card each side of that game bids by.

import ExpandLessIcon from "@mui/icons-material/ExpandLess";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import { Alert, Box, Button, Collapse, Stack, Switch, Typography } from "@mui/material";
import { type ReactNode, useMemo, useState } from "react";
import { type SystemName, type SystemSettings, CHOSEN_CONVENTIONS, SETTING_FIELDS, defaultsFor, fieldValue, isDefault } from "../../core/bidding/system";
import { CARD_PLAY_CONVENTIONS, CONVENTION_WORDS } from "../conventionWords";
import { useBiddingEngine } from "../useBiddingEngine";
import { SuitString } from "../controls/BridgeText";
import { ChoiceGroup } from "../controls/ChoiceGroup";
import { SheetDialog } from "../controls/SheetDialog";

type Props =
  | {
      open: boolean;
      onClose: () => void;
      /** Your card, editable. */
      system: SystemSettings;
      onChange: (system: SystemSettings) => void;
      /** Said above the choices (for example, that a game in progress keeps its card). */
      note?: ReactNode;
    }
  | {
      open: boolean;
      onClose: () => void;
      /**
       * A game's cards, read-only: one per side, with a label ("Your side", "Opponents") and whose
       * card it is (null: nobody on that side brought one, so SAYC as it comes).
       */
      cards: { label: string; system: SystemSettings; holder?: string | null }[];
    };

const SYSTEM_WORDS: Record<SystemName, string> = { SAYC: "SAYC", "21GF": "2/1" };

/** A card in a few words: "SAYC as it comes", "2/1 with changes". */
export const cardWords = (s: SystemSettings) => `${SYSTEM_WORDS[s.system]} ${isDefault(s) ? "as it comes" : "with changes"}`;

/** A new system: its own card as it comes, keeping your leads and signals (they're ours, not the system's). */
function withSystem(card: SystemSettings, system: SystemName): SystemSettings {
  const { leadFromAk, lengthLeads, attitude, count } = card;
  return { ...defaultsFor(system), leadFromAk, lengthLeads, attitude, count };
}

export function BiddingSystemDialog(props: Props) {
  const editing = "onChange" in props;
  const [shown, setShown] = useState(0);
  const shownCard = editing ? null : (props.cards[shown] ?? props.cards[0]!);
  const card = shownCard ? shownCard.system : (props as { system: SystemSettings }).system;
  const groups = [...new Set(SETTING_FIELDS.map((f) => f.group))];

  return (
    <SheetDialog
      open={props.open}
      title={editing ? "Configure bidding system" : "This game's bidding system"}
      onClose={props.onClose}
      actions={
        editing ? (
          <Button variant="outlined" disabled={isDefault(card)} onClick={() => props.onChange(defaultsFor(card.system))}>
            Back to {SYSTEM_WORDS[card.system]} as it comes
          </Button>
        ) : undefined
      }
    >
      {editing ? (
        <>
          <Typography sx={{ mb: 2 }}>
            The bots bid with EPBot, Edward Piwowar's bidding program, playing Standard American Yellow Card (SAYC), the system most club
            players learn, or 2/1 game forcing. Set the choices below the way you play them.
          </Typography>
          <Alert severity="info" sx={{ mb: 2 }}>
            {props.note ?? "Kept on this device. A game uses the card you had when you started or joined it."}
          </Alert>
        </>
      ) : (
        <>
          <Typography sx={{ mb: 1 }}>
            Each side bids by one card, fixed when the game started: the owner's on the owner's side, otherwise the first player's to
            join that side. Bots bid their person's card; bots with nobody on their side bid SAYC as it comes.
          </Typography>
          {props.cards.length > 1 && (
            <ChoiceGroup
              value={shown}
              onChange={setShown}
              choices={props.cards.map((c, i) => ({
                value: i,
                label: c.label,
                sub: c.holder ? `${c.holder}'s card` : cardWords(c.system),
              }))}
            />
          )}
          {shownCard && shownCard.holder !== undefined && (
            <Typography color="text.secondary">
              {shownCard.holder
                ? `${shownCard.label} bid${shownCard.label === "Opponents" ? "" : "s"} by ${shownCard.holder}'s card: ${cardWords(card)}.`
                : `${shownCard.label}: nobody brought a card, so SAYC as it comes.`}
            </Typography>
          )}
          <Box sx={{ mb: 2 }} />
        </>
      )}

      {groups.map((g) => (
        <Box key={g} component="section" sx={{ mb: 3 }} aria-label={g}>
          <Typography variant="h6" component="h3" sx={{ mb: 1 }}>
            {g}
          </Typography>
          <Stack spacing={2}>
            {SETTING_FIELDS.filter((f) => f.group === g).map((f) => {
              const changeable = editing;
              const id = `setting-${f.id}`;
              return (
                <Box key={f.id}>
                  <Stack direction="row" spacing={1} sx={{ alignItems: "center", flexWrap: "wrap" }}>
                    <Typography variant="subtitle1" component="p" id={id} sx={{ flex: 1 }}>
                      <SuitString text={f.label} />
                    </Typography>
                    {changeable && f.kind === "toggle" ? (
                      <Switch
                        checked={card[f.key]}
                        onChange={(e) => editing && props.onChange({ ...card, [f.key]: e.target.checked })}
                        slotProps={{ input: { "aria-labelledby": id } }}
                      />
                    ) : (
                      !(changeable && f.kind === "choice") && (
                        <Typography variant="subtitle1" component="p" sx={{ fontWeight: "fontWeightBold" }}>
                          <SuitString text={fieldValue(f, card)} />
                        </Typography>
                      )
                    )}
                  </Stack>
                  {changeable && f.kind === "choice" && (
                    <ChoiceGroup
                      space="tight"
                      value={String(card[f.key])}
                      onChange={(v) => editing && props.onChange(f.key === "system" ? withSystem(card, v as SystemName) : { ...card, [f.key]: v })}
                      choices={f.options.map((o) => ({ value: o.value, label: <SuitString text={o.label} />, ariaLabel: `${f.label}: ${o.label}` }))}
                    />
                  )}
                  {f.help(card) && (
                    <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                      <SuitString text={f.help(card)} />
                    </Typography>
                  )}
                </Box>
              );
            })}
          </Stack>
        </Box>
      ))}

      <AlsoPlayed system={card.system} />
    </SheetDialog>
  );
}

/**
 * Everything else the engine plays in this system, as it comes: not choices on this page, but worth
 * knowing (a bot partner plays them, and so do bot opponents). One per line under the page's
 * headings; tapping one shows what it means. Card-play signals are left out: our card-play bots
 * don't use EPBot's.
 */
function AlsoPlayed({ system }: { system: SystemName }) {
  const { engine, failed } = useBiddingEngine();
  const [open, setOpen] = useState<string | null>(null);
  const groups = useMemo(() => {
    let names: string[];
    try {
      names = engine?.conventions(system).filter((c) => c.on && !CHOSEN_CONVENTIONS.has(c.name) && !CARD_PLAY_CONVENTIONS.has(c.name)).map((c) => c.name) ?? [];
    } catch {
      return null;
    }
    if (!engine) return null;
    // In the order they're written up (CONVENTION_WORDS), not EPBot's.
    const rank = (n: string) => {
      const i = Object.keys(CONVENTION_WORDS).indexOf(n);
      return i < 0 ? Infinity : i;
    };
    names.sort((a, b) => rank(a) - rank(b));
    const byGroup = new Map<string, string[]>();
    for (const name of names) {
      const g = CONVENTION_WORDS[name]?.group ?? "Other";
      byGroup.set(g, [...(byGroup.get(g) ?? []), name]);
    }
    const order = ["Notrump openings", "Suit openings", "Responses", "Competition", "Slams", "Other"];
    return order.filter((g) => byGroup.has(g)).map((g) => ({ group: g, names: byGroup.get(g)! }));
  }, [engine, system]);
  return (
    <Box component="section" sx={{ mb: 3 }} aria-label="Also played">
      <Typography variant="h6" component="h3" sx={{ mb: 1 }}>
        Also played
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
        The bots also play these, in their standard form. They aren't choices here. Tap one to see what it means.
      </Typography>
      {!groups && <Typography color="text.secondary">{failed ? "The bidding bot couldn't load, so this list isn't available." : "Loading…"}</Typography>}
      {groups?.map(({ group, names }) => (
        <Box key={group} sx={{ mb: 1.5 }}>
          <Typography variant="subtitle2" component="h4" color="text.secondary">
            {group}
          </Typography>
          {names.map((name) => {
            const w = CONVENTION_WORDS[name];
            const shown = open === name;
            const id = `convention-${name.replace(/[^A-Za-z0-9]/g, "-")}`;
            return (
              <Box key={name}>
                <Button
                  fullWidth
                  onClick={() => setOpen(shown ? null : name)}
                  aria-expanded={shown}
                  aria-controls={id}
                  endIcon={shown ? <ExpandLessIcon /> : <ExpandMoreIcon />}
                  sx={{ justifyContent: "space-between", textAlign: "left", textTransform: "none", typography: "body1" }}
                >
                  {/* One span, so the button's spacing doesn't pull the suit symbols apart. */}
                  <Box component="span">
                    <SuitString text={w?.label ?? name} />
                  </Box>
                </Button>
                <Collapse in={shown} id={id}>
                  <Typography variant="body2" color="text.secondary" sx={{ px: 1, pb: 1 }}>
                    <SuitString text={w?.words ?? "No description yet."} />
                  </Typography>
                </Collapse>
              </Box>
            );
          })}
        </Box>
      ))}
    </Box>
  );
}
