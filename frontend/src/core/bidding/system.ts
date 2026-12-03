// A side's bidding system (its convention card): SAYC or 2/1 game forcing as EPBot plays it, the
// choices it leaves open, and the leads and signals our card-play bots use. Each player keeps their
// own card on their device; a bot partner bids by its person's card, and bots on their own by SAYC
// as it comes (SAYC_DEFAULTS).
//
// Bidding choices map onto EPBot's conventions (epbotCard): the defaults are EPBot's own for the
// system, so an unchanged card sends no conventions at all. Conventions beyond the choices can be
// switched off one at a time (`conventions`, the switches in conventions.ts); everything else EPBot
// plays is listed on the Bidding system page as it comes (BiddingEngine.conventions). Leads and
// signals are ours. Levels (Basic, Intermediate, Advanced) are cards made from these: levels.ts.

import { cleanConventions, epbotConventions } from "./conventions";

/** SAYC, or 2/1 game forcing (EPBot's names: SAYC and 21GF). */
export type SystemName = "SAYC" | "21GF";
export type OneNtRange = "15-17" | "14-16" | "13-15" | "12-14";
export type ThreeNtOpening = "balanced" | "gambling";
/** Standard (aces only) or Roman Key Card, 0314 or 1430. */
export type BlackwoodStyle = "standard" | "rkc0314" | "rkc1430";
/** Over their 1NT: Multi-Landy (2♣ both majors, 2♦ one major), Landy (2♣ both majors), Cappelletti, or natural. */
export type DefenceToNt = "multiLandy" | "landy" | "cappelletti" | "natural";
/** From AK, lead the ace or the king. */
export type LeadFromAk = "A" | "K";
/** From a long suit with no sequence: fourth best, or third best from an even number and lowest from an odd. */
export type LengthLeads = "fourth" | "thirdFifth";
/** Standard: a high card encourages (or shows an even number); upside-down: a low card does. */
export type SignalStyle = "standard" | "upsideDown";

export interface SystemSettings {
  system: SystemName;
  oneNt: OneNtRange;
  /** Open 1NT with a five-card major when the hand is otherwise right. */
  oneNtWithFiveCardMajor: boolean;
  threeNt: ThreeNtOpening;
  /** Over our 1NT, after a double: transfers still on. */
  transfersOverDouble: boolean;
  /** Over our 1NT, after a two-level overcall: 2NT relays to 3♣ (Lebensohl). */
  lebensohl: boolean;
  weakTwos: boolean;
  jacoby2Nt: boolean;
  /** 1♥/1♠–3♣ and 3♦ as raises (Bergen). */
  bergen: boolean;
  splinters: boolean;
  invertedMinors: boolean;
  /** 2♣ by a passed hand over partner's third- or fourth-seat major: a raise (Drury). */
  drury: boolean;
  fourthSuitForcing: boolean;
  michaels: boolean;
  unusualNt: boolean;
  defenceToNt: DefenceToNt;
  blackwood: BlackwoodStyle;
  gerber: boolean;
  leadFromAk: LeadFromAk;
  lengthLeads: LengthLeads;
  attitude: SignalStyle;
  count: SignalStyle;
  /** Switches the card turns off, by id (conventions.ts); a switch not listed is on. */
  conventions: Record<string, boolean>;
}

/** EPBot's own card for each system, as it comes, with our leads and signals. */
const BASE: Omit<SystemSettings, "system"> = {
  oneNt: "15-17",
  oneNtWithFiveCardMajor: true,
  threeNt: "balanced",
  transfersOverDouble: true,
  lebensohl: true,
  weakTwos: true,
  jacoby2Nt: true,
  bergen: true,
  splinters: true,
  invertedMinors: true,
  drury: true,
  fourthSuitForcing: true,
  michaels: true,
  unusualNt: true,
  defenceToNt: "multiLandy",
  blackwood: "rkc0314",
  gerber: true,
  leadFromAk: "A",
  lengthLeads: "fourth",
  attitude: "standard",
  count: "standard",
  conventions: {},
};

export const SAYC_DEFAULTS: SystemSettings = { system: "SAYC", ...BASE };

/** 2/1 as EPBot plays it: as SAYC, but a forcing 1NT response, and reverse Bergen raises instead of Bergen. */
export const TWO_OVER_ONE_DEFAULTS: SystemSettings = { system: "21GF", ...BASE, bergen: false };

