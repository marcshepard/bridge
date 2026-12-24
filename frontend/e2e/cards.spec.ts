import { expect, test } from "@playwright/test";
import { join, newPlayer, startGame } from "./table";
import { checkScreen } from "./ux";

test("a real-cards game: lobby, contract, result, next board", async ({ browser }) => {
  const owner = await newPlayer(browser, "Ann");
  const code = await startGame(owner, "Real cards");
  await checkScreen(owner, "20-lobby-waiting");
  const others = await Promise.all(["Bob", "Carol", "Dave"].map((n) => join(browser, code, n, false)));
  await expect(owner.getByRole("button", { name: "Start game" })).toBeVisible();
  await checkScreen(owner, "21-lobby-full");
  await checkScreen(others[0]!, "22-lobby-guest");
  await owner.getByRole("button", { name: "Start game" }).click();
  await expect(owner.getByRole("button", { name: "Enter the contract" })).toBeVisible();
  await checkScreen(owner, "23-board-owner");
  await expect(others[0]!.getByText(/Ann will enter the contract/)).toBeVisible();
  await checkScreen(others[0]!, "24-board-guest");
  await owner.getByRole("button", { name: /^Board 1\b/ }).click();
  await checkScreen(owner, "25-board-details");
  await owner.getByRole("button", { name: "Skip board" }).click();
  await checkScreen(owner, "26-skip");
  await owner.getByRole("button", { name: "Cancel" }).click();
  await owner.getByRole("button", { name: "Enter the contract" }).click();
  await owner.getByRole("button", { name: "4", exact: true }).click();
  await owner.getByRole("button", { name: "Spades" }).click();
  await owner.getByRole("button", { name: /^South/ }).click();
  await checkScreen(owner, "27-enter-contract");
  await owner.getByRole("button", { name: "Save contract" }).click();
  await expect(others[0]!.getByText(/Ann will enter the result/)).toBeVisible();
  await owner.getByRole("button", { name: "Enter the result" }).click();
  await checkScreen(owner, "28-enter-result");
  await owner.getByRole("button", { name: "Save result" }).click();
  await expect(owner.getByRole("button", { name: "Next board" })).toBeVisible();
  await checkScreen(owner, "29-result");
  await expect(others[0]!.getByText(/Waiting for Ann to start the next board/)).toBeVisible();
  await checkScreen(others[0]!, "30-result-guest");
  for (const [button, name, scrolls] of [
    [/^Score /, "31-score"],
    [/matchpoints for/, "32-field", "every result in the field"],
    [/^Optimal contract/, "33-double-dummy"],
    [/^Running tally/, "34-tally"],
    [/Correct the result/, "35-correct", "the whole result in one form"],
  ] as const) {
    await owner.getByRole("button", { name: button }).click();
    await checkScreen(owner, name, scrolls ? { scrolls } : {});
    await owner.getByRole("button", { name: "Close", exact: true }).first().click();
  }
  await owner.getByRole("button", { name: "Next board" }).click();
  for (const p of [owner, ...others]) await expect(p.getByRole("button", { name: /^Board 2\b/ })).toBeVisible();
  await owner.getByRole("button", { name: "Ann: settings" }).click();
  await owner.getByRole("menuitem", { name: "Leave game" }).click();
  await checkScreen(owner, "36-leave");
});
