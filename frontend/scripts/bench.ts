// The bots' evaluation harness (docs/BOT.md, "Measuring the bots"): the bots' bidding (EPBot),
// scored double dummy.
//
// Stage 1, bidding with the opponents silent, scored against the ideal contract for North–South:
//   npm run bench -- build <set> [--deals 1000 --seed 1 --layouts 50]   deal a set and solve its layouts (once)
//   npm run bench -- run <set> [--label "what changed"]                 bid every deal, compare with the baseline
//   npm run bench -- run <set> --card blackwood=rkc1430                 the same with settings changed from the SAYC defaults
//   npm run bench -- baseline <set> [<run>]                             make a run (default: the latest) the baseline
//   npm run bench -- compare <run> [<other run>]                        compare two runs (default: with the baseline)
//   npm run bench -- show <run> --board <n>                             one board in full
//   npm run bench -- list                                               sets, baselines and runs
//
// Competitive bidding: our side against the opponents' weak twos and preempts, scored against par.
//   npm run bench -- weak-build <set> [--deals 1500 --seed 101]         deal a set and solve each deal (once)
//   npm run bench -- weak-defence <set> [--card k=v]                    bid every deal, compare with the set's baseline
//   npm run bench -- weak-defence-baseline <set> [<run>]                make a defence run (default: the latest) the set's baseline
//
// Head-to-head: two cards by level (src/bench/levels.ts), both sides bidding, two tables, played out.
//   npm run bench -- match <weak set> --a basic --b advanced [--boards N] [--dd-only] [--top 10]
//   npm run bench -- match <weak set> --a advanced --b advanced --b-system 21GF                   SAYC against 2/1
//   npm run bench -- sweep <weak set> [--boards 500 --system SAYC]      each switch off against Advanced, double dummy
//   npm run bench -- sweep <weak set> --only "Namyats,DOPI"             just those switches
//
// A run can be named by its id, or as "latest" or "baseline" (with --set when there's more than
// one set). Options for run and compare: --top <n> boards to list (10), --changed (list every
// changed board), --min-boards <n> for a situation to be listed (15).
//
// Set definitions and baselines are kept in bench/ (committed). The dealt boards, solved layouts and
// run files are in bench/.cache/ (not committed; rebuilt exactly from the definitions).
//
// Run from frontend/. Bundled with rolldown first. Building a set's cache uses worker threads, one
// copy of the double-dummy solver each; the bidding runs on the main thread (EPBot is fast).

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { resolve } from "node:path";
import { Worker, isMainThread, parentPort } from "node:worker_threads";
import { type BenchDeal, type SetDefinition, DEFAULT_SET, dealSet, ewLayouts, handsOf } from "../src/bench/deals";
import { encodeTricks } from "../src/bench/ideal";
import { type RunFile, boardText, summary } from "../src/bench/report";
import { type BoardResult, runBoard } from "../src/bench/stage1";
import { SyncSolver } from "../src/dds/syncSolver";
import { SAYC_DEFAULTS, type SystemSettings } from "../src/core/bidding/system";
import { type DefenceRunFile, type WeakDeal, type WeakSetDefinition, DEFAULT_WEAK_SET, defenceSummary, encodeTable, runDefenceBoard, weakDealSet } from "../src/bench/weak";
import { epbotFromDisk } from "../src/epbot/node";
import { type Level, LEVELS, levelCard } from "../src/core/bidding/levels";
import { SWITCHES } from "../src/core/bidding/conventions";
import { type MatchBoard, type MatchRunFile, type PlayReading, bidBoard, bidTable, boardImps, matchSummary, playOut, playedScore } from "../src/bench/match";
import { bootstrapCi } from "../src/bench/report";

interface Cache {
  definition: SetDefinition;
  deals: BenchDeal[];
  /** Per deal, per layout: North's and South's tricks in each strain (see encodeTricks). */
  layouts: string[][];
}

interface LayoutJob {
  deal: BenchDeal;
  def: SetDefinition;
}

interface LayoutDone {
  id: number;
  layouts: string[];
}

/** The weak-opening experiment: its deals and each deal's double-dummy table (see weak.ts). */
interface WeakCache {
  definition: WeakSetDefinition;
  deals: WeakDeal[];
  tables: string[];
}

interface TableJob {
  table: WeakDeal;
}

/** Play one table out (the head-to-head match). */
interface PlayJob {
  play: { n: number; board: Pick<MatchBoard, "dealer" | "vul" | "pbn">; auction: string; reading: PlayReading };
}