export const defaultsFor = (system: SystemName): SystemSettings => (system === "21GF" ? TWO_OVER_ONE_DEFAULTS : SAYC_DEFAULTS);

/** The card each side of the table bids by. */
export interface TableSystems {
  NS: SystemSettings;
  EW: SystemSettings;
}

// ---- EPBot's view of a card -------------------------------------------------------------------------

/** EPBot's system number: 0 is 2/1 game forcing, 1 is SAYC. */
export const EPBOT_SYSTEM: Record<SystemName, number> = { "21GF": 0, SAYC: 1 };

/** A card for EPBot: the system, and each convention it plays that its defaults don't (or the reverse). */
export interface EpbotCard {
  system: number;
  conventions: Record<string, boolean>;
}

/** The EPBot conventions each choice turns on (and the others in its group off). */
const CONVENTIONS: { [K in keyof SystemSettings]?: SystemSettings[K] extends boolean ? string[] : Record<string, string[]> } = {
  oneNt: {
    "15-17": ["1NT opening range 15-17"],
    "14-16": ["1NT opening range 14-16"],
    "13-15": ["1NT opening range 13-15"],
    "12-14": ["1NT opening range 12-14"],
  },
  oneNtWithFiveCardMajor: ["1NT opening shape 5 major"],
  threeNt: { balanced: [], gambling: ["Gambling"] },
  transfersOverDouble: ["Transfers if RHO doubles"],
  lebensohl: ["Lebensohl after 1NT"],
  weakTwos: ["Weak natural 2D", "Weak natural 2M"],
  jacoby2Nt: ["Jacoby 2NT"],
  bergen: ["Bergen"],
  splinters: ["Splinter"],
  invertedMinors: ["Inverted minors"],
  drury: ["Drury"],
  fourthSuitForcing: ["Fourth suit"],
  michaels: ["Michaels Cuebid"],
  unusualNt: ["Unusual 2NT"],
  // Natural is all three off: EPBot has no convention of that name.
  defenceToNt: { multiLandy: ["Multi-Landy"], landy: ["Landy"], cappelletti: ["Cappelletti"], natural: [] },
  // Standard Blackwood is EPBot's 0123 counting aces only (checked against EPBot, December 2026).
  blackwood: { standard: ["Blackwood 0123", "Blackwood without K and Q"], rkc0314: ["Blackwood 0314"], rkc1430: ["Blackwood 1430"] },
  gerber: ["Gerber"],
};

/** Every EPBot convention a choice on the page controls (the rest are listed as they come). */
export const CHOSEN_CONVENTIONS: ReadonlySet<string> = new Set(
  Object.values(CONVENTIONS).flatMap((c) => (Array.isArray(c) ? c : Object.values(c).flat())),
);

/** A card as EPBot takes it: only the conventions that differ from the system's defaults. */
export function epbotCard(s: SystemSettings): EpbotCard {
  const base = defaultsFor(s.system);
  const conventions: Record<string, boolean> = {};
  for (const [key, map] of Object.entries(CONVENTIONS) as [keyof SystemSettings, string[] | Record<string, string[]>][]) {
    if (s[key] === base[key]) continue;
    if (Array.isArray(map)) {
      for (const name of map) conventions[name] = s[key] as boolean;
    } else {
      // A choice: the chosen option's conventions on, every other option's off.
      for (const [option, names] of Object.entries(map)) for (const name of names) conventions[name] = option === s[key];
    }
  }
  return { system: EPBOT_SYSTEM[s.system], conventions: { ...conventions, ...epbotConventions(s.conventions) } };
}

// ---- The Bidding system page --------------------------------------------------------------------------

type BooleanKey = { [K in keyof SystemSettings]: SystemSettings[K] extends boolean ? K : never }[keyof SystemSettings];
type ChoiceKey = Exclude<keyof SystemSettings, BooleanKey>;

interface FieldBase {
  /** Stable id, for the page's controls. */
  id: string;
  group: string;
  label: string;
  /** Plain words for a learner, for the current value. */
  help: (s: SystemSettings) => string;
}

/** A yes/no choice. */
export interface ToggleField extends FieldBase {
  kind: "toggle";
  key: BooleanKey;
}

/** One of a few named options. */
export interface ChoiceField extends FieldBase {
  kind: "choice";
  key: ChoiceKey;
  options: { value: string; label: string }[];
}

