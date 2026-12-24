import { expect, test } from "@playwright/test";
import { COMMON_GAME_PAGE } from "./commonGamePage";
import { SAMPLE, newPlayer } from "./table";
import { checkScreen } from "./ux";

test("home, its dialogs and the menu", async ({ page, browser }) => {
  await page.goto("/");
  await checkScreen(page, "01-home-first-visit");
  await page.close();
  const p = await newPlayer(browser, "Ann");
  await checkScreen(p, "02-home");
  await p.getByRole("button", { name: "Ann: settings" }).click();
  await checkScreen(p, "03-menu");
  await p.getByRole("menuitem", { name: "Your games" }).click();
  await checkScreen(p, "04-your-games");
  await p.getByRole("button", { name: "Close", exact: true }).click();
  await p.getByRole("button", { name: "Help", exact: true }).click();
  await checkScreen(p, "05-help");
  // Every topic but the last (its credits name the bidding program): short paragraphs, plain words.
  const topics = p.getByRole("dialog").locator("h3 button");
  for (let i = 0; i < (await topics.count()) - 1; i++) await topics.nth(i).click();
  await checkScreen(p, "05-help-all-open", { scrolls: "every topic opened at once" });
  await p.getByRole("button", { name: "Close", exact: true }).click();
  await p.getByRole("button", { name: "Join a game" }).click();
  await checkScreen(p, "06-join");
  await p.getByRole("button", { name: "Close", exact: true }).click();
  await p.getByRole("button", { name: "Start a game" }).click();
  await checkScreen(p, "07-start");
  await p.getByRole("button", { name: "How to get a game file" }).click();
  await checkScreen(p, "08-start-file-help");
  // Never the real site from a test: a stand-in answers.
  await p.context().route("https://thecommongame.com/**", (r) => r.fulfill({ contentType: "text/html; charset=utf-8", body: COMMON_GAME_PAGE }));
  await p.getByLabel("Day of the game").fill("2026-10-16");
  const popup = p.waitForEvent("popup");
  await p.getByRole("link", { name: "Open the Oct 16 results" }).click();
  const results = await popup;
  expect(results.url()).toBe("https://thecommongame.com/Results/20261016Rank.html");
  // Save it as each kind of page this browser makes, and import it.
  await results.waitForLoadState();
  const { data } = await (await p.context().newCDPSession(results)).send("Page.captureSnapshot", { format: "mhtml" });
  const saved = { "page.mhtml": data, "page.html": await results.content() };
  await results.close();
  for (const [name, text] of Object.entries(saved)) {
    await p.locator('input[type="file"]').setInputFiles({ name, mimeType: "text/plain", buffer: Buffer.from(text) });
    await expect(p.getByText("The Common Game 10/16/26")).toBeVisible();
    await expect(p.getByText(/72 tables\/board/)).toBeVisible();
    await p.getByRole("button", { name: "Close", exact: true }).click();
    await p.getByRole("button", { name: "Start a game" }).click();
  }
  await p.locator('input[type="file"]').setInputFiles(SAMPLE);
  await expect(p.getByLabel("Start at board")).toBeVisible();
  await checkScreen(p, "09-start-loaded");
  await p.getByRole("button", { name: "Close", exact: true }).click();
  await p.getByRole("button", { name: "Practice with bots" }).click();
  await checkScreen(p, "10-how-do-you-play");
  await p.getByRole("button", { name: "Save and continue" }).click();
  await checkScreen(p, "11-practice");
  await p.getByRole("button", { name: /Change bidding system/ }).click();
  await checkScreen(p, "12-bidding-system", { scrolls: "a long list of settings" });
  await p.getByRole("tab", { name: "Add more" }).click();
  await checkScreen(p, "13-bidding-system-add", { scrolls: "a long list of settings" });
});

// The installed app (on the home screen) opens links in a browser of its own, so its steps differ.
test("getting a game file in the installed app", async ({ browser }) => {
  const p = await newPlayer(browser, "Ann");
  await p.addInitScript(() => {
    const real = window.matchMedia.bind(window);
    window.matchMedia = (q) => (q.includes("display-mode: standalone") ? ({ ...real(q), matches: true, addEventListener() {}, removeEventListener() {} } as MediaQueryList) : real(q));
  });
  await p.reload();
  await p.getByRole("button", { name: "Start a game" }).click();
  await p.getByRole("button", { name: "How to get a game file" }).click();
  await expect(p.getByText(/Come back to Bridge Replay/)).toBeVisible();
  if (/Android/.test(await p.evaluate(() => navigator.userAgent))) await expect(p.getByText("Open in Chrome")).toBeVisible();
  await checkScreen(p, "14-file-help-installed");
});