// ---- Files ------------------------------------------------------------------------------------

const BENCH = resolve("bench");
const CACHE = resolve(BENCH, ".cache");
const RUNS = resolve(CACHE, "runs");
const SETS_FILE = resolve(BENCH, "sets.json");
const BASELINES_FILE = resolve(BENCH, "baselines.json");

const readJson = <T>(path: string, fallback: T): T => (existsSync(path) ? (JSON.parse(readFileSync(path, "utf8")) as T) : fallback);
const writeJson = (path: string, value: unknown, compact = false) => {
  mkdirSync(resolve(path, ".."), { recursive: true });
  writeFileSync(path, (compact ? JSON.stringify(value) : JSON.stringify(value, null, 2)) + "\n");
};
const readSets = () => readJson<Record<string, SetDefinition>>(SETS_FILE, {});
const WEAK_SETS_FILE = resolve(BENCH, "weak-sets.json");
const readWeakSets = () => readJson<Record<string, WeakSetDefinition>>(WEAK_SETS_FILE, {});
const readBaselines = () => readJson<Record<string, RunFile>>(BASELINES_FILE, {});
const cachePath = (set: string) => resolve(CACHE, `${set}.json`);
const runPath = (id: string) => resolve(RUNS, `${id}.json`);

function runIds(set?: string): string[] {
  if (!existsSync(RUNS)) return [];
  return readdirSync(RUNS)
    .filter((f) => f.endsWith(".json"))
    .map((f) => f.slice(0, -5))
    .filter((id) => !set || id.startsWith(`${set}-`))
    .sort();
}

// ---- Arguments --------------------------------------------------------------------------------

function parseArgs(argv: string[]) {
  const positional: string[] = [];
  const flags = new Map<string, string | true>();
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (a.startsWith("--")) {
      const next = argv[i + 1];
      if (next !== undefined && !next.startsWith("--")) {
        flags.set(a.slice(2), next);
        i++;
      } else flags.set(a.slice(2), true);
    } else positional.push(a);
  }
  const num = (name: string, fallback: number) => {
    const v = flags.get(name);
    if (v === undefined) return fallback;
    const n = Number(v);
    if (!Number.isInteger(n) || n < 0) throw new Error(`--${name} needs a whole number`);
    return n;
  };
  const str = (name: string) => {
    const v = flags.get(name);
    return typeof v === "string" ? v : undefined;
  };
  return { positional, flags, num, str };
}

type Args = ReturnType<typeof parseArgs>;

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const [command, ...rest] = args.positional;
  switch (command) {
    case "build":
      return void (await build(need(rest[0], "the set's name"), args));
    case "run":
      return run(need(rest[0], "the set's name"), args);
    case "baseline":
      return baseline(need(rest[0], "the set's name"), rest[1]);
    case "compare":
      return compare(need(rest[0], "a run"), rest[1], args);
    case "show":
      return show(need(rest[0], "a run"), args);
    case "list":
      return list();
    case "weak-build":
      return void (await weakBuild(need(rest[0], "the set's name"), args));
    case "weak-defence":
      return weakDefence(need(rest[0], "the set's name"), args);
    case "weak-defence-baseline":
      return weakDefenceBaseline(need(rest[0], "the set's name"), rest[1]);
    case "match":
      return void (await match(need(rest[0], "the weak set's name"), args));
    case "sweep":
      return void (await sweep(need(rest[0], "the weak set's name"), args));
    default:
      console.log(USAGE);
  }
}

const USAGE = `The bots' evaluation harness (docs/BOT.md, "Measuring the bots").

Stage 1: bidding with the opponents silent, against the ideal contract for North–South.
  npm run bench -- build <set> [--deals 1000 --seed 1 --layouts 50]   deal a set and solve its layouts (once)
  npm run bench -- run <set> [--label "what changed"]                 bid every deal, compare with the baseline
  npm run bench -- run <set> --card blackwood=rkc1430                 the same with settings changed from the SAYC defaults
  npm run bench -- baseline <set> [<run>]                             make a run (default: the latest) the baseline
  npm run bench -- compare <run> [<other run>]                        compare two runs (default: with the baseline)
  npm run bench -- show <run> --board <n>                             one board in full
  npm run bench -- list                                               sets, baselines and runs

Competitive bidding: against the opponents' weak twos and preempts, against par.
  npm run bench -- weak-build <set> [--deals 1500 --seed 101]         deal a set and solve each deal (once)
  npm run bench -- weak-defence <set> [--card k=v]                    bid every deal, compare with the set's baseline
  npm run bench -- weak-defence-baseline <set> [<run>]                make a defence run (default: the latest) the set's baseline

Head-to-head: two cards by level (basic, intermediate, advanced), both sides bidding, two tables, played out.
  npm run bench -- match <weak set> --a basic --b advanced [--boards N] [--dd-only] [--top 10]
  npm run bench -- match <weak set> --a advanced --b advanced --b-system 21GF                   SAYC against 2/1
  npm run bench -- sweep <weak set> [--boards 500 --system SAYC]      each switch off against Advanced, double dummy

A run is named by its id, or "latest" or "baseline" (add --set <name> when there's more than one set).
For run and compare: --top <n> boards to list (10), --changed to list every changed board,
--min-boards <n> boards for a situation to be listed (15).`;

