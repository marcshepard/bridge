// EPBot (Edward Piwowar's bidding engine, from https://github.com/EdwardPiwowar/BBA, redistributed
// with his permission) behind our BiddingEngine. The engine is .NET compiled to WebAssembly in
// public/epbot/_framework (built by scripts/epbot/build.sh from frontend/epbot/); its one export,
// Interop.Run(op, json), is wrapped here into typed, synchronous calls.
//
// Loading is the only asynchronous step: loadEpbot(url) downloads and starts the runtime once
// (about 2 MB compressed). services.ts loads it for the browser; tests and the harness load it
// from the files on disk.

import { type Call, callCode, parseCall } from "../core/auction";
import type { BiddingEngine, Deal, Estimate, ReadCall, ReviewedCall, Scoring, StrainEstimate, Systems } from "../core/bidding/engine";
import { type Shown, unknownHand } from "../core/bidding/model";
import { type SystemName, EPBOT_SYSTEM, epbotCard, systemFor } from "../core/bidding/system";
import { handToString } from "../core/deal";
import { type Hand, type Seat, SEATS } from "../core/types";

/** What EPBot says a hand has shown: points, suit lengths and stoppers, clubs to spades. */
interface RawShown {
  points: [number, number];
  min: [number, number, number, number];
  max: [number, number, number, number];
  /** Above 0: a stopper shown; below 0: denied. */
  stoppers?: [number, number, number, number];
}

/** How the bot weighed a call, for each strain, clubs to notrump (Interop.cs, Estimate). */
interface RawEstimate {
  points: number[];
  level: number[];
  more: number[];
  less: number[];
  score: number[];
}

interface RawCall {
  call: string;
  meaning: string;
  alert: boolean;
  shown: RawShown;
}

type Run = (op: string, json: string) => string;

/** EPBot's suit order (clubs first) against ours. */
const EPBOT_SUITS = ["C", "D", "H", "S"] as const;

/** A shown hand in our terms. EPBot's points include distribution, so they're "length" strength. */
export function toShown(raw: RawShown): Shown {
  const s = unknownHand();
  EPBOT_SUITS.forEach((suit, i) => {
    s.len[suit] = [Math.max(0, raw.min[i]!), Math.min(13, raw.max[i]!)];
  });
  const [lo, hi] = raw.points;
  // EPBot leaves a hand it knows nothing about at 0–0 (or with the top at 37 or more).
  if (hi > 0 && lo <= hi && (lo > 0 || hi < 37)) s.strength = [{ kind: "length", range: [Math.max(0, lo), Math.min(37, hi)] }];
  const stoppers: NonNullable<Shown["stoppers"]> = {};
  EPBOT_SUITS.forEach((suit, i) => {
    const v = raw.stoppers?.[i] ?? 0;
    if (v !== 0) stoppers[suit] = v > 0 ? "shown" : "denied";
  });
  if (Object.keys(stoppers).length) s.stoppers = stoppers;
  return s;
}

/** The bot's estimate in our terms, by strain. */
export function toEstimate(raw: RawEstimate): Estimate {
  const one = (i: number): StrainEstimate => {
    const levels = [raw.level[i]!, raw.more[i]!, raw.less[i]!];
    return { points: raw.points[i]!, likely: raw.level[i]!, levels: [Math.min(...levels), Math.max(...levels)], score: raw.score[i]! };
  };
  return { C: one(0), D: one(1), H: one(2), S: one(3), NT: one(4) };
}

const SYMBOLS: Record<string, string> = { S: "♠", H: "♥", D: "♦", C: "♣" };

/** EPBot writes suits as "!S" ("5+ !S"); ours are symbols ("5+ ♠"). */
export function meaningWords(m: string): string {
  return m.replace(/!([SHDC])/g, (_, s: string) => SYMBOLS[s]!).trim();
}

export class EpbotEngine implements BiddingEngine {
  constructor(private readonly run: Run) {}

