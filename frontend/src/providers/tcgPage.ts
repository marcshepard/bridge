// Importer: a saved Common Game results page (HTML) → our game file format.
//
// The Common Game's site sits behind bot protection, so players save the results page from their
// browser and upload it. See "Common Game results page" in docs/DESIGN.md for what the page holds.
// What we read, per board (the page has one `<div id="board_N">` block per board):
//
//   <h2> Board 1 (10/22/26)</h2>                                     board number and date
//   #board_setup_dealer "N Deals", #board_setup_vul "N-S Vul"        dealer and vulnerability
//   #board_N_setup_north|east|south|west: one <div> per suit         the hands ("-" for a void)
//   #stats_N table rows: N/S result | # of pairs | PCT | MP%        the field, as scores only
//   #board_N_setup_dda "... Optimal Contract +100: EW 3♣×−1"       par (N/S's point of view) and
//                                                                   its contracts ("; " between)
//   #mm_N_ paragraphs (class bccmtfinal)                            expert commentary, when present
//
// The page gives each N/S score and how many tables got it, but not the contracts, so the field is
// made of score-only results. The "Top 50" tables (player names, clubs, emails) are ignored.
//
// Parsed with regular expressions rather than the DOM so it runs (and is tested) anywhere.

import { SEATS, type Seat } from "../core/types";
import { parseVulnerability, type BoardFileV1, type FieldResultFileV1, type GameFileV1 } from "./gameFile";

/** True if the text looks like a saved Common Game results page. */
export function looksLikeTcgPage(text: string): boolean {
  return text.includes('id="board_setup_dealer"') && /id="board_\d+_setup_north"/.test(text);
}

/** Where the Common Game keeps a day's results ("2026-10-16" → …/Results/20261016Rank.html): opened by the player, never fetched by us. */
export function tcgResultsUrl(isoDate: string): string {
  return `https://thecommongame.com/Results/${isoDate.replace(/-/g, "")}Rank.html`;
}

/** The latest day to offer: two days back, so it's never a game that's still being played somewhere. */
export function latestTcgDate(now: Date): string {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 2);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

const SEAT_IDS: Record<Seat, string> = { N: "north", E: "east", S: "south", W: "west" };
const SUIT_ORDER = ["spade", "heart", "diamond", "club"] as const;

/** Plain text from an HTML fragment: tags removed, common entities decoded, spaces collapsed. */
function textOf(html: string): string {
  return html
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCharCode(Number(n)))
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}

/** "−50" (the page uses a real minus sign in places) → -50. */
function numberOf(text: string): number {
  return Number(textOf(text).replace(/−/g, "-"));
}

/** "2026-10-22" → "10/22/26": short, so the game's title fits on a phone, and the Common Game's own style. */
function formatDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return `${m}/${d}/${String(y).slice(-2)}`;
}

function readHand(block: string, board: number, seat: Seat): string {
  const cell = new RegExp(`id="board_${board}_setup_${SEAT_IDS[seat]}"[^>]*>([\\s\\S]*?)</td>`).exec(block);
  if (!cell) throw new Error(`Board ${board}: no hand for ${seat}`);
  const suits: Record<string, string> = {};
  for (const m of cell[1]!.matchAll(/<span class="(spade|heart|diamond|club)"><\/span>([^<]*)/g)) {
    const ranks = m[2]!.trim().toUpperCase();
    suits[m[1]!] = ranks === "-" || ranks === "—" ? "" : ranks.replace(/10/g, "T").replace(/\s+/g, "");
  }
  return SUIT_ORDER.map((s) => suits[s] ?? "").join(".");
}

/**
 * The results distribution: one score-only field line per N/S score. A row that doesn't read as
 * numbers is passed on as-is; parseGameFile then skips it with a warning, as for any source.
 */
function readField(block: string, board: number): FieldResultFileV1[] {
  const start = block.indexOf(`id="stats_${board}"`);
  if (start === -1) return [];
  const end = block.indexOf('class="span6"', start);
  const stats = block.slice(start, end === -1 ? undefined : end);
  // Data rows only: the header rows use <th>, so they don't match.
  return [...stats.matchAll(/<tr>\s*<td[^>]*>([\s\S]*?)<\/td>\s*<td[^>]*>([\s\S]*?)<\/td>/g)].map((m) => ({
    nsScore: numberOf(m[1]!),
    count: numberOf(m[2]!),
  }));
}

type ParFile = NonNullable<NonNullable<BoardFileV1["doubleDummy"]>["par"]>;
type ParContractFile = NonNullable<ParFile["contracts"]>[number];

const PAGE_STRAINS: Record<string, string> = { N: "NT", "♠": "S", "♥": "H", "♦": "D", "♣": "C" };

