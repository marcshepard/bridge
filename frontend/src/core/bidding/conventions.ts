// The conventions a card can switch on and off one at a time, beyond the choices on the settings
// page (SETTING_FIELDS): each is one or more of EPBot's conventions, by EPBot's own name. A card keeps
// only the ones it changes (SystemSettings.conventions), so an unchanged card sends EPBot nothing.
//
// Only conventions checked with the harness are listed (docs/BOT.md, "Measuring the bots": `npm run
// bench -- sweep`; the few too rare for its deal sets, by hand in src/epbot/engine.test.ts), so a card can't ask EPBot for something we haven't seen it bid sensibly. Every
// one is on in EPBot's SAYC and 2/1 as they come (a test checks this against EPBot). Strong jump
// shifts and ROPI aren't here: turning them off changed nothing EPBot bid or read, so they're always
// played and listed under "Also played".

export type ConventionGroup = "Notrump openings" | "Interference over our 1NT" | "Suit openings" | "Responses" | "Competition" | "Slams";

export interface ConventionSwitch {
  /** The id a card stores it by: its first EPBot name. */
  id: string;
  /** EPBot's conventions it turns on or off together. */
  names: string[];
  group: ConventionGroup;
}

const sw = (group: ConventionGroup, ...names: string[]): ConventionSwitch => ({ id: names[0]!, names, group });

export const SWITCHES: ConventionSwitch[] = [
  sw("Notrump openings", "Texas"),
  sw("Notrump openings", "SMOLEN"),
  sw("Notrump openings", "Super acceptance after NT"),
  sw("Notrump openings", "1N-2S transfer to clubs", "1N-3C transfer to diamonds"),
  sw("Notrump openings", "Minor Suit Transfers after 2NT"),
  sw("Interference over our 1NT", "Transfers if RHO bids clubs"),
  sw("Suit openings", "Namyats"),
  sw("Suit openings", "4NT opening"),
  sw("Responses", "Checkback"),
  sw("Responses", "NMF after 2NT rebid"),
  sw("Responses", "Two way game tries"),
  sw("Competition", "Support double redouble"),
  sw("Competition", "Fit showing jumps"),
  sw("Competition", "Mixed raise"),
  sw("Competition", "Jordan Truscott 2NT"),
  sw("Competition", "Support 1NT"),
  sw("Competition", "BROMAD"),
  sw("Competition", "Unusual 1NT"),
  sw("Competition", "Lebensohl after double"),
  sw("Competition", "Lebensohl after 1m"),
  sw("Slams", "Cue bid"),
  sw("Slams", "Exclusion"),
  sw("Slams", "DOPI"),
  sw("Slams", "5NT pick a slam"),
  sw("Slams", "King ask by 5NT"),
  sw("Slams", "Unusual 4NT"),
];

export const SWITCH_IDS: ReadonlySet<string> = new Set(SWITCHES.map((s) => s.id));

/** Is a switch on in a card's changes (every switch is on unless the card turns it off)? */
export const switchOn = (conventions: Readonly<Record<string, boolean>>, id: string) => conventions[id] !== false;

/**
 * A card's changes, cleaned: only known switches, only booleans, and only where they differ from
 * EPBot's default (on), so two cards that play the same store the same.
 */
export function cleanConventions(raw: unknown): Record<string, boolean> {
  const out: Record<string, boolean> = {};
  if (!raw || typeof raw !== "object") return out;
  for (const s of SWITCHES) {
    if ((raw as Record<string, unknown>)[s.id] === false) out[s.id] = false;
  }
  return out;
}

/** A card's changes as EPBot takes them: every EPBot name behind each switch. */
export function epbotConventions(conventions: Readonly<Record<string, boolean>>): Record<string, boolean> {
  const out: Record<string, boolean> = {};
  for (const s of SWITCHES) if (!switchOn(conventions, s.id)) for (const name of s.names) out[name] = false;
  return out;
}
