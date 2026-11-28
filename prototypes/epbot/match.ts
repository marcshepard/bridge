// Trial: a head-to-head match, our bots against EPBot, both sides bidding freely.
//
// Each deal is bid at two tables: our bots North–South against EPBot East–West, then the other way
// round. Both contracts are scored on the deal's double-dummy tricks, and the IMPs are for our bots
// (table 1's North–South score against table 2's). Same cards at both tables, so luck cancels out.
//
//   node match.mjs <set> [--boards N] [--from K] [--simulate] [--out file.json]
//
// <set> is a stage 2 cache with full double-dummy tables (frontend/bench/.cache/weak-<set>.json),
// e.g. all-dev. --simulate has our hard calls settled by simulation, as the bots play in the app.
// Bundle it into frontend/node_modules/.cache (next to dds.wasm, as `npm run bench` does) and run it there.

import { spawn } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { resolve } from "node:path";
import { type Call, auctionResult, callCode, canCall, isAuctionOver, parseCall } from "../../frontend/src/core/auction";
import { BOT_SIMULATION, decide, decideWithSimulation, positionAt } from "../../frontend/src/core/bidding/bidder";
import { SAYC_DEFAULTS } from "../../frontend/src/core/bidding/system";
import { contractCode } from "../../frontend/src/core/contract";
import { imps } from "../../frontend/src/core/imps";
import { scoreResult } from "../../frontend/src/core/scoring";
import { type Seat, SEATS } from "../../frontend/src/core/types";
import { handsOf } from "../../frontend/src/bench/deals";
import { bootstrapCi } from "../../frontend/src/bench/report";
import { type WeakDeal, parScore, tableTricks } from "../../frontend/src/bench/weak";
import { SyncSolver } from "../../frontend/src/dds/syncSolver";

const argv = process.argv.slice(2);
const set = argv[0];
if (!set) throw new Error("usage: node match.mjs <set> [--boards N] [--from K] [--simulate] [--out file.json]");
const opt = (name: string) => { const i = argv.indexOf(`--${name}`); return i >= 0 ? argv[i + 1] : undefined; };
const simulate = argv.includes("--simulate");
const from = Number(opt("from") ?? 0);
const count = Number(opt("boards") ?? 1000);
const REPO = resolve(process.env.BRIDGE_REPO ?? resolve(process.cwd(), "../../.."));

const cache = JSON.parse(readFileSync(resolve(REPO, "frontend/bench/.cache", `weak-${set}.json`), "utf8")) as { deals: WeakDeal[]; tables: string[] };
const deals = cache.deals.slice(from, from + count);

// EPBot as a child process, one call per line.
const tool = resolve(REPO, "prototypes/epbot/tool/bin/Debug/net10.0/EpbotBid.dll");
const child = spawn("C:/Program Files/dotnet/dotnet.exe", [tool, "--serve"], { stdio: ["pipe", "pipe", "inherit"] });
const replies = createInterface({ input: child.stdout! })[Symbol.asyncIterator]();
async function epbot(deal: WeakDeal, calls: Call[], seat: Seat): Promise<{ call: string; meaning: string }> {
  child.stdin!.write(JSON.stringify({ pbn: deal.pbn, dealer: deal.dealer, vul: deal.vul, calls: calls.map(callCode), seat }) + "\n");
  const r = await replies.next();
  return JSON.parse(r.value as string);
}

const solver = simulate ? new SyncSolver() : null;
const cards = { NS: SAYC_DEFAULTS, EW: SAYC_DEFAULTS };
const sideOf = (s: Seat) => (s === "N" || s === "S" ? "NS" : "EW");
let illegal = 0;

interface Table { auction: string; contract: string; declarer: Seat | null; ns: number; reasons: string[] }

