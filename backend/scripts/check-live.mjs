// Checks the live site after a deploy, without creating anything on it.
// Usage: npm run check-live                       (the live address)
//        npm run check-live -- http://localhost:8787
// Passes when the site serves the build in frontend/dist, and the API answers and can read its
// database. Tries for about a minute, as a new version can take a few seconds to reach everywhere.

import { readFileSync } from "node:fs";

const base = (process.argv[2] ?? "https://bridge-replay.navia-apps.workers.dev").replace(/\/$/, "");
const ATTEMPTS = 12;
const WAIT_MS = 5000;

// The built files' names contain a hash of their contents, so the same names mean the same build.
const assetsIn = (html) => [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map((m) => m[1]);
const built = assetsIn(readFileSync(new URL("../../frontend/dist/index.html", import.meta.url), "utf8"));
if (built.length === 0) throw new Error("No assets in frontend/dist/index.html: build the frontend first");

const get = (path) => fetch(base + path, { cache: "no-store", signal: AbortSignal.timeout(10_000) });

async function check() {
  const page = await get("/");
  if (!page.ok) throw new Error(`/ → ${page.status}`);
  const live = assetsIn(await page.text());
  if (live.join() !== built.join()) throw new Error(`Serving another build: ${live.join(", ")}`);

  for (const path of built) {
    const res = await get(path);
    // A missing file gets index.html (it's a single-page app), so the status alone isn't enough.
    if (!res.ok || res.headers.get("content-type")?.includes("text/html")) throw new Error(`${path} is missing`);
  }

  // A well-formed code that no game has: "not found" means the database was read.
  const game = await get("/api/events/22222222");
  const body = await game.text();
  if (game.status !== 404 || !body.includes("error")) throw new Error(`API → ${game.status} ${body.slice(0, 200)}`);
}

for (let attempt = 1; ; attempt++) {
  try {
    await check();
    console.log(`OK: ${base} serves this build, and its API and database answer`);
    break;
  } catch (e) {
    console.log(`Attempt ${attempt} of ${ATTEMPTS}: ${e.message}`);
    if (attempt === ATTEMPTS) {
      console.log("FAILED");
      process.exit(1);
    }
    await new Promise((r) => setTimeout(r, WAIT_MS));
  }
}