function need(value: string | undefined, what: string): string {
  if (!value) throw new Error(`Give ${what}. Run "npm run bench" for the commands.`);
  return value;
}

// ---- build ------------------------------------------------------------------------------------

async function build(set: string, args: Args): Promise<Cache> {
  const sets = readSets();
  const asked: SetDefinition = {
    ...DEFAULT_SET,
    deals: args.num("deals", sets[set]?.deals ?? DEFAULT_SET.deals),
    seed: args.num("seed", sets[set]?.seed ?? DEFAULT_SET.seed),
    layouts: args.num("layouts", sets[set]?.layouts ?? DEFAULT_SET.layouts),
  };
  const def = sets[set];
  if (def && JSON.stringify(def) !== JSON.stringify(asked)) {
    throw new Error(`Set "${set}" already exists as ${JSON.stringify(def)}. Use a new name for a different set.`);
  }
  if (!def) {
    writeJson(SETS_FILE, { ...sets, [set]: asked });
    console.log(`New set "${set}": ${JSON.stringify(asked)}`);
  }
  const cached = readJson<Cache | null>(cachePath(set), null);
  if (cached && JSON.stringify(cached.definition) === JSON.stringify(asked)) {
    console.log(`Set "${set}" is already built (${cached.deals.length} deals).`);
    return cached;
  }

  const deals = dealSet(asked);
  const threads = Math.max(1, Math.min(args.num("threads", availableParallelism() - 2), deals.length));
  console.log(`Building "${set}": ${deals.length} deals × ${asked.layouts} layouts, on ${threads} threads…`);
  const started = Date.now();
  const layouts = new Map<number, string[]>();
  await new Promise<void>((done, fail) => {
    let next = 0;
    const workers = Array.from({ length: threads }, () => new Worker(new URL(import.meta.url)));
    const send = (w: Worker) => {
      if (next < deals.length) w.postMessage({ deal: deals[next++]!, def: asked } satisfies LayoutJob);
    };
    for (const w of workers) {
      w.on("error", fail);
      w.on("message", (m: LayoutDone) => {
        layouts.set(m.id, m.layouts);
        const n = layouts.size;
        if (n % 20 === 0 || n === deals.length) {
          const secs = (Date.now() - started) / 1000;
          const left = Math.round((secs / n) * (deals.length - n));
          process.stdout.write(`\r  ${n} of ${deals.length} deals, about ${left} s to go   `);
        }
        if (n === deals.length) {
          process.stdout.write("\n");
          void Promise.all(workers.map((x) => x.terminate())).then(() => done());
        } else send(w);
      });
      send(w);
    }
  });
  const cache: Cache = { definition: asked, deals, layouts: deals.map((d) => layouts.get(d.id)!) };
  writeJson(cachePath(set), cache, true);
  console.log(`Built in ${Math.round((Date.now() - started) / 1000)} s.`);
  return cache;
}

function loadCache(set: string): Cache {
  const cache = readJson<Cache | null>(cachePath(set), null);
  const def = readSets()[set];
  if (!def) throw new Error(`No set called "${set}". Make it with: npm run bench -- build ${set}`);
  if (!cache || JSON.stringify(cache.definition) !== JSON.stringify(def)) {
    throw new Error(`Set "${set}" isn't built on this computer yet. Build it with: npm run bench -- build ${set}`);
  }
  return cache;
}

// ---- run, baseline, compare, show, list ----------------------------------------------------------

function git(...args: string[]): string {
  try {
    return execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return "";
  }
}

