// The bidding card: SAYC or 2/1 game forcing as the bidding engine (EPBot) plays them, and the
// conventions on it, each in plain words.
//
// Two ways to open it. Your own card (from the menu or the practice screen): editable, kept on this
// device for the games you start or join. A game's cards (from a bidding review): read-only, the
// card each side of that game bids by.
//
// Your own card has a read-only summary at the top ("SAYC · Basic + 2 changes": the level it's fewest
// changes from) and two views: "My card", what you play, with your changes from the level marked, and
// "Add more", what's off, the next level's conventions first, to add one at a time. A line stays in
// its view until you leave the view, so a switch doesn't jump away under your finger. Starting over
// from a level is at the bottom and says what it would change first.

import ExpandLessIcon from "@mui/icons-material/ExpandLess";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import { Alert, Box, Button, Chip, Collapse, Stack, Switch, Typography } from "@mui/material";
import { type ReactNode, useEffect, useId, useMemo, useState } from "react";
import { SWITCHES, switchOn } from "../../core/bidding/conventions";
import { type CardChange, type Level, LEVELS, changesFrom, closestLevel, levelCard, lowestLevel } from "../../core/bidding/levels";
import {
  type ChoiceField,
  type SettingField,
  type SystemName,
  type SystemSettings,
  type ToggleField,
  CHOSEN_CONVENTIONS,
  SETTING_FIELDS,
  defaultsFor,
  epbotCard,
  fieldValue,
} from "../../core/bidding/system";
import { CARD_PLAY_CONVENTIONS, CONVENTION_WORDS } from "../conventionWords";
import { useBiddingEngine } from "../useBiddingEngine";
import { SuitString } from "../controls/BridgeText";
import { ChoiceGroup } from "../controls/ChoiceGroup";
import { HelpTip } from "../controls/HelpTip";
import { LEVEL_WORDS, LevelDots, levelDotsText } from "../controls/LevelDots";
import { SheetDialog } from "../controls/SheetDialog";
import { SystemChoice } from "../controls/SystemChoice";
import { TabPanels } from "../controls/TabPanels";
import { OWN_CARD_CHANGES, cardWords } from "../cardWords";

type Props =
  | {
      open: boolean;
      onClose: () => void;
      /** Your card, editable. */
      system: SystemSettings;
      onChange: (system: SystemSettings) => void;
      /** Warnings above the card, while the game you're in doesn't bid by it. */
      notes?: ReactNode[];
      /**
       * The card your side bids by in the game you're in, when it's your partner's: shown first, in
       * a tab of its own, read-only, so you can see what you're playing.
       */
      partner?: { holder: string; system: SystemSettings } | null;
      /** A convention to go to when the page opens, its switch focused (from the bidding review). */
      focus?: string | null;
    }
  | {
      open: boolean;
      onClose: () => void;
      /**
       * A game's cards, read-only: one per side, with a label ("Your side", "Opponents") and whose
       * card it is (null: nobody brought one, so SAYC as it comes).
       */
      cards: { label: string; system: SystemSettings; holder?: string | null }[];
    };


/**
 * A new system, keeping everything you've set: only what the systems play differently (Bergen
 * raises in SAYC, not in 2/1) follows the system, unless you'd changed it.
 */
function withSystem(card: SystemSettings, system: SystemName): SystemSettings {
  const before = defaultsFor(card.system);
  return { ...card, system, bergen: card.bergen === before.bergen ? defaultsFor(system).bergen : card.bergen };
}

// ---- The conventions on the page ---------------------------------------------------------------

/** The page's groups, in the order a convention card lists them. */
const GROUPS = ["Notrump openings", "Interference over our 1NT", "Suit openings", "Responses", "Competition", "Slams"] as const;

/** A line on the page: one of the page's choices, or a switch. */
interface Item {
  id: string;
  group: string;
  label: string;
  /** What it means, for the card it's on. */
  words: (card: SystemSettings) => string;
  /** A choice with several options (Blackwood), or something on or off. */
  choice?: ChoiceField;
  on: (card: SystemSettings) => boolean;
  set: (card: SystemSettings, on: boolean) => SystemSettings;
  /** The lowest level that plays it (null: none does). */
  level: (system: SystemName) => Level | null;
}

const switchWords = (id: string) => CONVENTION_WORDS[id];

