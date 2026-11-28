// Trial: compare EPBot with our bots on the bids Marc reported by email.
//
//   node review.mjs parse <emails.txt> <boards.json>    the replay lines → boards for the EPBot tool
//   node review.mjs report <boards.json> <epbot.json>    print each reported call beside EPBot's
//
// <emails.txt> is the feedback emails pasted one after another. Each ends with its replay line
// ("For replay: ..."), which mail apps may wrap over several lines; the line before it, up to a
// blank line, is all replay line.

import { readFileSync, writeFileSync } from "node:fs";
import { callCode } from "../../frontend/src/core/auction";
import { handToString } from "../../frontend/src/core/deal";
import { SEATS } from "../../frontend/src/core/types";
import { parseReplayLine } from "../../frontend/src/providers/replayLine";

interface ReviewBoard {
  id: number;
  board: number;
  dealer: string;
  vul: string;
  pbn: string;
  calls: string[];
  reported: number;
  /** The email's first line ("I don't think the bot's 2♦ as East was right."). */
  complaint: string;
  /** What Marc wrote after "I would have bid:", if anything. */
  wouldBid: string;
  /** Our bot's call when the reported call was Marc's own (its suggestion); else empty. */
  botCall: string;
  /** The bot's reason for its call, from the email. */
  botReason: string;
  /** Settings either side had that aren't plain SAYC (EPBot gets plain SAYC regardless). */
  settings: string;
}

interface EpbotReview {
  id: number;
  /** EPBot's call at the reported point, given the real auction before it. */
  call: string;
  meaning: string;
  /** EPBot bidding the whole board, all four seats. */
  calls: string[];
  meanings: string[];
}

const [mode, a, b] = process.argv.slice(2);

if (mode === "parse" && a && b) {
  const text = readFileSync(a, "utf8").replace(/\r\n/g, "\n");
  const pieces = text.split(/For replay:/i);
  const out: ReviewBoard[] = [];
  for (let k = 1; k < pieces.length; k++) {
    const replay = pieces[k]!.split(/\n\s*\n/)[0]!;
    const email = pieces[k - 1]!.split(/\n\s*\n(?=\s*(I don't think|I bid))/i).at(-1) ?? "";
    const lines = email.split("\n").map((l) => l.trim());
    const start = lines.findIndex((l) => /^I (don't think|bid)/i.test(l));
    const body = start >= 0 ? lines.slice(start) : lines;
    const would = body.find((l) => /^I would have bid:/i.test(l));
    try {
      const r = parseReplayLine(replay);
      const pbn = "N:" + SEATS.map((s) => handToString(r.board.hands[s])).join(" ");
      const head = /NS=(\{.*?\}) EW=(\{.*?\})/.exec(replay.replace(/\s+/g, " "));
      out.push({
        id: out.length + 1,
        board: r.board.number,
        dealer: r.board.dealer,
        vul: r.board.vul,
        pbn,
        calls: r.calls.map(callCode),
        reported: r.reported,
        complaint: body[0] ?? "",
        // "I bid Pass as South. I don't think the bot's suggestion of 4♣ was right": Marc's own call.
        wouldBid: would ? would.replace(/^I would have bid:\s*/i, "") : (/^I bid (\S+) as/i.exec(body[0] ?? "")?.[1] ?? ""),
        botCall: /suggestion of (\S+) was/i.exec(body[0] ?? "")?.[1] ?? "",
        botReason: body.find((l) => /^(The bot|No rule)/.test(l)) ?? "",
        settings: head && (head[1] !== "{}" || head[2] !== "{}") ? `NS=${head[1]} EW=${head[2]}` : "",
      });
    } catch (e) {
      console.error(`Email ${k}: couldn't read its replay line: ${(e as Error).message}`);
    }
  }
  writeFileSync(b, JSON.stringify(out, null, 1));
  console.log(`${out.length} reported calls written to ${b}`);
} else if (mode === "report" && a && b) {
  const boards = JSON.parse(readFileSync(a, "utf8")) as ReviewBoard[];
  const epbot = new Map((JSON.parse(readFileSync(b, "utf8")) as EpbotReview[]).map((r) => [r.id, r]));
  let same = 0, wouldMatch = 0, wouldGiven = 0;
  for (const x of boards) {
    const e = epbot.get(x.id)!;
    const code = (s: string) => s.toUpperCase().replace(/\s/g, "").replace("♠", "S").replace("♥", "H").replace("♦", "D").replace("♣", "C").replace(/^P$/, "PASS").replace(/^(\d)N$/, "$1NT");
    const ours = x.botCall ? code(x.botCall) : x.calls[x.reported]!;
    const seat = SEATS[(SEATS.indexOf(x.dealer as never) + x.reported) % 4];
    const want = code(x.wouldBid);
    if (e.call === ours) same++;
    if (want) { wouldGiven++; if (want === e.call) wouldMatch++; }
    console.log(`\n#${x.id}  Board ${x.board} · dealer ${x.dealer} · ${x.vul}${x.settings ? ` · ${x.settings}` : ""}`);
    console.log(`  ${x.complaint}`);
    if (x.wouldBid) console.log(`  Marc would bid: ${x.wouldBid}`);
    console.log(`  Auction: ${x.calls.map((c, i) => (i === x.reported ? `[${c}]` : c)).join(" ")}`);
    console.log(`  ${x.botReason}`);
    if (x.botCall) console.log(`  Our bot's suggestion: ${x.botCall}`);
    console.log(`  EPBot as ${seat} at that point: ${e.call}${e.call === ours ? " (same as our bot)" : ""}${want && e.call === want ? " (Marc's call)" : ""}  — ${e.meaning || "no meaning given"}`);
    console.log(`  EPBot bidding the whole board: ${e.calls.join(" ")}`);
  }
  console.log(`\n${boards.length} reported calls. EPBot agreed with our bot ${same} times.` + (wouldGiven ? ` Where Marc's email named a better call (${wouldGiven}), EPBot bid it ${wouldMatch} times.` : ""));
} else {
  console.error("usage: node review.mjs parse <emails.txt> <boards.json> | report <boards.json> <epbot.json>");
  process.exit(1);
}