function stamp(d: Date): string {
  const two = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}-${two(d.getHours())}${two(d.getMinutes())}${two(d.getSeconds())}`;
}

const options = (args: Args, deals: number) => ({
  top: args.num("top", 10),
  allChanged: args.flags.has("changed"),
  minBoards: args.num("min-boards", 15),
  deals,
});

async function run(set: string, args: Args) {
  if (!readSets()[set] || !existsSync(cachePath(set))) await build(set, args);
  const cache = loadCache(set);
  const started = Date.now();
  const card = parseCard(args.str("card"));
  const settings = { ...SAYC_DEFAULTS, ...card } as SystemSettings;
  const engine = await epbotFromDisk();
  const boards: BoardResult[] = cache.deals.map((d, i) => runBoard(engine, d, cache.layouts[i]!, true, settings));
  const now = new Date();
  const result: RunFile = {
    id: `${set}-${stamp(now)}`,
    set,
    label: args.str("label") ?? "",
    commit: git("rev-parse", "--short", "HEAD") || "unknown",
    // Uncommitted changes anywhere in the repo, except the harness's own files in bench/.
    dirty: git("status", "--porcelain", "--", ":/", ":(exclude,top)frontend/bench").length > 0,
    createdAt: now.toISOString(),
    ms: Date.now() - started,
    ...(Object.keys(card).length > 0 && { card }),
    boards,
  };
  writeJson(runPath(result.id), result, true);
  console.log(summary(result, readBaselines()[set] ?? null, options(args, cache.deals.length)));
}

/** "--card blackwood=rkc1430,jacoby2nt=false": settings changed from the SAYC defaults. */
function parseCard(text: string | undefined): Record<string, string | number | boolean> {
  const out: Record<string, string | number | boolean> = {};
  for (const pair of (text ?? "").split(",").filter(Boolean)) {
    const [key, raw] = pair.split("=");
    if (!key || raw === undefined || !(key in SAYC_DEFAULTS)) {
      throw new Error(`--card: "${pair}" isn't a setting. Settings: ${Object.keys(SAYC_DEFAULTS).join(", ")}`);
    }
    const def = SAYC_DEFAULTS[key as keyof SystemSettings];
    out[key] = typeof def === "boolean" ? raw === "true" : typeof def === "number" ? Number(raw) : raw;
  }
  return out;
}

function resolveRun(ref: string, set?: string): RunFile {
  const onlySet = () => {
    if (set) return set;
    const sets = Object.keys(readSets());
    if (sets.length === 1) return sets[0]!;
    throw new Error(`Say which set with --set (${sets.join(", ")}).`);
  };
  if (ref === "baseline") {
    const s = onlySet();
    const b = readBaselines()[s];
    if (!b) throw new Error(`Set "${s}" has no baseline yet.`);
    return b;
  }
  if (ref === "latest") {
    const s = onlySet();
    const id = runIds(s).at(-1);
    if (!id) throw new Error(`Set "${s}" has no runs yet.`);
    return readJson<RunFile>(runPath(id), null as never);
  }
  if (existsSync(runPath(ref))) return readJson<RunFile>(runPath(ref), null as never);
  const baseline = Object.values(readBaselines()).find((b) => b.id === ref);
  if (baseline) return baseline;
  throw new Error(`No run called "${ref}". "npm run bench -- list" shows the runs.`);
}

function baseline(set: string, ref?: string) {
  const r = resolveRun(ref ?? "latest", set);
  if (r.set !== set) throw new Error(`Run ${r.id} is for set "${r.set}", not "${set}".`);
  // A smaller copy: everything but the reasons, so it can be committed.
  const boards = r.boards.map(({ reasons: _, ...b }) => b);
  writeBaselines({ ...readBaselines(), [set]: { ...r, boards } });
  console.log(`Baseline for "${set}" is now ${r.id} (${r.commit}${r.dirty ? ", with uncommitted changes" : ""}). Commit bench/baselines.json to share it.`);
}

/** Baselines are committed: one line per board keeps the file small and its diffs readable. */
function writeBaselines(all: Record<string, RunFile>) {
  const sets = Object.entries(all).map(([name, { boards, ...info }]) => {
    const head = JSON.stringify(info, null, 2).slice(0, -2).replace(/\n/g, "\n  ");
    return `  ${JSON.stringify(name)}: ${head},\n    "boards": [\n${boards.map((b) => `      ${JSON.stringify(b)}`).join(",\n")}\n    ]\n  }`;
  });
  writeFileSync(BASELINES_FILE, `{\n${sets.join(",\n")}\n}\n`);
}

