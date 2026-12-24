// What every screen is held to, whichever play-through reaches it. These are the parts of
// docs/UX.md a computer can judge; the rest is judged from the screenshots this saves.
import { mkdirSync } from "node:fs";
import { type Page, expect, test } from "@playwright/test";

const SHOTS = process.env.SHOTS ?? "test-results/screens";
/** The longest paragraph on a screen, in words. Longer explanations go behind a "?". */
const LONGEST = 40;
/** Words about how the app is built, never something a player needs. */
const INSIDES = /\b(EPBot|WebAssembly|wasm|API|backend|frontend|server|database|WebSocket|JSON|undefined|NaN|null)\b/;

interface Allowed {
  /** Why this screen may scroll on a phone: it's a list or reference by nature. */
  scrolls?: string;
  /** Why this screen may have long paragraphs: it is the help. */
  wordy?: string;
}

export async function checkScreen(page: Page, name: string, allowed: Allowed = {}) {
  // Let slides and fades finish, so sizes are the final ones.
  await page.waitForTimeout(400);
  const project = test.info().project.name;
  mkdirSync(`${SHOTS}/${project}`, { recursive: true });
  await page.screenshot({ path: `${SHOTS}/${project}/${name}.png` });

  const found = await page.evaluate(() => {
    const shown = (e: Element) => {
      const r = e.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== "hidden";
    };
    // The top layer: an open menu or pop-up, else the last dialog opened, else the page.
    const top = [...document.querySelectorAll('.MuiPopover-paper, [role="dialog"]')].filter(shown).at(-1) ?? document.querySelector("#root")!;
    const pane = top.querySelector(".MuiDialogContent-root") ?? top.querySelector("main") ?? top;
    const nameOf = (e: Element) => (e.getAttribute("aria-label") ?? (e as HTMLElement).innerText ?? "").trim();
    // A tap area can reach past what's drawn, with a ::before (the chips, the trick pile).
    const tapHeight = (e: Element) => {
      const before = getComputedStyle(e, "::before");
      const extra = before.position === "absolute" ? -(parseFloat(before.top) || 0) - (parseFloat(before.bottom) || 0) : 0;
      return e.getBoundingClientRect().height + Math.max(0, extra);
    };
    const taps = [...top.querySelectorAll('button, [role="button"], [role^="menuitem"], [role="tab"]')].filter(shown);
    const paragraphs = [...pane.querySelectorAll("p, li, span, .MuiAlert-message")].filter((e) => shown(e) && !e.querySelector("p, li, .MuiAlert-message"));
    return {
      sideways: Math.max(document.documentElement.scrollWidth - innerWidth, pane.scrollWidth - pane.clientWidth),
      over: pane.scrollHeight - pane.clientHeight,
      small: taps.filter((b) => tapHeight(b) < 43.5).map((b) => `${nameOf(b)} (${Math.round(tapHeight(b))}px)`),
      unnamed: taps.filter((b) => !nameOf(b)).map((b) => b.outerHTML.slice(0, 160)),
      // A filled button that shows which one is picked (the play review's tricks) isn't an action.
      main: taps.filter((b) => b.classList.contains("MuiButton-contained") && !b.hasAttribute("aria-pressed")).map(nameOf),
      long: paragraphs.map((e) => (e as HTMLElement).innerText.trim().replace(/\s+/g, " ")),
      text: (top as HTMLElement).innerText,
    };
  });

  const at = `${name} (${project})`;
  expect.soft(found.sideways, `${at}: scrolls sideways`).toBeLessThanOrEqual(0);
  expect.soft(found.small, `${at}: too small to tap (44px)`).toEqual([]);
  expect.soft(found.unnamed, `${at}: buttons with no name`).toEqual([]);
  expect.soft(found.main.length, `${at}: more than one main button: ${found.main.join(", ")}`).toBeLessThanOrEqual(1);
  expect.soft(found.text.match(INSIDES)?.[0], `${at}: says how the app is built`).toBeUndefined();
  if (!allowed.wordy) expect.soft(found.long.filter((t) => t.split(" ").length > LONGEST), `${at}: long paragraphs`).toEqual([]);
  // Judged on an ordinary phone; the small one only has to work.
  if (project === "phone" && !allowed.scrolls) expect.soft(found.over, `${at}: scrolls on a phone, by this many pixels`).toBeLessThanOrEqual(1);
}