export type SettingField = ToggleField | ChoiceField;

const toggle = (key: BooleanKey, group: string, label: string, help: string): ToggleField => ({ kind: "toggle", id: key, key, group, label, help: () => help });

const choice = (key: ChoiceKey, group: string, label: string, options: [string, string][], help: (s: SystemSettings) => string = () => ""): ChoiceField => ({
  kind: "choice",
  id: key,
  key,
  group,
  label,
  options: options.map(([value, label]) => ({ value, label })),
  help,
});

/** Every choice, grouped, in the order a convention card lists them. */
export const SETTING_FIELDS: SettingField[] = [
  choice("system", "System", "System", [["SAYC", "Standard American (SAYC)"], ["21GF", "2/1 game forcing"]], (s) =>
    s.system === "21GF"
      ? "As SAYC, but a new suit at the two level over partner's opening (1♠–2♣) forces to game, and 1NT over a major is forcing for one round."
      : "Standard American Yellow Card: five-card majors, a strong 1NT and a strong, artificial 2♣.",
  ),
  choice("oneNt", "Notrump openings", "1NT opening", [["15-17", "15–17 HCP"], ["14-16", "14–16 HCP"], ["13-15", "13–15 HCP"], ["12-14", "12–14 HCP"]], () =>
    "A balanced hand: no singleton, and at most one doubleton.",
  ),
  toggle("oneNtWithFiveCardMajor", "Notrump openings", "Allow opening 1NT with a 5-card major", "With a balanced hand in the 1NT range, open 1NT even with five hearts or spades."),
  choice("threeNt", "Notrump openings", "3NT opening", [["balanced", "Natural"], ["gambling", "Gambling"]], (s) =>
    s.threeNt === "gambling"
      ? "A solid seven-card or longer minor and little else. Partner passes with the other suits stopped, or bids 4♣ for opener to pass or correct to diamonds."
      : "",
  ),
  toggle("gerber", "Notrump openings", "Gerber", "4♣ over partner's 1NT or 2NT asks how many aces they hold."),
  toggle("transfersOverDouble", "Interference over our 1NT", "Transfers still on after a double", "When they double our 1NT, Stayman and transfers work as usual."),
  toggle("lebensohl", "Interference over our 1NT", "Lebensohl", "When they overcall our 1NT at the two level, 2NT asks opener to bid 3♣, so you can sign off in your suit or show more."),

  toggle("weakTwos", "Suit openings", "Weak twos", "2♦, 2♥ and 2♠ show a good six-card suit and less than an opening hand."),

  toggle("jacoby2Nt", "Responses", "Jacoby 2NT", "2NT over 1♥ or 1♠: four or more trumps and opening values, forcing to game."),
  toggle("bergen", "Responses", "Bergen raises", "Over 1♥ or 1♠: 3♣ and 3♦ are raises with four trumps (3♣ weaker, 3♦ about 10–12 points); 3 of the major is weak."),
  toggle("splinters", "Responses", "Splinters", "A double jump in a new suit shows a fit for partner's suit and a singleton or void in the suit bid."),
  toggle("invertedMinors", "Responses", "Inverted minors", "Over 1♣ or 1♦, a raise to two is strong (10+, forcing) and a raise to three is weak."),
  toggle("drury", "Responses", "Drury", "After passing, 2♣ over partner's 1♥ or 1♠ shows support and about 10–12 points, so opener can stop low with a light opening."),
  toggle("fourthSuitForcing", "Responses", "Fourth suit forcing", "When responder bids the fourth suit, it's artificial and forcing: it asks opener to describe further."),

  toggle("michaels", "Competition", "Michaels cuebid", "Bidding their suit at the two level: over a minor, both majors; over a major, the other major and a minor."),
  toggle("unusualNt", "Competition", "Unusual 2NT", "A jump to 2NT over their opening shows five-five in the two lowest unbid suits."),
  choice("defenceToNt", "Competition", "Over their 1NT", [["natural", "Natural"], ["multiLandy", "Multi-Landy"], ["landy", "Landy"], ["cappelletti", "Cappelletti"]], (s) =>
    s.defenceToNt === "multiLandy"
      ? "2♣ shows both majors; 2♦ one major; 2♥ and 2♠ hearts or spades with a minor; double for penalties."
      : s.defenceToNt === "landy"
        ? "2♣ shows both majors; other bids are natural; double for penalties."
        : s.defenceToNt === "cappelletti"
          ? "2♣ shows a one-suited hand; 2♦ both majors; 2♥ and 2♠ that major and a minor; double for penalties."
          : "Every suit bid is natural: a good suit of its own. There's no bid for two-suited hands; double for penalties.",
  ),

  choice("blackwood", "Slams", "Blackwood", [["standard", "Standard"], ["rkc1430", "Roman Key Card 1430"], ["rkc0314", "Roman Key Card 0314"]], (s) =>
    s.blackwood === "standard"
      ? "4NT asks how many aces partner holds: 5♣ none or all four, 5♦ one, 5♥ two, 5♠ three."
      : `4NT asks for key cards: the four aces and the king of trumps. 5♣ ${s.blackwood === "rkc1430" ? "1 or 4" : "0 or 3"}, 5♦ ${s.blackwood === "rkc1430" ? "0 or 3" : "1 or 4"}, 5♥ two without the trump queen, 5♠ two with it.`,
  ),

  choice("leadFromAk", "Leads and signals", "Lead from AK", [["A", "Ace"], ["K", "King"]]),
  choice("lengthLeads", "Leads and signals", "Leads from length", [["fourth", "Fourth best"], ["thirdFifth", "Third and fifth"]], (s) =>
    s.lengthLeads === "fourth"
      ? "From a suit of four or more with an honour, the fourth card from the top. From a doubleton, the top card."
      : "From a suit with an honour, the third card from the top with an even number of cards, the lowest with an odd number. From a doubleton, the top card.",
  ),
  choice("attitude", "Leads and signals", "Attitude", [["standard", "High encourages"], ["upsideDown", "Low encourages"]], () =>
    "When partner leads a suit, and for your first discard: whether you'd like the suit continued.",
  ),
  choice("count", "Leads and signals", "Count", [["standard", "High-low: even"], ["upsideDown", "Low-high: even"]], () =>
    "When declarer leads a suit: whether you hold an even or odd number of cards in it.",
  ),
];

