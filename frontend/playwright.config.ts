import { defineConfig, devices } from "@playwright/test";

// Play-throughs in a real browser, against the production build served by the local backend: what
// players get, on a phone and a computer. `npm run e2e` builds first. See e2e/ux.ts for what every
// screen is checked for, and docs/UX.md for why.
const PORT = 8787;

export default defineConfig({
  testDir: "e2e",
  outputDir: "test-results",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  // A flaky pass is still reported as flaky; the deploy shouldn't hang on one slow start.
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : 4,
  timeout: 120_000,
  expect: { timeout: 15_000 },
  reporter: process.env.CI ? [["list"], ["github"]] : "list",
  use: { baseURL: `http://localhost:${PORT}`, trace: "off", reducedMotion: "reduce", serviceWorkers: "block" },
  projects: [
    { name: "phone", use: { ...devices["Pixel 7"] } },
    { name: "small-phone", use: { ...devices["Pixel 7"], viewport: { width: 360, height: 640 } } },
    { name: "computer", use: { ...devices["Desktop Chrome"] } },
  ],
  webServer: {
    command: "npm --prefix ../backend run dev",
    url: `http://localhost:${PORT}/`,
    reuseExistingServer: !process.env.CI,
    timeout: 90_000,
  },
});