function compare(ref: string, other: string | undefined, args: Args) {
  const a = resolveRun(ref, args.str("set"));
  const b = resolveRun(other ?? "baseline", a.set);
  if (a.set !== b.set) throw new Error(`Runs ${a.id} and ${b.id} are on different sets.`);
  const deals = readSets()[a.set]?.deals ?? a.boards.length;
  console.log(summary(a, b, options(args, deals)));
}

function show(ref: string, args: Args) {
  const r = resolveRun(ref, args.str("set"));
  const n = args.num("board", 0);
  const cache = loadCache(r.set);
  const i = cache.deals.findIndex((d) => d.id === n);
  const board = r.boards.find((b) => b.id === n);
  if (i < 0 || !board) throw new Error(`Give a board from 1 to ${cache.deals.length} with --board.`);
  console.log(boardText(cache.deals[i]!, cache.layouts[i]!, board, r));
}

function list() {
  const sets = readSets();
  const baselines = readBaselines();
  const avg = (r: RunFile) => (r.boards.reduce((s, b) => s + b.loss, 0) / r.boards.length).toFixed(2);
  if (Object.keys(sets).length === 0) console.log('No sets yet. Make one with: npm run bench -- build quick');
  for (const [name, def] of Object.entries(sets)) {
    const built = existsSync(cachePath(name)) ? "built" : "not built on this computer";
    console.log(`Set ${name}: ${def.deals} deals, seed ${def.seed}, ${def.layouts} layouts, filter v${def.filter} (${built})`);
    const b = baselines[name];
    console.log(b ? `  Baseline  ${b.id}  ${b.commit}  loss ${avg(b)}${b.label ? `  "${b.label}"` : ""}` : "  No baseline");
    for (const id of runIds(name).slice(-10)) {
      const r = readJson<RunFile>(runPath(id), null as never);
      console.log(`  Run       ${id}  ${r.commit}${r.dirty ? "+" : " "} loss ${avg(r)}${r.label ? `  "${r.label}"` : ""}`);
    }
  }
}

// ---- Competitive bidding: the weak-opening sets ----------------------------------------------------------------

const weakCachePath = (set: string) => resolve(CACHE, `weak-${set}.json`);

async function weakBuild(set: string, args: Args): Promise<WeakCache> {
  const sets = readWeakSets();
  const asked: WeakSetDefinition = {
    ...DEFAULT_WEAK_SET,
    deals: args.num("deals", sets[set]?.deals ?? DEFAULT_WEAK_SET.deals),
    seed: args.num("seed", sets[set]?.seed ?? DEFAULT_WEAK_SET.seed),
    filter: args.num("filter", sets[set]?.filter ?? DEFAULT_WEAK_SET.filter),
  };
  const def = sets[set];
  if (def && JSON.stringify(def) !== JSON.stringify(asked)) {
    throw new Error(`Weak set "${set}" already exists as ${JSON.stringify(def)}. Use a new name for a different set.`);
  }
  if (!def) {
    writeJson(WEAK_SETS_FILE, { ...sets, [set]: asked });
    console.log(`New weak set "${set}": ${JSON.stringify(asked)}`);
  }
  const cached = readJson<WeakCache | null>(weakCachePath(set), null);
  if (cached && JSON.stringify(cached.definition) === JSON.stringify(asked)) return cached;

  const deals = weakDealSet(asked);
  const threads = Math.max(1, Math.min(args.num("threads", availableParallelism() - 2), deals.length));
  console.log(`Building weak set "${set}": ${deals.length} deals, on ${threads} threads…`);
  const started = Date.now();
  const tables = new Map<number, string>();
  await new Promise<void>((done, fail) => {
    let next = 0;
    const workers = Array.from({ length: threads }, () => new Worker(new URL(import.meta.url)));
    const send = (w: Worker) => {
      if (next < deals.length) w.postMessage({ table: deals[next++]! } satisfies TableJob);
    };
    for (const w of workers) {
      w.on("error", fail);
      w.on("message", (m: { id: number; table: string }) => {
        tables.set(m.id, m.table);
        if (tables.size % 50 === 0 || tables.size === deals.length) process.stdout.write(`\r  ${tables.size} of ${deals.length} deals   `);
        if (tables.size === deals.length) {
          process.stdout.write("\n");
          void Promise.all(workers.map((x) => x.terminate())).then(() => done());
        } else send(w);
      });
      send(w);
    }
  });
  const cache: WeakCache = { definition: asked, deals, tables: deals.map((d) => tables.get(d.id)!) };
  writeJson(weakCachePath(set), cache, true);
  console.log(`Built in ${Math.round((Date.now() - started) / 1000)} s.`);
  return cache;
}

