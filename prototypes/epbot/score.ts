// Trial: score EPBot's auctions with the bench harness's own measure, and save them as a run
// so `npm run bench -- compare <id>` and `show <id> --board N` work on them.
//
//   node score.mjs <set> <auctions.json> [label]
//
// <auctions.json> is what the EPBot tool writes: [{ id, calls: ["1S","P",...], meanings: [...] }].

import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { type Call, auctionResult, callCode, parseCall } from "../../frontend/src/core/auction";
import type { Decision } from "../../frontend/src/core/bidding/bidder";
import { contractCode } from "../../frontend/src/core/contract";
import { hcp } from "../../frontend/src/core/deal";
import { type BenchDeal, handsOf } from "../../frontend/src/bench/deals";
import { CLASS_NAMES, contractClass, contractOptions, expectedLoss, missKind, optionFor } from "../../frontend/src/bench/ideal";
import type { RunFile } from "../../frontend/src/bench/report";
import { type BoardResult, situationTags } from "../../frontend/src/bench/stage1";

const [set, auctionsFile, label = "EPBot SAYC"] = process.argv.slice(2);
if (!set || !auctionsFile) throw new Error("usage: node score.mjs <set> <auctions.json> [label]");

// Run from prototypes/epbot (the bundled script may live elsewhere).
const BENCH = resolve(process.cwd(), "../../frontend/bench");
const cache = JSON.parse(readFileSync(resolve(BENCH, ".cache", `${set}.json`), "utf8")) as { deals: BenchDeal[]; layouts: string[][] };
const auctions = new Map(
  (JSON.parse(readFileSync(auctionsFile, "utf8")) as { id: number; calls: string[]; meanings: string[] }[]).map((a) => [a.id, a]),
);

const boards: BoardResult[] = cache.deals.map((deal, i) => {
  const a = auctions.get(deal.id);
  if (!a) throw new Error(`No auction for board ${deal.id}`);
  const calls: Call[] = a.calls.map((c) => {
    const call = parseCall(c);
    if (!call) throw new Error(`Board ${deal.id}: can't read call "${c}"`);
    return call;
  });
  const decisions = calls.map((call) => ({ call, name: null, fallback: false }) as unknown as Decision);
  const end = auctionResult(deal.dealer, calls);
  const contract = end?.contract ? { ...end.contract, doubling: "" as const } : null;
  const declarer = end?.declarer ?? null;
  const options = contractOptions(cache.layouts[i]!, deal.vul);
  const ideal = options[0]!;
  const bot = optionFor(options, contract, declarer);
  const loss = expectedLoss(ideal, bot);
  const hands = handsOf(deal);
  return {
    id: deal.id,
    auction: calls.map(callCode).join(" "),
    contract: contractCode(contract),
    declarer,
    loss: Math.round(loss * 1000) / 1000,
    ideal: contractCode(ideal.contract),
    idealDeclarer: ideal.declarer,
    idealClass: CLASS_NAMES[contractClass(ideal.contract)]!,
    miss: missKind(bot, ideal, loss),
    tags: situationTags(deal, decisions),
    fallbacks: 0,
    nsHcp: hcp(hands.N) + hcp(hands.S),
    reasons: a.meanings.map((m) => m || "(EPBot gave no meaning)"),
  };
});

const now = new Date();
const two = (n: number) => String(n).padStart(2, "0");
const id = `${set}-epbot-${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}-${two(now.getHours())}${two(now.getMinutes())}${two(now.getSeconds())}`;
const run: RunFile = { id, set, label, commit: "epbot", dirty: true, createdAt: now.toISOString(), ms: 0, boards } as RunFile;
writeFileSync(resolve(BENCH, ".cache", "runs", `${id}.json`), JSON.stringify(run));
const avg = boards.reduce((s, b) => s + b.loss, 0) / boards.length;
console.log(`${id}: ${avg.toFixed(2)} IMPs a board, ${boards.filter((b) => b.loss === 0).length} boards with no loss, ${boards.filter((b) => b.loss >= 5).length} losing 5+`);