const ITEMS: Item[] = [
  ...SETTING_FIELDS.filter((f) => f.group !== "System" && f.group !== "Leads and signals").map((f): Item => {
    if (f.kind === "choice") {
      return { id: f.id, group: f.group, label: f.label, words: f.help, choice: f, on: () => true, set: (c) => c, level: () => null };
    }
    const t = f as ToggleField;
    return {
      id: t.id,
      group: t.group,
      label: t.label,
      words: t.help,
      on: (c) => c[t.key],
      set: (c, on) => ({ ...c, [t.key]: on }),
      level: (system) => lowestLevel(system, (c) => c[t.key]),
    };
  }),
  ...SWITCHES.map((s): Item => ({
    id: s.id,
    group: s.group,
    label: switchWords(s.id)?.label ?? s.id,
    words: () => switchWords(s.id)?.words ?? "",
    on: (c) => switchOn(c.conventions, s.id),
    set: (c, on) => {
      const conventions = { ...c.conventions };
      if (on) delete conventions[s.id];
      else conventions[s.id] = false;
      return { ...c, conventions };
    },
    level: (system) => lowestLevel(system, (c) => switchOn(c.conventions, s.id)),
  })),
];

/** A line's element id, for its switch's label and for going to it. */
const itemDomId = (id: string) => `item-${id.replace(/[^A-Za-z0-9]/g, "-")}`;

/** Long enough for the dialog to have opened and laid out its lines. */
const FOCUS_DELAY_MS = 300;

const LEVEL_RANK = (l: Level | null) => (l ? LEVELS.indexOf(l) : LEVELS.length);

/** The ids a change is about, so the page can mark the line. */
const changeId = (c: CardChange) => (c.kind === "switch" ? c.id : (SETTING_FIELDS.find((f) => f.key === c.key)?.id ?? String(c.key)));

/** A change in words: "Texas transfers", "Blackwood: Roman Key Card 1430". */
function changeWords(c: CardChange, card: SystemSettings): string {
  if (c.kind === "switch") return switchWords(c.id)?.label ?? c.id;
  const f = SETTING_FIELDS.find((x) => x.key === c.key) as SettingField;
  return f.kind === "choice" ? `${f.label}: ${fieldValue(f, card)}` : f.label;
}

/** What each view lists: My card (what you play, and what you've turned off from your level), Add more (the rest). */
function sortItems(card: SystemSettings): { mine: Set<string>; more: Set<string> } {
  const changed = new Set(closestLevel(card).changes.map(changeId));
  const mine = new Set<string>();
  const more = new Set<string>();
  for (const it of ITEMS) (it.choice || it.on(card) || changed.has(it.id) ? mine : more).add(it.id);
  return { mine, more };
}

