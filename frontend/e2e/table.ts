// Driving the app as its players do: by the names on its buttons.
import { type Browser, type BrowserContextOptions, type Page, expect, test } from "@playwright/test";

export const SAMPLE = "public/games/sample-synthetic-01.json";

/** A player's own device: its own storage, opened on Home with a name set. */
export async function newPlayer(browser: Browser, name: string, path = "/"): Promise<Page> {
  const page = await (await browser.newContext(test.info().project.use as BrowserContextOptions)).newPage();
  // A crash on anyone's screen fails the test, even if the game carries on.
  page.on("pageerror", (e) => expect.soft(e.message, `${name}'s screen crashed`).toBe(""));
  await page.goto(path);
  await page.getByLabel("Your name").fill(name);
  await page.getByRole("button", { name: "Continue" }).click();
  return page;
}

/** Choose Basic SAYC if asked "How do you play?" */
export async function saveCard(page: Page) {
  await page.getByRole("button", { name: "Save and continue" }).click();
}

export async function startGame(owner: Page, mode: "Real cards" | "Online"): Promise<string> {
  await owner.getByRole("button", { name: "Start a game" }).click();
  await owner.locator('input[type="file"]').setInputFiles(SAMPLE);
  await owner.getByRole("button", { name: new RegExp(`^${mode}`) }).click();
  await owner.getByRole("button", { name: "Create game" }).click();
  if (mode === "Online") await saveCard(owner);
  const code = await owner.getByText(/^[A-Z0-9]{4}-[A-Z0-9]{4}$/).textContent();
  return code!.replace("-", "");
}

export async function join(browser: Browser, code: string, name: string, online: boolean): Promise<Page> {
  const page = await newPlayer(browser, name, `/?join=${code}`);
  await page.getByRole("button", { name: "Join", exact: true }).click();
  if (online) await saveCard(page);
  await expect(page.getByText(`${name} (you)`)).toBeVisible();
  return page;
}
