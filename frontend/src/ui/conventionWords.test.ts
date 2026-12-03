import { describe, expect, it } from "vitest";
import { CHOSEN_CONVENTIONS } from "../core/bidding/system";
import { SWITCHES } from "../core/bidding/conventions";
import { levelCard } from "../core/bidding/levels";
import type { EventSnapshot } from "../session/store";
import { cardNotes, cardWords, conventionLabel, differenceWords, partnerCard, sideCardNotice } from "./cardWords";
import { epbotFromDisk } from "../epbot/node";
import { CARD_PLAY_CONVENTIONS, CONVENTION_WORDS } from "./conventionWords";

describe("the Also played list", () => {
  it.each(["SAYC", "21GF"] as const)("describes everything else EPBot plays in %s", async (system) => {
    const epbot = await epbotFromDisk();
    const listed = epbot.conventions(system).filter((c) => c.on && !CHOSEN_CONVENTIONS.has(c.name) && !CARD_PLAY_CONVENTIONS.has(c.name));
    expect(listed.length).toBeGreaterThan(30);
    for (const { name } of listed) expect(CONVENTION_WORDS[name], name).toBeDefined();
  });

  it("describes only names EPBot knows", async () => {
    const known = new Set((await epbotFromDisk()).conventions("SAYC").map((c) => c.name));
    for (const name of Object.keys(CONVENTION_WORDS)) expect(known, name).toContain(name);
  });
});

describe("the card's switches", () => {
  it("has a name and words for every switch", () => {
    for (const s of SWITCHES) {
      expect(CONVENTION_WORDS[s.id]?.label, s.id).toBeTruthy();
      expect(CONVENTION_WORDS[s.id]?.words, s.id).toBeTruthy();
    }
  });
});

describe("a card in a few words", () => {
  it("names the level it's fewest changes from, and how many changes", () => {
    const basic = levelCard("basic", "SAYC");
    expect(cardWords(basic)).toBe("SAYC · Basic");
    expect(cardWords({ ...levelCard("intermediate", "21GF"), splinters: true })).toBe("2/1 · Intermediate + 1 change");
    expect(cardWords({ ...basic, conventions: {} })).toBe("SAYC · Your own card");
  });
});

describe("the warning on your card's page in a game", () => {
  const basic = levelCard("basic", "SAYC");
  const advanced = levelCard("advanced", "SAYC");
  const person = (slot: number, name: string, seat: "N" | "E" | "S" | "W", o: { isCreator?: boolean; system?: typeof basic | null } = {}) => ({
    slot, name, seat, isBot: false, isCreator: o.isCreator ?? false, noApp: false, connected: true, system: o.system ?? null,
  });
  const snap = (youSlot: number, players: ReturnType<typeof person>[]) =>
    ({ mode: "devices", you: { slot: youSlot, isCreator: false, seat: null }, players }) as unknown as EventSnapshot;

  it("says whose card your side uses when it isn't yours", () => {
    const s = snap(2, [person(1, "Ann", "N", { isCreator: true, system: advanced }), person(2, "Bob", "S", { system: basic })]);
    expect(cardNotes(s, basic)).toEqual(["You are using Ann's card for this game."]);
  });

  it("says a change waits for the next game, only when you've changed your card since joining", () => {
    const s = snap(1, [person(1, "Ann", "N", { isCreator: true, system: basic })]);
    expect(cardNotes(s, basic)).toEqual([]);
    expect(cardNotes(s, advanced)).toEqual(["Card changes won't take effect until you start or join a new game."]);
    expect(cardNotes(null, advanced)).toEqual([]);
  });

  it("gives both warnings when you use your partner's card and have changed yours since joining", () => {
    const s = snap(2, [person(1, "Ann", "N", { isCreator: true, system: advanced }), person(2, "Bob", "S", { system: basic })]);
    expect(cardNotes(s, advanced)).toEqual(["You are using Ann's card for this game.", "Card changes won't take effect until you start or join a new game."]);
    expect(partnerCard(s)).toEqual({ holder: "Ann", system: advanced });
  });

  it("tells you at the start when your side bids by your partner's card and yours differs", () => {
    const texasOff = { ...basic, conventions: { ...basic.conventions, Texas: false } };
    const texasOn = { ...basic, conventions: { ...basic.conventions, Texas: true } };
    const s = snap(2, [person(1, "Ann", "N", { isCreator: true, system: texasOff }), person(2, "Bob", "S", { system: texasOn })]);
    expect(sideCardNotice(s)).toEqual({ holder: "Ann", text: "Your side is using Ann's card for this game." });
    // The same card, your own side's card, or a real-cards game: nothing to say.
    expect(sideCardNotice(snap(2, [person(1, "Ann", "N", { isCreator: true, system: basic }), person(2, "Bob", "S", { system: basic })]))).toBeNull();
    expect(sideCardNotice(snap(1, [person(1, "Ann", "N", { isCreator: true, system: basic }), person(2, "Bob", "S", { system: advanced })]))).toBeNull();
    expect(sideCardNotice({ ...s, mode: "cards" })).toBeNull();
  });
});

describe("how two cards differ", () => {
  it("says each difference from your side, and counts a choice once", () => {
    const basic = levelCard("basic", "SAYC");
    const words = differenceWords({ ...basic, gerber: false, blackwood: "rkc1430" }, basic, "Ann");
    expect(words).toEqual(["Ann plays Gerber, you don't", "Blackwood: yours Roman Key Card 1430, Ann's Standard"]);
    expect(differenceWords(basic, basic, "Ann")).toEqual([]);
  });

  it("names a convention by its id on the page", () => {
    expect(conventionLabel("jacoby2Nt")).toBe("Jacoby 2NT");
    expect(conventionLabel("Texas")).toBe(CONVENTION_WORDS.Texas!.label);
  });
});