export function BiddingSystemDialog(props: Props) {
  const editing = "onChange" in props;
  const [shown, setShown] = useState(0);
  const shownCard = editing ? null : (props.cards[shown] ?? props.cards[0]!);
  const card = shownCard ? shownCard.system : (props as { system: SystemSettings }).system;
  // Which lines each view lists, fixed while you're in it (see the top of the file).
  const [lists, setLists] = useState(() => sortItems(card));
  const resort = (c: SystemSettings) => setLists(sortItems(c));
  useEffect(() => {
    if (props.open) resort(card);
    // Sorted again when it opens, or when the card shown is another side's; not on every change.
  }, [props.open, shown]); // eslint-disable-line react-hooks/exhaustive-deps

  const change = (c: SystemSettings) => editing && props.onChange(c);
  const partner = editing ? (props.partner ?? null) : null;
  const partnerIds = useMemo(() => (partner ? sortItems(partner.system).mine : new Set<string>()), [partner]);

  // Your system and the summary of your card; and starting over, at the bottom of your card.
  const top = (
    <>
      <SystemChoice value={card.system} onChange={editing ? (v) => change(withSystem(card, v)) : undefined} />
      <Summary card={card} />
    </>
  );
  const startOver = editing && (
    <StartOver
      card={card}
      onStart={(c) => {
        change(c);
        resort(c);
      }}
    />
  );

  // Opened at a convention (the bidding review's "Turn it off"): bring its line into view and put
  // the focus on its switch. It's on your card, so it's in My card, the view the page opens on.
  const focus = editing ? props.focus : null;
  useEffect(() => {
    if (!props.open || !focus) return;
    const timer = setTimeout(() => {
      const id = itemDomId(focus);
      document.getElementById(id)?.scrollIntoView({ block: "center" });
      document.querySelector<HTMLInputElement>(`input[aria-labelledby="${id}"]`)?.focus();
    }, FOCUS_DELAY_MS);
    return () => clearTimeout(timer);
  }, [props.open, focus]);

  return (
    <SheetDialog open={props.open} title={editing ? "Bidding system" : "This game's bidding system"} onClose={props.onClose}>
      {editing ? (
        <>
          <Typography sx={{ mb: 2 }}>
            Set the card the way you play: the bidding review, hints, and bot partners all use your card. The bidding engine uses
            Edward Piwowar's EPBot. The dots beside each convention show its level: ● Basic, ●● Intermediate, ●●●
            Advanced.
          </Typography>
          {props.notes?.map((note, i) => (
            <Alert key={i} severity="warning" sx={{ mb: 2 }}>
              {note}
            </Alert>
          ))}
        </>
      ) : (
        <>
          <Typography sx={{ mb: 1 }}>
            Each side bids by one card, fixed when the game started: the owner's on the owner's side, otherwise the first player's to
            join that side. Bots bid their person's card; bots with nobody on their side bid by the owner's.
          </Typography>
          {props.cards.length > 1 && (
            <ChoiceGroup
              value={shown}
              onChange={setShown}
              choices={props.cards.map((c, i) => ({ value: i, label: c.label, sub: c.holder ? `${c.holder}'s card` : cardWords(c.system) }))}
            />
          )}
          {shownCard && shownCard.holder !== undefined && (
            <Typography color="text.secondary" sx={{ mt: 1 }}>
              {shownCard.holder
                ? `${shownCard.label} bid${shownCard.label === "Opponents" ? "" : "s"} by ${shownCard.holder}'s card.`
                : `${shownCard.label}: nobody brought a card, so SAYC as it comes.`}
            </Typography>
          )}
        </>
      )}

      {/* With your partner's card in a tab of its own, your system and summary go in My card. */}
      {!partner && top}

      {editing ? (
        <TabPanels
          label="Your card's conventions"
          // Opened at one of your conventions (from the bidding review): your card, not your partner's.
          initial={focus ? "mine" : undefined}
          onChange={() => resort(card)}
          tabs={[
            ...(partner
              ? [
                  {
                    id: "partner",
                    label: `${partner.holder}'s card`,
                    content: (
                      <>
                        <Typography color="text.secondary" sx={{ mb: 1.5 }}>
                          Your side bids by {partner.holder}'s card in this game, so this is what you're playing. It can't be changed here.
                        </Typography>
                        <SystemChoice value={partner.system.system} />
                        <Summary card={partner.system} who={partner.holder} />
                        <ItemList card={partner.system} ids={partnerIds} empty="" idPrefix="partner-" />
                        <LeadsAndSignals card={partner.system} />
                        <AlsoPlayed card={partner.system} />
                      </>
                    ),
                  },
                ]
              : []),
            {
              id: "mine",
              label: "My card",
              content: (
                <>
                  {partner && top}
                  <ItemList card={card} ids={lists.mine} onChange={change} empty="" />
                  <LeadsAndSignals card={card} onChange={change} />
                  <AlsoPlayed card={card} />
                  {partner && startOver}
                </>
              ),
            },
            {
              id: "more",
              label: `Add more (${lists.more.size})`,
              content: (
                <>
                  <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                    Conventions your card doesn't play, the next level's first. Turn one on when you've learned it.
                  </Typography>
                  <ItemList card={card} ids={lists.more} onChange={change} empty="Your card plays every convention there is to add." />
                </>
              ),
            },
          ]}
        />
      ) : (
        <>
          <ItemList card={card} ids={lists.mine} empty="" />
          <LeadsAndSignals card={card} />
          <AlsoPlayed card={card} />
        </>
      )}

      {!partner && startOver}
    </SheetDialog>
  );
}