/** The preempting side's card for the defence runs: SAYC as it comes. */
const DEFENCE_PREEMPTORS = {} as const;
const WEAK_BASELINES_FILE = resolve(BENCH, "weak-baselines.json");
const readWeakBaselines = () => readJson<Record<string, DefenceRunFile>>(WEAK_BASELINES_FILE, {});
/** A defence baseline per set and preempting side's card: "weak-dev", "weak-dev, weakTwos=false". */
const defenceKey = (set: string, preemptors: Record<string, unknown>) => {
  const extra = Object.entries(preemptors).filter(([k, v]) => (DEFENCE_PREEMPTORS as Record<string, unknown>)[k] !== v);
  return extra.length ? `${set}, ${Object.entries(preemptors).map(([k, v]) => `${k}=${v}`).join(",")}` : set;
};

async function weakDefence(set: string, args: Args) {
  const cache = await weakBuild(set, args);
  const started = Date.now();
  const preemptorCard = { ...DEFENCE_PREEMPTORS, ...parseCard(args.str("base")) };
  const defenderCard = parseCard(args.str("card"));
  const preemptors = { ...SAYC_DEFAULTS, ...preemptorCard } as SystemSettings;
  const defenders = { ...SAYC_DEFAULTS, ...defenderCard } as SystemSettings;
  const engine = await epbotFromDisk();
  const boards = cache.deals.map((d, i) => runDefenceBoard(engine, d, cache.tables[i]!, preemptors, defenders));
  const now = new Date();
  const result: DefenceRunFile = {
    id: `defence-${set}-${stamp(now)}`,
    set,
    label: args.str("label") ?? "",
    commit: git("rev-parse", "--short", "HEAD") || "unknown",
    dirty: git("status", "--porcelain", "--", ":/", ":(exclude,top)frontend/bench").length > 0,
    createdAt: now.toISOString(),
    ms: Date.now() - started,
    preemptors: preemptorCard,
    defenders: defenderCard,
    boards,
  };
  writeJson(runPath(result.id), result, true);
  console.log(defenceSummary(result, readWeakBaselines()[defenceKey(set, preemptorCard)] ?? null, args.num("top", 10)));
}

/** The latest defence run on a set (or the one named) becomes the baseline for its preempting side's card. */
function weakDefenceBaseline(set: string, ref?: string) {
  const id = ref ?? runIds(`defence-${set}`).at(-1);
  if (!id || !existsSync(runPath(id))) throw new Error(`No defence run for "${set}" yet.`);
  const r = readJson<DefenceRunFile>(runPath(id), null as never);
  const boards = r.boards.map(({ reasons: _, ...b }) => ({ ...b, reasons: [] }));
  const key = defenceKey(r.set, r.preemptors);
  const all = { ...readWeakBaselines(), [key]: { ...r, boards } };
  const sets = Object.entries(all).map(([name, { boards: bs, ...info }]) => {
    const head = JSON.stringify(info, null, 2).slice(0, -2).replace(/\n/g, "\n  ");
    return `  ${JSON.stringify(name)}: ${head},\n    "boards": [\n${bs.map((b) => `      ${JSON.stringify(b)}`).join(",\n")}\n    ]\n  }`;
  });
  writeFileSync(WEAK_BASELINES_FILE, `{\n${sets.join(",\n")}\n}\n`);
  console.log(`Defence baseline for "${key}" is now ${r.id} (${r.commit}${r.dirty ? ", with uncommitted changes" : ""}). Commit bench/weak-baselines.json to share it.`);
}

// ---- Head-to-head match ------------------------------------------------------------------------

