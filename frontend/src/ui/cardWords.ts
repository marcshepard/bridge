// A bidding card in a few words, for the settings page's summary and wherever the card is named:
// "SAYC · Basic", "2/1 · Intermediate + 2 changes", "SAYC · Your own card".

import { closestLevel, differences } from "../core/bidding/levels";
import { type SystemName, type SystemSettings, SETTING_FIELDS, fieldValue, parseSystemSettings } from "../core/bidding/system";
import { directionOf } from "../core/types";
import { sideCardHolder } from "../session/session";
import type { EventSnapshot } from "../session/store";
import { CONVENTION_WORDS } from "./conventionWords";
import { LEVEL_WORDS } from "./controls/LevelDots";

export const SYSTEM_WORDS: Record<SystemName, string> = { SAYC: "SAYC", "21GF": "2/1" };

/** Past this many changes from every level, a card is "your own" rather than "Basic + 9 changes". */
export const OWN_CARD_CHANGES = 8;

export function cardWords(s: SystemSettings): string {
  const { level, changes } = closestLevel(s);
  if (changes.length >= OWN_CARD_CHANGES) return `${SYSTEM_WORDS[s.system]} · Your own card`;
  const extra = changes.length === 0 ? "" : ` + ${changes.length} change${changes.length === 1 ? "" : "s"}`;
  return `${SYSTEM_WORDS[s.system]} · ${LEVEL_WORDS[level]}${extra}`;
}

/**
 * The card your side bids by in the game you're in, when it isn't yours: your partner's (the owner,
 * or the first of you to join). Null in a real-cards game, before seats are set, or when it's yours.
 */
export function partnerCard(snapshot: EventSnapshot | null): { holder: string; system: SystemSettings } | null {
  if (!snapshot?.you || snapshot.mode === "cards") return null;
  const me = snapshot.players.find((p) => p.slot === snapshot.you!.slot);
  if (!me?.seat) return null;
  const holder = sideCardHolder(snapshot.players, directionOf(me.seat));
  return holder && holder.slot !== me.slot ? { holder: holder.name, system: holder.system } : null;
}

/**
 * Warnings on your card's page while you're in a game, each when it applies: your side uses someone
 * else's card, and you've changed yours since you joined (a game keeps the card it started with).
 */
export function cardNotes(snapshot: EventSnapshot | null, mine: SystemSettings): string[] {
  if (!snapshot?.you || snapshot.mode === "cards") return [];
  const me = snapshot.players.find((p) => p.slot === snapshot.you!.slot);
  if (!me) return [];
  const notes: string[] = [];
  const partner = partnerCard(snapshot);
  if (partner) notes.push(`You are using ${partner.holder}'s card for this game.`);
  const same = (a: SystemSettings, b: SystemSettings) => JSON.stringify(parseSystemSettings(a)) === JSON.stringify(parseSystemSettings(b));
  if (me.system && !same(me.system, mine)) notes.push("Card changes won't take effect until you start or join a new game.");
  return notes;
}

/**
 * How your card differs from someone else's, in their name: "you play Texas transfers, Ann
 * doesn't", "Ann plays Gerber, you don't", "Blackwood: yours Standard, Ann's Roman Key Card 1430".
 */
export function differenceWords(mine: SystemSettings, theirs: SystemSettings, name: string): string[] {
  return differences(mine, theirs).map((c) => {
    if (c.kind === "switch") {
      const label = CONVENTION_WORDS[c.id]?.label ?? c.id;
      return c.on ? `you play ${label}, ${name} doesn't` : `${name} plays ${label}, you don't`;
    }
    const f = SETTING_FIELDS.find((x) => x.key === c.key)!;
    if (f.kind === "toggle") return c.value === "true" ? `you play ${f.label}, ${name} doesn't` : `${name} plays ${f.label}, you don't`;
    return `${f.label}: yours ${fieldValue(f, mine)}, ${name}'s ${fieldValue(f, theirs)}`;
  });
}

/** A convention's name, by its id on the Bidding system page (an on/off choice or a switch). */
export function conventionLabel(id: string): string {
  return SETTING_FIELDS.find((f) => f.id === id)?.label ?? CONVENTION_WORDS[id]?.label ?? id;
}

/** The start of the notice's key, so it can be closed when the Bidding system page opens. */
export const PARTNER_CARD_NOTICE = "partner-card-";

/**
 * Told when a game starts: your side bids by your partner's card, and yours differs from it. Null
 * when your side uses your card, or the two are the same for bidding, or it's a real-cards game.
 */
export function sideCardNotice(snapshot: EventSnapshot): { holder: string; text: string } | null {
  if (!snapshot.you || snapshot.mode === "cards") return null;
  const me = snapshot.players.find((p) => p.slot === snapshot.you!.slot);
  const partner = partnerCard(snapshot);
  if (!me?.system || !partner) return null;
  const diffs = differenceWords(me.system, partner.system, partner.holder);
  if (diffs.length === 0) return null;
  // Short: the Bidding system page, a tap away, shows the card and how it differs.
  return { holder: partner.holder, text: `Your side is using ${partner.holder}'s card for this game.` };
}
