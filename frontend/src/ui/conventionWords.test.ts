import { describe, expect, it } from "vitest";
import { CHOSEN_CONVENTIONS } from "../core/bidding/system";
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