async function bidTable(deal: WeakDeal, code: string, ours: "NS" | "EW"): Promise<Table> {
  const hands = handsOf(deal);
  const calls: Call[] = [];
  const reasons: string[] = [];
  for (let i = 0; i < 80 && !isAuctionOver(calls); i++) {
    const seat = SEATS[(SEATS.indexOf(deal.dealer) + calls.length) % 4]!;
    if (sideOf(seat) === ours) {
      const p = positionAt(deal, calls, cards);
      const d = solver ? await decideWithSimulation(p, hands[seat], solver, BOT_SIMULATION, cards) : decide(p, hands[seat]);
      calls.push(d.call);
      reasons.push(`ours: ${d.reason}`);
    } else {
      const e = await epbot(deal, calls, seat);
      let call = parseCall(e.call);
      if (!call || !canCall(deal.dealer, calls, call)) { illegal++; call = { kind: "pass" }; e.meaning = `(illegal ${e.call}, passed instead) ${e.meaning}`; }
      calls.push(call);
      reasons.push(`EPBot: ${e.meaning}`);
    }
  }
  const end = auctionResult(deal.dealer, calls)!;
  let ns = 0;
  if (end.contract && end.declarer) {
    const tricks = tableTricks(code, end.declarer, end.contract.strain);
    ns = scoreResult({ contract: end.contract, declarer: end.declarer, tricks }, deal.vul).nsScore;
  }
  return { auction: calls.map(callCode).join(" "), contract: contractCode(end.contract), declarer: end.declarer, ns, reasons };
}

const boards: { id: number; dealer: Seat; vul: string; pbn: string; t1: Table; t2: Table; imps: number; par: number; contested: boolean }[] = [];
const started = Date.now();
for (const [i, deal] of deals.entries()) {
  const code = cache.tables[from + i]!;
  const t1 = await bidTable(deal, code, "NS"); // our bots North–South
  const t2 = await bidTable(deal, code, "EW"); // our bots East–West
  // Both sides made a bid at either table: a competitive auction.
  const bidBy = (t: Table) => new Set(t.auction.split(" ").map((c, k) => (/^\d/.test(c) ? sideOf(SEATS[(SEATS.indexOf(deal.dealer) + k) % 4]!) : null)).filter(Boolean));
  const contested = bidBy(t1).size === 2 || bidBy(t2).size === 2;
  boards.push({ id: deal.id, dealer: deal.dealer, vul: deal.vul, pbn: deal.pbn, t1, t2, imps: imps(t1.ns - t2.ns), par: parScore(code, deal.vul, deal.dealer), contested });
  if ((i + 1) % 100 === 0) console.error(`${i + 1} boards, ${Math.round((Date.now() - started) / 1000)} s`);
}
child.stdin!.end();

const total = boards.reduce((s, b) => s + b.imps, 0);
const line = (label: string, bs: typeof boards) => {
  if (!bs.length) return `  ${label.padEnd(28)} no boards`;
  const v = bs.map((b) => b.imps);
  const [lo, hi] = bootstrapCi(v);
  const sum = v.reduce((a, b) => a + b, 0);
  return `  ${label.padEnd(28)} ${String(bs.length).padStart(5)} boards  ${(sum >= 0 ? "+" : "") + sum} IMPs  ${(sum / bs.length).toFixed(2)} a board (${lo.toFixed(2)} to ${hi.toFixed(2)})`;
};
console.log(`Head-to-head on ${set}, boards ${from + 1}–${from + boards.length}: our bots${simulate ? " (hard calls by simulation)" : " (rules only)"} against EPBot (SAYC)`);
console.log(`IMPs for our bots (negative: EPBot is ahead)`);
console.log(line("All boards", boards));
console.log(line("Competitive auctions", boards.filter((b) => b.contested)));
console.log(line("Uncontested auctions", boards.filter((b) => !b.contested)));
console.log(line("Different results", boards.filter((b) => b.imps !== 0)));
console.log(`  Boards won ${boards.filter((b) => b.imps > 0).length}, lost ${boards.filter((b) => b.imps < 0).length}, tied ${boards.filter((b) => b.imps === 0).length}. Illegal EPBot calls: ${illegal}. Time: ${Math.round((Date.now() - started) / 1000)} s`);
console.log(`Total: ${total >= 0 ? "+" : ""}${total} IMPs over ${boards.length} boards`);
const out = opt("out");
if (out) writeFileSync(out, JSON.stringify(boards));