/** The card in a line, tappable for what it means: the level, and the changes from it (yours, or `who`'s). */
function Summary({ card, who }: { card: SystemSettings; who?: string }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const { level, changes } = closestLevel(card);
  const own = changes.length >= OWN_CARD_CHANGES;
  const on = changes.filter((c) => c.kind === "field" ? SETTING_FIELDS.find((f) => f.key === c.key)?.kind === "toggle" && c.value === "true" : c.on);
  const off = changes.filter((c) => c.kind === "field" ? SETTING_FIELDS.find((f) => f.key === c.key)?.kind === "toggle" && c.value === "false" : !c.on);
  const other = changes.filter((c) => c.kind === "field" && SETTING_FIELDS.find((f) => f.key === c.key)?.kind === "choice");
  const list = (cs: CardChange[]) => cs.map((c) => changeWords(c, card)).join(", ");
  const levelMeans =
    level === "advanced" ? "everything EPBot plays in this system" : level === "intermediate" ? `every ${levelDotsText("basic")} and ${levelDotsText("intermediate")} convention` : `every ${levelDotsText("basic")} convention`;
  return (
    <Box sx={{ mt: 2, mb: 1 }}>
      <Button
        fullWidth
        variant="outlined"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-controls={id}
        endIcon={open ? <ExpandLessIcon /> : <ExpandMoreIcon />}
        sx={{ justifyContent: "space-between", textAlign: "left", textTransform: "none", typography: "subtitle1" }}
      >
        <Box component="span">{cardWords(card)}</Box>
      </Button>
      <Collapse in={open} id={id}>
        <Typography variant="body2" color="text.secondary" sx={{ px: 1, pt: 1 }}>
          <SuitString
            text={
              (own ? `${who ? `${who}'s` : "Your"} own card. The nearest level is ${LEVEL_WORDS[level]}: ${levelMeans}. ` : `${LEVEL_WORDS[level]}: ${levelMeans}. `) +
              (on.length ? `${who ? `${who} also plays` : "You also play"} ${list(on)}. ` : "") +
              (off.length ? `${who ? `${who} doesn't play` : "You don't play"} ${list(off)}. ` : "") +
              (other.length ? `${list(other)}. ` : "") +
              (changes.length === 0 ? "No changes." : "")
            }
          />
        </Typography>
      </Collapse>
    </Box>
  );
}

/** The lines a view lists, under the page's headings; editable when there's `onChange`. */
function ItemList({
  card,
  ids,
  onChange,
  empty,
  idPrefix = "",
}: {
  card: SystemSettings;
  ids: Set<string>;
  onChange?: (c: SystemSettings) => void;
  empty: string;
  /** Keeps the lines' element ids apart when two cards are on the page (your partner's and yours). */
  idPrefix?: string;
}) {
  const changed = useMemo(() => new Set(closestLevel(card).changes.map(changeId)), [card]);
  const groups = GROUPS.map((g) => {
    // Choices first, then by level, Basic's first (a stable sort keeps the card's order within a level).
    const rank = (it: Item) => (it.choice ? -1 : LEVEL_RANK(it.level(card.system)));
    const items = ITEMS.filter((it) => it.group === g && ids.has(it.id)).sort((a, b) => rank(a) - rank(b));
    return { group: g, items };
  }).filter((g) => g.items.length > 0);
  if (groups.length === 0) return empty ? <Typography color="text.secondary">{empty}</Typography> : null;
  return (
    <>
      {groups.map(({ group, items }) => (
        <Box key={group} component="section" sx={{ mb: 3 }} aria-label={group}>
          <Typography variant="h6" component="h3" sx={{ mb: 1 }}>
            {group}
          </Typography>
          <Stack spacing={1}>
            {items.map((it) => (
              <ItemLine key={it.id} item={it} card={card} changed={changed.has(it.id)} onChange={onChange} idPrefix={idPrefix} />
            ))}
          </Stack>
        </Box>
      ))}
    </>
  );
}

/**
 * One line: the name (tap it for a pop-up saying what it means), what you've changed, its level as
 * dots, and its switch or choice. The dots sit in a column on the right, beside the switch: they're
 * secondary, and the names stay lined up at the left.
 */
function ItemLine({
  item,
  card,
  changed,
  onChange,
  idPrefix,
}: {
  item: Item;
  card: SystemSettings;
  changed: boolean;
  onChange?: (c: SystemSettings) => void;
  idPrefix: string;
}) {
  const id = idPrefix + itemDomId(item.id);
  const on = item.on(card);
  const words = item.words(card);
  const level = item.level(card.system);
  const mark = !changed ? null : item.choice ? "Changed" : on ? "Added" : "Off";
  const f = item.choice;
  const name = (
    <Box component="span" id={id}>
      <SuitString text={item.label} />
    </Box>
  );
  return (
    <Box>
      <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
        <Box sx={{ flex: 1 }}>
          {words ? (
            <ConventionTip name={item.label} level={level} words={words} text={name} />
          ) : (
            // Nothing more to say (a natural 3NT opening): plain words, not a button that does nothing.
            <Typography sx={{ px: 1 }}>{name}</Typography>
          )}
        </Box>
        {mark && <Chip size="small" label={mark} color={mark === "Off" ? "default" : "primary"} variant="outlined" />}
        <LevelDots level={level} />
        {!f &&
          (onChange ? (
            <Switch checked={on} onChange={(e) => onChange(item.set(card, e.target.checked))} slotProps={{ input: { "aria-labelledby": id } }} />
          ) : (
            <Typography variant="subtitle1" component="p" sx={{ fontWeight: "fontWeightBold" }}>
              {on ? "Yes" : "No"}
            </Typography>
          ))}
        {f && !onChange && (
          <Typography variant="subtitle1" component="p" sx={{ fontWeight: "fontWeightBold" }}>
            <SuitString text={fieldValue(f, card)} />
          </Typography>
        )}
      </Stack>
      {f && onChange && (
        <ChoiceGroup
          space="tight"
          value={String(card[f.key])}
          onChange={(v) => onChange({ ...card, [f.key]: v })}
          choices={f.options.map((o, _, all) => {
            // Dots only where the levels differ (Blackwood, the defence to their 1NT), not on the 1NT range.
            // An option no level plays (Landy, Cappelletti) is something to add beyond them: Advanced.
            const levelOf = (v: string) => lowestLevel(card.system, (c) => String(c[f.key]) === v);
            const optionLevel = all.filter((x) => levelOf(x.value)).length > 1 ? (levelOf(o.value) ?? "advanced") : null;
            return { value: o.value, label: <SuitString text={o.label} />, sub: optionLevel ? <LevelDots level={optionLevel} /> : undefined, ariaLabel: `${f.label}: ${o.label}` };
          })}
        />
      )}
    </Box>
  );
}

/** A convention's name as a button that pops up what it means: the name, its level, and the words. */
function ConventionTip({ name, level, words, text }: { name: string; level: Level | null; words: string; text: ReactNode }) {
  return (
    <HelpTip label={`About ${name}`} text={text}>
      <Typography variant="subtitle1" component="p" sx={{ fontWeight: "fontWeightBold" }}>
        <SuitString text={name} />
      </Typography>
      {level && (
        <Typography variant="body2" color="text.secondary">
          {levelDotsText(level)} {LEVEL_WORDS[level]}
        </Typography>
      )}
      <Typography variant="body2">
        <SuitString text={words} />
      </Typography>
    </HelpTip>
  );
}

/** Leads and signals: our card-play bots' carding, not part of a level. */
function LeadsAndSignals({ card, onChange }: { card: SystemSettings; onChange?: (c: SystemSettings) => void }) {
  const fields = SETTING_FIELDS.filter((f): f is ChoiceField => f.group === "Leads and signals" && f.kind === "choice");
  return (
    <Box component="section" sx={{ mb: 3 }} aria-label="Leads and signals">
      <Typography variant="h6" component="h3" sx={{ mb: 1 }}>
        Leads and signals
      </Typography>
      <Stack spacing={2}>
        {fields.map((f) => (
          <Box key={f.id}>
            <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
              <Typography variant="subtitle1" component="p" sx={{ flex: 1 }}>
                <SuitString text={f.label} />
              </Typography>
              {!onChange && (
                <Typography variant="subtitle1" component="p" sx={{ fontWeight: "fontWeightBold" }}>
                  <SuitString text={fieldValue(f, card)} />
                </Typography>
              )}
            </Stack>
            {onChange && (
              <ChoiceGroup
                space="tight"
                value={String(card[f.key])}
                onChange={(v) => onChange({ ...card, [f.key]: v })}
                choices={f.options.map((o) => ({ value: o.value, label: <SuitString text={o.label} />, ariaLabel: `${f.label}: ${o.label}` }))}
              />
            )}
            {f.help(card) && (
              <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                <SuitString text={f.help(card)} />
              </Typography>
            )}
          </Box>
        ))}
      </Stack>
    </Box>
  );
}

/** Start over from a level: at the bottom, and it says what it would change before doing it. */
function StartOver({ card, onStart }: { card: SystemSettings; onStart: (c: SystemSettings) => void }) {
  const [asking, setAsking] = useState(false);
  const [level, setLevel] = useState<Level>(() => closestLevel(card).level);
  const changes = changesFrom(card, level);
  const fresh: SystemSettings = { ...levelCard(level, card.system), leadFromAk: card.leadFromAk, lengthLeads: card.lengthLeads, attitude: card.attitude, count: card.count };
  const words = changes.map((c) => changeWords(c, card));
  return (
    <Box component="section" aria-label="Start over" sx={{ mt: 2, pt: 2, borderTop: 1, borderColor: "divider" }}>
      {!asking ? (
        <Button variant="outlined" onClick={() => setAsking(true)}>
          Start over from a level…
        </Button>
      ) : (
        <>
          <ChoiceGroup
            label="Start over from"
            value={level}
            onChange={setLevel}
            choices={LEVELS.map((l) => ({ value: l, label: LEVEL_WORDS[l], sub: <LevelDots level={l} /> }))}
          />
          <Typography sx={{ mt: 1 }}>
            <SuitString
              text={
                changes.length === 0
                  ? `Your card is ${LEVEL_WORDS[level]} already.`
                  : `This changes ${changes.length} thing${changes.length === 1 ? "" : "s"} on your card${changes.length <= 6 ? `: ${words.join(", ")}` : ""}. Your leads and signals stay as they are.`
              }
            />
          </Typography>
          <Stack direction="row" spacing={1} sx={{ mt: 1.5 }}>
            <Button
              variant="contained"
              disabled={changes.length === 0}
              onClick={() => {
                onStart(fresh);
                setAsking(false);
              }}
            >
              Start over from {LEVEL_WORDS[level]}
            </Button>
            <Button onClick={() => setAsking(false)}>Cancel</Button>
          </Stack>
        </>
      )}
    </Box>
  );
}

/**
 * The rest of what the engine plays by this card: not changeable here, but worth knowing (a bot
 * partner plays them, and so do bot opponents). Tapping one shows what it means. Card-play signals
 * are left out: our card-play bots don't use EPBot's.
 */
function AlsoPlayed({ card }: { card: SystemSettings }) {
  const system = card.system;
  const { engine, failed } = useBiddingEngine();
  const groups = useMemo(() => {
    const switchNames = new Set(SWITCHES.flatMap((s) => s.names));
    const off = new Set(Object.entries(epbotCard(card).conventions).filter(([, on]) => !on).map(([n]) => n));
    let names: string[];
    try {
      names =
        engine
          ?.conventions(system)
          .filter((c) => c.on && !off.has(c.name) && !switchNames.has(c.name) && !CHOSEN_CONVENTIONS.has(c.name) && !CARD_PLAY_CONVENTIONS.has(c.name))
          .map((c) => c.name) ?? [];
    } catch {
      return null;
    }
    if (!engine) return null;
    // In the order they're written up (CONVENTION_WORDS), not EPBot's.
    const rank = (n: string) => {
      const i = Object.keys(CONVENTION_WORDS).indexOf(n);
      return i < 0 ? Infinity : i;
    };
    return names.sort((a, b) => rank(a) - rank(b));
  }, [engine, system, card]);
  return (
    <Box component="section" sx={{ mb: 3 }} aria-label="Also played">
      <Typography variant="h6" component="h3" sx={{ mb: 1 }}>
        Also played
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
        The bots also play these, in their standard form, whatever the card. Tap one to see what it means.
      </Typography>
      {!groups && <Typography color="text.secondary">{failed ? "The bidding bot couldn't load, so this list isn't available." : "Loading…"}</Typography>}
      {groups?.map((name) => {
        const w = CONVENTION_WORDS[name];
        const label = w?.label ?? name;
        return (
          <Box key={name}>
            <ConventionTip name={label} level={null} words={w?.words ?? "No description yet."} text={<SuitString text={label} />} />
          </Box>
        );
      })}
    </Box>
  );
}