/**
 * One optimal contract as the page writes it: who ("NS", "EW", or one seat), the contract (× for
 * doubled), and how it goes: "EW 3♣×−1", "NS 1N+1", "S 6N=".
 */
function readParContract(text: string): ParContractFile | null {
  const m = /^(NS|EW|[NESW])\s+([1-7])(N|♠|♥|♦|♣)(××|×)?(=|\+\d+|[−-]\d+)$/.exec(text.trim());
  if (!m) return null;
  const level = Number(m[2]);
  const diff = m[5] === "=" ? 0 : Number(m[5]!.replace("−", "-"));
  const doubling = m[4] === "××" ? "XX" : m[4] === "×" ? "X" : "";
  return { contract: `${level}${PAGE_STRAINS[m[3]!]}${doubling}`, declarer: m[1]!, tricks: level + 6 + diff };
}

function readPar(block: string, board: number): ParFile | null {
  const m = new RegExp(`id="board_${board}_setup_dda"[^>]*>([\\s\\S]*?)</div>`).exec(block);
  if (!m) return null;
  const par = /Optimal Contract\s*([+\-−]?\d+)\s*:?(.*)$/.exec(textOf(m[1]!));
  if (!par) return null;
  // A contract written some other way is left out; the score still stands.
  const contracts = par[2]!.split(";").map(readParContract).filter((c) => c !== null);
  return { nsScore: numberOf(par[1]!), contracts };
}

function readCommentary(block: string, board: number): string | undefined {
  const start = block.indexOf(`id="mm_${board}_`);
  if (start === -1) return undefined;
  const end = block.indexOf("</div>", start);
  const html = block.slice(start, end === -1 ? undefined : end);
  const paragraphs = [...html.matchAll(/<p class="bccmtfinal"[^>]*>([\s\S]*?)<\/p>/g)]
    .map((m) => textOf(m[1]!))
    .filter(Boolean);
  return paragraphs.length ? paragraphs.join("\n\n") : undefined;
}

/** Convert a saved Common Game results page into our game file format. */
export function tcgPageToGameFile(html: string, fileName: string): GameFileV1 {
  const starts = [...html.matchAll(/<div id="board_(\d+)"[^>]*>/g)];
  if (starts.length === 0) throw new Error("No boards found on this page. Is it a Common Game results page?");

  const boards: BoardFileV1[] = [];
  let date: string | undefined;

  starts.forEach((m, i) => {
    const number = Number(m[1]);
    const block = html.slice(m.index, starts[i + 1]?.index ?? html.length);

    const heading = /<h2>\s*Board\s+\d+\s*\((\d{1,2})\/(\d{1,2})\/(\d{2,4})\)/.exec(block);
    if (heading && !date) {
      const [, mm, dd, yy] = heading;
      const year = yy!.length === 2 ? `20${yy}` : yy!;
      date = `${year}-${mm!.padStart(2, "0")}-${dd!.padStart(2, "0")}`;
    }

    const dealer = /id="board_setup_dealer">\s*([NESW])\s+Deals/.exec(block)?.[1];
    const vulText = /id="board_setup_vul">\s*([^<]*?)\s*Vul\s*</.exec(block)?.[1];
    if (!dealer || vulText === undefined) throw new Error(`Board ${number}: dealer or vulnerability not found`);

    const hands: Record<string, string> = {};
    for (const seat of SEATS) hands[seat] = readHand(block, number, seat);

    const board: BoardFileV1 = {
      number,
      dealer,
      vul: parseVulnerability(vulText),
      hands,
      field: readField(block, number),
    };
    const par = readPar(block, number);
    if (par !== null) board.doubleDummy = { par };
    const commentary = readCommentary(block, number);
    if (commentary) board.commentary = commentary;
    boards.push(board);
  });

  // Which field this copy of the page shows. The regular archive's heading is just "Top 50 Ranking"
  // (everyone): no label, as the Common Game itself doesn't name it. The 299er archive's is
  // "299ers Top 50 Ranking" (newer players only), labelled "299er" the way players say it.
  const heading = /<h2>\s*([^<]*?)\s*Top 50 Ranking\s*<\/h2>/.exec(html)?.[1]?.trim();
  const fieldName = heading ? heading.replace(/s$/, "") : undefined;
  const when = date ? formatDate(date) : fileName.replace(/\.[^.]+$/, "");

  return {
    schemaVersion: 1,
    id: `tcg-${date ?? "unknown"}${fieldName ? `-${fieldName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}` : ""}`,
    title: `The Common Game ${when}${fieldName ? ` (${fieldName})` : ""}`,
    ...(date ? { date } : {}),
    source: {
      name: "The Common Game",
      url: "https://www.thecommongame.com",
      attribution: `Results from The Common Game, imported from ${fileName}`,
    },
    boards: boards.sort((a, b) => a.number - b.number),
  };
}
