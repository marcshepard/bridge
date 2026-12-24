import { type Page, expect, test } from "@playwright/test";
import { join, newPlayer, startGame } from "./table";
import { checkScreen } from "./ux";

/** Whoever of these can see `button`. */
async function whoCan(pages: Page[], button: RegExp): Promise<Page | null> {
  for (const p of pages) if (await p.getByRole("button", { name: button }).first().isVisible()) return p;
  return null;
}

test("an online game: bid and play a whole board, four devices", async ({ browser }) => {
  const owner = await newPlayer(browser, "Ann");
  const code = await startGame(owner, "Online");
  await checkScreen(owner, "40-lobby-online");
  const others = await Promise.all(["Bob", "Carol", "Dave"].map((n) => join(browser, code, n, true)));
  await owner.getByRole("button", { name: "Start game" }).click();
  const all = [owner, ...others];
  for (const p of all) await expect(p.getByRole("region", { name: "Bidding", exact: true })).toBeVisible();

  // The dealer opens 1NT, and everyone passes.
  for (let call = 0; call < 4; call++) {
    let bidder: Page | null = null;
    await expect.poll(async () => (bidder = await whoCan(all, /^Pass$/)) !== null).toBe(true);
    const p = bidder!;
    if (call === 0) {
      await checkScreen(all.find((x) => x !== p)!, "41-bidding-waiting");
      await p.getByRole("button", { name: "Level 1" }).click();
      await p.getByRole("button", { name: /no ?trump/i }).click();
    } else await p.getByRole("button", { name: "Pass", exact: true }).click();
    if (call === 1) await checkScreen(p, "42-bidding-my-turn");
    await p.getByRole("button", { name: /^Submit/ }).click();
    await expect(p.getByRole("button", { name: /^Submit/ })).toBeHidden();
  }

  const table = (p: Page) => p.getByRole("region", { name: "Card play" });
  for (const p of all) await expect(table(p)).toBeVisible();
  let played = 0;
  let seenMiddle = false;
  const done = () => owner.getByRole("button", { name: "Next board" }).isVisible();
  for (let i = 0; i < 400 && !(await done()); i++) {
    let moved = false;
    for (const p of all) {
      const play = p.getByRole("button", { name: /^Play( the .*)?$/ });
      if (!(await play.isVisible())) continue;
      // Never wait long for a button here: it goes when the last card plays itself.
      const ready = () => play.isEnabled({ timeout: 500 }).catch(() => false);
      if (!(await ready())) {
        const card = table(p).getByRole("button", { name: /^\S+ of (spades|hearts|diamonds|clubs)$/ });
        if (!(await card.count())) continue;
        if (played === 0) await checkScreen(p, "43-play-lead");
        if (played >= 22 && !seenMiddle) {
          seenMiddle = true;
          await checkScreen(p, "44-play-middle");
        }
        // The cards overlap: tap the edge that shows, as a player does.
        await card.first().click({ position: { x: 8, y: 14 }, timeout: 2000 }).catch(() => {});
      }
      if (await ready()) {
        await play.click({ timeout: 2000 }).then(() => { played++; moved = true; }, () => {});
      }
    }
    if (!moved) await owner.waitForTimeout(150);
  }
  await expect(owner.getByRole("button", { name: "Next board" })).toBeVisible();
  await checkScreen(owner, "45-online-result", { scrolls: "a review: the auction or play, then all four hands" });
  await owner.getByRole("tab", { name: "Play" }).click();
  await checkScreen(owner, "46-play-review", { scrolls: "a review: the auction or play, then all four hands" });
  await owner.getByRole("button", { name: "New partners" }).click();
  await checkScreen(owner, "47-new-partners");
  await owner.getByRole("button", { name: "Cancel" }).click();
  await owner.getByRole("button", { name: "Next board" }).click();
  for (const p of all) await expect(p.getByRole("button", { name: /^Board 2\b/ })).toBeVisible();
});

test("practice with bots, bidding only", async ({ browser }) => {
  const p = await newPlayer(browser, "Ann");
  await p.getByRole("button", { name: "Practice with bots" }).click();
  await p.getByRole("button", { name: "Save and continue" }).click();
  await p.getByRole("button", { name: /^Bidding only/ }).click();
  await p.getByRole("button", { name: "Start practice" }).click();
  // The bots bid on their own; pass whenever it's our turn, until the review.
  const next = p.getByRole("button", { name: "Next board" });
  let seen = false;
  for (let i = 0; i < 300 && !(await next.isVisible()); i++) {
    const pass = p.getByRole("button", { name: "Pass", exact: true });
    if (await pass.isVisible()) {
      await pass.click({ timeout: 2000 }).catch(() => {});
      if (!seen) await checkScreen(p, "50-practice-bid");
      seen = true;
      await p.getByRole("button", { name: /^Submit/ }).click({ timeout: 2000 }).catch(() => {});
    }
    await p.waitForTimeout(200);
  }
  await expect(next).toBeVisible();
  await checkScreen(p, "51-practice-review", { scrolls: "a review: the auction or play, then all four hands" });
});