  private call<T>(op: string, request: unknown): T {
    const reply = JSON.parse(this.run(op, JSON.stringify(request))) as { ok?: T; error?: string };
    if (reply.error !== undefined) throw new Error(`EPBot ${op}: ${reply.error}`);
    return reply.ok as T;
  }

  private request(deal: Deal, calls: Call[], systems: Systems, scoring: Scoring = "imps") {
    return {
      dealer: deal.dealer,
      vul: deal.vul,
      calls: calls.map(callCode),
      ns: epbotCard(systemFor(systems, "N")),
      ew: epbotCard(systemFor(systems, "E")),
      scoring,
    };
  }

  private readCall(raw: RawCall, seat: Seat): ReadCall {
    const call = parseCall(raw.call);
    if (!call) throw new Error(`EPBot made a call we can't read: ${raw.call}`);
    return { seat, call, meaning: meaningWords(raw.meaning), alert: raw.alert, shown: toShown(raw.shown) };
  }

  bid(hand: Hand, seat: Seat, deal: Deal, calls: Call[], systems: Systems, scoring?: Scoring): ReadCall {
    const raw = this.call<RawCall>("bid", { ...this.request(deal, calls, systems, scoring), seat, hand: handToString(hand) });
    return this.readCall(raw, seat);
  }

  read(hand: Hand, seat: Seat, deal: Deal, calls: Call[], systems: Systems) {
    const raw = this.call<{ calls: RawCall[]; shown: RawShown[] }>("read", { ...this.request(deal, calls, systems), seat, hand: handToString(hand) });
    return {
      calls: raw.calls.map((c, i) => this.readCall(c, seatOf(deal.dealer, i))),
      shown: bySeat(raw.shown),
    };
  }

  review(hands: Record<Seat, Hand>, deal: Deal, calls: Call[], systems: Systems, scoring?: Scoring): ReviewedCall[] {
    const raw = this.call<{ made: RawCall; before: RawShown[]; bot: RawCall; estimate?: RawEstimate }[]>("review", {
      ...this.request(deal, calls, systems, scoring),
      hands: SEATS.map((s) => handToString(hands[s])),
    });
    return raw.map((r, i) => {
      const seat = seatOf(deal.dealer, i);
      const made = this.readCall(r.made, seat);
      const bot = this.readCall(r.bot, seat);
      return {
        seat,
        call: made.call,
        made,
        shownBefore: bySeat(r.before),
        bot,
        agrees: callCode(bot.call) === callCode(made.call),
        ...(r.estimate && { estimate: toEstimate(r.estimate) }),
      };
    });
  }

  conventions(system: SystemName): { name: string; on: boolean }[] {
    return this.call("conventions", { system: EPBOT_SYSTEM[system] });
  }
}

const seatOf = (dealer: Seat, i: number): Seat => SEATS[(SEATS.indexOf(dealer) + i) % 4]!;
const bySeat = (raw: RawShown[]): Record<Seat, Shown> => ({ N: toShown(raw[0]!), E: toShown(raw[1]!), S: toShown(raw[2]!), W: toShown(raw[3]!) });

interface DotnetModule {
  dotnet: {
    create(): Promise<{
      getConfig(): { mainAssemblyName?: string };
      getAssemblyExports(name: string): Promise<{ Interop: { Run: Run } }>;
    }>;
  };
}

/**
 * Starts EPBot from its runtime's `dotnet.js` (a URL: the site's /epbot/_framework/dotnet.js in the
 * browser, a file: URL in Node).
 */
export async function loadEpbot(dotnetJsUrl: string): Promise<EpbotEngine> {
  const { dotnet } = (await import(/* @vite-ignore */ dotnetJsUrl)) as DotnetModule;
  const runtime = await dotnet.create();
  const exports = await runtime.getAssemblyExports(runtime.getConfig().mainAssemblyName ?? "EpbotWeb");
  return new EpbotEngine((op, json) => exports.Interop.Run(op, json));
}