async function match(set: string, args: Args) {
  const cache = await weakBuild(set, args);
  const [levelA, levelB] = [args.str("a") ?? "basic", args.str("b") ?? "advanced"].map(levelOf) as [Level, Level];
  const [systemA, systemB] = [args.str("a-system") ?? "SAYC", args.str("b-system") ?? "SAYC"].map((s) => {
    if (s !== "SAYC" && s !== "21GF") throw new Error(`--a-system and --b-system: SAYC or 21GF, not "${s}"`);
    return s;
  }) as ["SAYC" | "21GF", "SAYC" | "21GF"];
  // A card's name: its level, and its system when that isn't SAYC.
  const a = systemA === "SAYC" ? levelA : `${levelA}-${systemA}`;
  const b = systemB === "SAYC" ? levelB : `${levelB}-${systemB}`;
  const count = Math.min(args.num("boards", cache.deals.length), cache.deals.length);
  const started = Date.now();
  const engine = await epbotFromDisk();
  const cards = { a: levelCard(levelA, systemA), b: levelCard(levelB, systemB) };
  const boards = cache.deals.slice(0, count).map((d, i) => bidBoard(engine, d, cache.tables[i]!, cards));
  console.log(`Bid ${count} boards at two tables in ${Math.round((Date.now() - started) / 1000)} s.`);

  const play = !args.flags.has("dd-only");
  if (play) {
    // Every table with a contract, once: a board bid the same way, read the same way, plays the same way.
    const jobs: PlayJob["play"][] = [];
    const key = (bd: MatchBoard, t: MatchBoard["t1"]) => `${bd.id}|${t.auction}|${JSON.stringify(t.reading)}`;
    const index = new Map<string, number>();
    for (const bd of boards) {
      for (const t of [bd.t1, bd.t2]) {
        if (t.declarer === null || index.has(key(bd, t))) continue;
        index.set(key(bd, t), jobs.length);
        jobs.push({ n: jobs.length, board: { dealer: bd.dealer, vul: bd.vul, pbn: bd.pbn }, auction: t.auction, reading: t.reading });
      }
    }
    const tricks = await inWorkers<PlayJob, { n: number; tricks: number | null }>(
      jobs.map((p) => ({ play: p })),
      args.num("threads", availableParallelism() - 2),
      "contracts played",
    );
    const took = new Map(tricks.map((t) => [t.n, t.tricks]));
    for (const bd of boards) {
      for (const t of [bd.t1, bd.t2]) {
        if (t.declarer === null) continue;
        t.tricks = took.get(index.get(key(bd, t))!) ?? null;
        t.played = playedScore(bd, t.auction, t.tricks);
      }
    }
  }
  const now = new Date();
  const result: MatchRunFile = {
    id: `match-${set}-${a}-${b}-${stamp(now)}`,
    set,
    a,
    b,
    commit: git("rev-parse", "--short", "HEAD") || "unknown",
    dirty: git("status", "--porcelain", "--", ":/", ":(exclude,top)frontend/bench").length > 0,
    createdAt: now.toISOString(),
    ms: Date.now() - started,
    played: play,
    boards,
  };
  writeJson(runPath(result.id), result, true);
  console.log(matchSummary(result, args.num("top", 10)));
  console.log(`Saved as ${result.id} (${Math.round(result.ms / 1000)} s).`);
}

function levelOf(name: string): Level {
  if (!(LEVELS as readonly string[]).includes(name)) throw new Error(`No level called "${name}". Levels: ${LEVELS.join(", ")}`);
  return name as Level;
}

/**
 * Each switch a card can turn off (conventions.ts), and standard Blackwood, checked one at a time: a
 * card with just that change against Advanced, two tables, double dummy. How many boards it changes,
 * what it costs, and its worst boards, to read for odd auctions before the switch is offered.
 */
