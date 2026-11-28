// Trial: the head-to-head match scored by our bots' card play instead of double dummy.
//
// match.ts saves both tables' auctions and contracts. Here our card-play bots play every contract
// out, all four seats, reading the auction as they do in the app, and each table is scored on the
// tricks they actually took. IMPs are for our bidding bots, as in match.ts.
//
//   node play.mjs play <match.json> <out.json> [--from K] [--boards N]   play a slice of the boards
//   node play.mjs report <out.json>...                                   merge slices and summarise
//
// Bundle into frontend/node_modules/.cache (next to dds.wasm) and run it there.

import { readFileSync, writeFileSync } from "node:fs";
import { auctionResult, parseCall } from "../../frontend/src/core/auction";
import { playContext } from "../../frontend/src/core/cardplay/context";
import { decideCard } from "../../frontend/src/core/cardplay/decide";
import { parsePbnDeal } from "../../frontend/src/core/deal";
import { imps } from "../../frontend/src/core/imps";
import { isComplete, playCard, startPlay, tricksWon } from "../../frontend/src/core/play";
import { scoreResult } from "../../frontend/src/core/scoring";
import type { Seat, Vulnerability } from "../../frontend/src/core/types";
import { bootstrapCi } from "../../frontend/src/bench/report";
import { SyncSolver } from "../../frontend/src/dds/syncSolver";

interface Table { auction: string; contract: string; declarer: Seat | null; ns: number }
interface MatchBoard { id: number; dealer: Seat; vul: Vulnerability; pbn: string; t1: Table; t2: Table; imps: number; contested: boolean }
interface Played { tricks: number | null; ns: number }
interface PlayBoard { id: number; contested: boolean; t1: Played & { contract: string; declarer: Seat | null }; t2: Played & { contract: string; declarer: Seat | null }; dd: number; played: number }

const argv = process.argv.slice(2);
const opt = (name: string) => { const i = argv.indexOf(`--${name}`); return i >= 0 ? argv[i + 1] : undefined; };

if (argv[0] === "play" && argv[1] && argv[2]) {
  const all = JSON.parse(readFileSync(argv[1], "utf8")) as MatchBoard[];
  const from = Number(opt("from") ?? 0);
  const boards = all.slice(from, from + Number(opt("boards") ?? all.length));
  const solver = new SyncSolver();
  const cache = new Map<string, number>(); // the play is seeded by the auction, so the same auction plays the same way

  async function play(b: MatchBoard, t: Table): Promise<Played> {
    const calls = t.auction.split(" ").map((c) => parseCall(c)!);
    const end = auctionResult(b.dealer, calls)!;
    if (!end.contract || !end.declarer) return { tricks: null, ns: 0 };
    const key = `${b.id}|${t.auction}`;
    let took = cache.get(key);
    if (took === undefined) {
      const hands = parsePbnDeal(b.pbn);
      const ctx = playContext({ dealer: b.dealer, vul: b.vul }, calls);
      let state = startPlay(hands, end.contract.strain, end.declarer);
      while (!isComplete(state)) state = playCard(state, (await decideCard(state, ctx, solver)).card);
      took = tricksWon(state).declarer;
      cache.set(key, took);
    }
    return { tricks: took, ns: scoreResult({ contract: end.contract, declarer: end.declarer, tricks: took }, b.vul).nsScore };
  }

  const out: PlayBoard[] = [];
  const started = Date.now();
  for (const [i, b] of boards.entries()) {
    const p1 = await play(b, b.t1);
    const p2 = await play(b, b.t2);
    out.push({
      id: b.id,
      contested: b.contested,
      t1: { ...p1, contract: b.t1.contract, declarer: b.t1.declarer },
      t2: { ...p2, contract: b.t2.contract, declarer: b.t2.declarer },
      dd: b.imps,
      played: imps(p1.ns - p2.ns),
    });
    if ((i + 1) % 25 === 0) console.error(`${from + i + 1}: ${i + 1} boards, ${Math.round((Date.now() - started) / 1000)} s`);
  }
  writeFileSync(argv[2], JSON.stringify(out));
} else if (argv[0] === "report" && argv.length > 1) {
  const boards = argv.slice(1).flatMap((f) => JSON.parse(readFileSync(f, "utf8")) as PlayBoard[]).sort((a, b) => a.id - b.id);
  const line = (label: string, bs: PlayBoard[], key: "dd" | "played") => {
    const v = bs.map((b) => b[key]);
    const sum = v.reduce((a, b) => a + b, 0);
    const [lo, hi] = bootstrapCi(v);
    return `  ${label.padEnd(34)} ${String(bs.length).padStart(5)} boards  ${(sum / Math.max(1, bs.length)).toFixed(2)} a board (${lo.toFixed(2)} to ${hi.toFixed(2)})`;
  };
  console.log(`IMPs a board for our bidding bots against EPBot (negative: EPBot is ahead), ${boards.length} boards`);
  for (const key of ["dd", "played"] as const) {
    console.log(key === "dd" ? "Scored double dummy" : "Scored by our bots' card play");
    console.log(line("All boards", boards, key));
    console.log(line("Competitive auctions", boards.filter((b) => b.contested), key));
    console.log(line("Uncontested auctions", boards.filter((b) => !b.contested), key));
  }
  const sameContract = boards.filter((b) => b.t1.contract === b.t2.contract && b.t1.declarer === b.t2.declarer);
  console.log(`Same contract at both tables: ${sameContract.length} boards; their IMPs from the play alone: ${sameContract.reduce((s, b) => s + b.played, 0)}`);
  const flips = boards.filter((b) => Math.sign(b.dd) !== Math.sign(b.played));
  console.log(`Boards where the winner changed between double dummy and played: ${flips.length}`);
} else {
  console.error("usage: node play.mjs play <match.json> <out.json> [--from K] [--boards N] | report <out.json>...");
  process.exit(1);
}