/** A field's value in words: "Yes", "15–17 HCP". */
export function fieldValue(f: SettingField, s: SystemSettings): string {
  if (f.kind === "toggle") return s[f.key] ? "Yes" : "No";
  const v = String(s[f.key]);
  return f.options.find((o) => o.value === v)?.label ?? v;
}

/**
 * Settings from anywhere (a device's storage, a request): the system's card as it comes, plus every
 * choice that's one of its allowed values. Anything else is ignored (including settings from before
 * the bots bid with EPBot), so stored or sent settings can't ask EPBot for something it doesn't play.
 */
export function parseSystemSettings(raw: unknown): SystemSettings {
  if (!raw || typeof raw !== "object") return { ...SAYC_DEFAULTS };
  const r = raw as Record<string, unknown>;
  let s: SystemSettings = { ...defaultsFor(r.system === "21GF" ? "21GF" : "SAYC"), conventions: cleanConventions(r.conventions) };
  for (const f of SETTING_FIELDS) {
    const v = r[f.key];
    if (f.kind === "toggle" && typeof v === "boolean") s = { ...s, [f.key]: v };
    else if (f.kind === "choice" && typeof v === "string" && f.options.some((o) => o.value === v)) s = { ...s, [f.key]: v };
  }
  return s;
}

/** Is a card its system as it comes? */
export const isDefault = (s: SystemSettings) =>
  SETTING_FIELDS.every((f) => fieldValue(f, s) === fieldValue(f, defaultsFor(s.system))) && Object.keys(cleanConventions(s.conventions)).length === 0;

/** One line on the settings page (read-only views). */
export interface SettingLine {
  group: string;
  label: string;
  value: string;
  help: string;
}

/** The settings page's lines, grouped, in the order a convention card lists them. */
export function describeSettings(s: SystemSettings): SettingLine[] {
  return SETTING_FIELDS.map((f) => ({ group: f.group, label: f.label, value: fieldValue(f, s), help: f.help(s) }));
}

/** The card a seat's side bids by. */
export const systemFor = (systems: SystemSettings | TableSystems, seat: "N" | "E" | "S" | "W"): SystemSettings =>
  "NS" in systems ? systems[seat === "N" || seat === "S" ? "NS" : "EW"] : systems;