async function sweep(set: string, args: Args) {
  const cache = await weakBuild(set, args);
  const count = Math.min(args.num("boards", 500), cache.deals.length);
  const system = (args.str("system") ?? "SAYC") as "SAYC" | "21GF";
  const base = levelCard("advanced", system);
  const engine = await epbotFromDisk();
  const started = Date.now();
  const deals = cache.deals.slice(0, count);
  // Advanced against itself: both tables bid the same.
  const plain = deals.map((d, i) => bidTable(engine, d, cache.tables[i]!, base).auction);
  // --only "Namyats,DOPI": just those switches (by id), without the levels.
  const only = args.str("only")?.split(",").map((x) => x.trim());
  const unknown = only?.filter((id) => !SWITCHES.some((s) => s.id === id)) ?? [];
  if (unknown.length) throw new Error(`--only: no switch called ${unknown.join(", ")}. Switches: ${SWITCHES.map((s) => s.id).join(", ")}`);
  const variants: { name: string; card: SystemSettings }[] = only
    ? SWITCHES.filter((s) => only.includes(s.id)).map((s) => ({ name: `${s.names.join(" + ")} off`, card: { ...base, conventions: { [s.id]: false } } }))
    : [
    ...SWITCHES.map((s) => ({ name: `${s.names.join(" + ")} off`, card: { ...base, conventions: { [s.id]: false } } })),
    { name: "Standard Blackwood", card: { ...base, blackwood: "standard" as const } },
    { name: "Basic (whole level)", card: levelCard("basic", system) },
    { name: "Intermediate (whole level)", card: levelCard("intermediate", system) },
  ];
  const rows: { name: string; changed: number; imps: number; ci: [number, number]; worst: MatchBoard[] }[] = [];
  for (const v of variants) {
    const boards = deals.map((d, i) => bidBoard(engine, d, cache.tables[i]!, { a: v.card, b: base }));
    const changed = boards.filter((b, i) => b.t1.auction !== plain[i] || b.t2.auction !== plain[i]);
    const imps = boards.map((b) => boardImps(b, "dd"));
    rows.push({
      name: v.name,
      changed: changed.length,
      imps: imps.reduce((a, b) => a + b, 0) / boards.length,
      ci: bootstrapCi(imps),
      worst: [...changed].sort((x, y) => boardImps(x, "dd") - boardImps(y, "dd")).slice(0, 3),
    });
    process.stdout.write(`\r  ${rows.length} of ${variants.length} checked, ${Math.round((Date.now() - started) / 1000)} s   `);
  }
  process.stdout.write("\n");
  const now = new Date();
  const id = `sweep-${set}-${system}-${stamp(now)}`;
  writeJson(runPath(id), { id, set, system, boards: count, createdAt: now.toISOString(), commit: git("rev-parse", "--short", "HEAD") || "unknown", rows }, true);
  const f = (n: number) => (n >= 0 ? "+" : "−") + Math.abs(n).toFixed(2);
  console.log(`Each change against Advanced (${system}), ${count} boards, double dummy: IMPs a board for the changed card`);
  for (const r of rows) console.log(`  ${r.name.padEnd(56)} ${String(r.changed).padStart(4)} boards changed  ${f(r.imps)} (${f(r.ci[0])} to ${f(r.ci[1])})`);
  console.log("\nWorst boards for each (the changed card's auctions first, North–South at table 1):");
  for (const r of rows) {
    for (const b of r.worst.slice(0, args.num("worst", 1))) {
      console.log(`  ${r.name}: board ${b.id}, ${boardImps(b, "dd")} IMPs\n    ${b.t1.auction} → ${b.t1.contract}\n    ${b.t2.auction} → ${b.t2.contract}`);
    }
  }
  console.log(`Saved as ${id} (${Math.round((Date.now() - started) / 1000)} s).`);
}

/** Jobs spread over worker threads (each with its own double-dummy solver); the answers in any order. */
async function inWorkers<J, R>(jobs: J[], threads: number, what: string): Promise<R[]> {
  if (jobs.length === 0) return [];
  const n = Math.max(1, Math.min(threads, jobs.length));
  const out: R[] = [];
  const started = Date.now();
  console.log(`Playing ${jobs.length} contracts on ${n} threads…`);
  await new Promise<void>((done, fail) => {
    let next = 0;
    const workers = Array.from({ length: n }, () => new Worker(new URL(import.meta.url)));
    const send = (w: Worker) => {
      if (next < jobs.length) w.postMessage(jobs[next++]!);
    };
    for (const w of workers) {
      w.on("error", fail);
      w.on("message", (m: R) => {
        out.push(m);
        if (out.length % 50 === 0 || out.length === jobs.length) {
          const secs = (Date.now() - started) / 1000;
          process.stdout.write(`\r  ${out.length} of ${jobs.length} ${what}, about ${Math.round((secs / out.length) * (jobs.length - out.length))} s to go   `);
        }
        if (out.length === jobs.length) {
          process.stdout.write("\n");
          void Promise.all(workers.map((x) => x.terminate())).then(() => done());
        } else send(w);
      });
      send(w);
    }
  });
  return out;
}

// ---- Entry point (last, so everything above is defined) ----------------------------------------

if (!isMainThread) {
  // A worker: solve every layout of each deal it's sent.
  const solver = new SyncSolver();
  parentPort!.on("message", async (job: LayoutJob | TableJob | PlayJob) => {
    if ("play" in job) {
      const { n, board, auction, reading } = job.play;
      parentPort!.postMessage({ n, tricks: await playOut(board, auction, reading, solver) });
      return;
    }
    if ("table" in job) {
      parentPort!.postMessage({ id: job.table.id, table: encodeTable(await solver.table(handsOf(job.table))) });
      return;
    }
    const { deal, def } = job;
    const layouts: string[] = [];
    for (const hands of ewLayouts(deal, def)) layouts.push(encodeTricks(await solver.table(hands)));
    parentPort!.postMessage({ id: deal.id, layouts } satisfies LayoutDone);
  });
} else {
  await main().catch((e: unknown) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  });
}
