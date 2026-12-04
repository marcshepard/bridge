// All SQL lives here. Routes call these functions; nothing else touches D1 directly.

import type { Seat } from "../../frontend/src/core/types";
import type { CallDto, ClaimDto, EventStatus, GameMode, PlayDto, ResultDto, SeatRequestDto } from "./api-types";

export interface EventRow {
  code: string;
  title: string;
  game_json: string;
  start_board: number;
  status: EventStatus;
  mode: GameMode;
  /** NULL until the owner first moves the table on: the start board. */
  current_board: number | null;
  /** Read as `mode: "bidding"` (bidding practice); see migration 0009. Not set when inserting. */
  bidding_only?: number;
  /** The game the owner continued this one in, with new partners (migration 0011). Not set when inserting. */
  continued_in?: string | null;
  created_at: string;
  expires_at: string;
}

export interface PlayerRow {
  player_id: string;
  slot: number;
  name: string;
  is_creator: number;
  is_bot: number;
  no_app: number;
  seat: Seat | null;
  /** Their bidding system as JSON (see migration 0010); null for SAYC as it comes. */
  system_json: string | null;
}

interface ResultRow {
  board: number;
  contract: string;
  declarer: Seat | null;
  tricks: number | null;
  entered_by: number;
  updated_at: string;
  on_devices: number;
}

const toResult = (r: ResultRow): ResultDto => ({
  board: r.board,
  contract: r.contract,
  declarer: r.declarer,
  tricks: r.tricks,
  enteredBy: r.entered_by,
  updatedAt: r.updated_at,
  onDevices: r.on_devices === 1,
});

/** Live (not expired) event, or null. A bidding-only game is stored as 'devices' plus a flag. */
export async function getEvent(db: D1Database, code: string, now: string): Promise<EventRow | null> {
  const row = await db.prepare("SELECT * FROM events WHERE code = ? AND expires_at > ?").bind(code, now).first<EventRow>();
  return row && row.bidding_only === 1 ? { ...row, mode: "bidding" } : row;
}

export async function insertEvent(db: D1Database, e: EventRow, creator: PlayerRow, joinedAt: string) {
  await db.batch([
    db
      .prepare(
        "INSERT INTO events (code, title, game_json, start_board, status, mode, bidding_only, current_board, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
      )
      .bind(
        e.code,
        e.title,
        e.game_json,
        e.start_board,
        e.status,
        e.mode === "bidding" ? "devices" : e.mode,
        e.mode === "bidding" ? 1 : 0,
        e.current_board,
        e.created_at,
        e.expires_at,
      ),
    insertPlayerStmt(db, e.code, creator, joinedAt),
  ]);
}

function insertPlayerStmt(db: D1Database, code: string, p: PlayerRow, joinedAt: string) {
  return db
    .prepare(
      "INSERT INTO players (event_code, player_id, slot, name, is_creator, is_bot, no_app, seat, system_json, joined_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(code, p.player_id, p.slot, p.name, p.is_creator, p.is_bot, p.no_app, p.seat, p.system_json, joinedAt);
}

export async function insertPlayer(db: D1Database, code: string, p: PlayerRow, joinedAt: string) {
  await insertPlayerStmt(db, code, p, joinedAt).run();
}

export async function getPlayers(db: D1Database, code: string): Promise<PlayerRow[]> {
  const { results } = await db
    .prepare("SELECT player_id, slot, name, is_creator, is_bot, no_app, seat, system_json FROM players WHERE event_code = ? ORDER BY slot")
    .bind(code)
    .all<PlayerRow>();
  return results;
}

export async function deletePlayer(db: D1Database, code: string, playerId: string) {
  await db.prepare("DELETE FROM players WHERE event_code = ? AND player_id = ?").bind(code, playerId).run();
}

export async function setSeatsAndStart(db: D1Database, code: string, seats: Map<number, Seat>) {
  const results = await db.batch([
    ...[...seats].map(([slot, seat]) =>
      db.prepare(
        `UPDATE players SET seat = ? WHERE event_code = ? AND slot = ?
         AND EXISTS (SELECT 1 FROM events WHERE code = ? AND status = 'lobby')`,
      ).bind(seat, code, slot, code),
    ),
    db.prepare("UPDATE events SET status = 'playing' WHERE code = ? AND status = 'lobby'").bind(code),
  ]);
  return results.at(-1)?.meta.changes === 1;
}

/** The owner moves the table to a board. */
export async function setCurrentBoard(db: D1Database, code: string, board: number) {
  await db.prepare("UPDATE events SET current_board = ? WHERE code = ?").bind(board, code).run();
}

/**
 * Ends a game in play as continued in `next` (new partners). False when it wasn't in play or was
 * already continued: someone got there first.
 */
export async function continueEvent(db: D1Database, code: string, next: string): Promise<boolean> {
  const r = await db
    .prepare("UPDATE events SET status = 'ended', continued_in = ? WHERE code = ? AND status = 'playing' AND continued_in IS NULL")
    .bind(next, code)
    .run();
  return r.meta.changes === 1;
}

export async function setStatus(db: D1Database, code: string, status: EventStatus) {
  await db.prepare("UPDATE events SET status = ? WHERE code = ?").bind(status, code).run();
}

/**
 * Record the skip and move the table together. A scored board or stale request changes neither.
 * A board being bid or played on the devices stops there: its calls, cards and claim go.
 */
export async function skipBoard(
  db: D1Database, code: string, board: number, next: number, slot: number, updatedAt: string,
): Promise<ResultDto | null> {
  // Only once the board is marked skipped (by this request): a stale one leaves play alone.
  const skippedOnly = `AND EXISTS (SELECT 1 FROM results WHERE event_code = ? AND board = ? AND contract = 'SKIP')`;
  const [marked] = await db.batch([
    db.prepare(
      `INSERT INTO results (event_code, table_no, board, contract, declarer, tricks, entered_by, updated_at)
       SELECT code, 1, ?, 'SKIP', NULL, NULL, ?, ? FROM events
       WHERE code = ? AND status = 'playing' AND COALESCE(current_board, start_board) = ?
       ON CONFLICT (event_code, table_no, board) DO UPDATE SET
         contract = excluded.contract, declarer = NULL, entered_by = excluded.entered_by,
         updated_at = excluded.updated_at, on_devices = 0
       WHERE tricks IS NULL AND contract <> 'SKIP'`,
    ).bind(board, slot, updatedAt, code, board),
    db.prepare("UPDATE events SET current_board = ? WHERE code = ? AND changes() = 1").bind(next, code),
    db.prepare(`DELETE FROM plays WHERE event_code = ? AND board = ? ${skippedOnly}`).bind(code, board, code, board),
    db.prepare(`DELETE FROM claims WHERE event_code = ? AND board = ? ${skippedOnly}`).bind(code, board, code, board),
    db.prepare(`DELETE FROM calls WHERE event_code = ? AND board = ? ${skippedOnly}`).bind(code, board, code, board),
  ]);
  return marked?.meta.changes
    ? { board, contract: "SKIP", declarer: null, tricks: null, enteredBy: slot, updatedAt, onDevices: false }
    : null;
}

/** Saves a result. `onDevices` isn't changed here: see `setOnDevices`. */
export async function upsertResult(db: D1Database, code: string, r: Omit<ResultDto, "onDevices">) {
  const saved = await db
    .prepare(
      `INSERT INTO results (event_code, table_no, board, contract, declarer, tricks, entered_by, updated_at)
       VALUES (?, 1, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (event_code, table_no, board) DO UPDATE SET
         contract = excluded.contract, declarer = excluded.declarer, tricks = excluded.tricks,
         entered_by = excluded.entered_by, updated_at = excluded.updated_at
       WHERE contract <> 'SKIP'`,
    )
    .bind(code, r.board, r.contract, r.declarer, r.tricks, r.enteredBy, r.updatedAt)
    .run();
  return saved.meta.changes === 1;
}

export async function getResult(db: D1Database, code: string, board: number): Promise<ResultDto | null> {
  const row = await db
    .prepare("SELECT * FROM results WHERE event_code = ? AND board = ?")
    .bind(code, board)
    .first<ResultRow>();
  return row ? toResult(row) : null;
}

/**
 * Starts (or stops) playing a board's cards on the devices. Either way it starts from no cards
 * played and no claim, and `updated_at` moves on so a device catching up with `results?since=` hears of it.
 */
export async function setOnDevices(db: D1Database, code: string, board: number, on: boolean, updatedAt: string) {
  await db.batch([
    db.prepare("DELETE FROM plays WHERE event_code = ? AND board = ?").bind(code, board),
    db.prepare("DELETE FROM claims WHERE event_code = ? AND board = ?").bind(code, board),
    db.prepare("DELETE FROM calls WHERE event_code = ? AND board = ?").bind(code, board),
    db
      .prepare("UPDATE results SET on_devices = ?, updated_at = ? WHERE event_code = ? AND board = ? AND contract <> 'SKIP'")
      .bind(on ? 1 : 0, updatedAt, code, board),
  ]);
}

/**
 * Starts a board online from its auction: a result row with no contract yet (`contract` empty),
 * marked as played on the devices, and no calls, cards or claim left from before.
 */
export async function startAuction(db: D1Database, code: string, board: number, enteredBy: number, updatedAt: string) {
  await db.batch([
    db.prepare("DELETE FROM plays WHERE event_code = ? AND board = ?").bind(code, board),
    db.prepare("DELETE FROM claims WHERE event_code = ? AND board = ?").bind(code, board),
    db.prepare("DELETE FROM calls WHERE event_code = ? AND board = ?").bind(code, board),
    db
      .prepare(
        `INSERT INTO results (event_code, table_no, board, contract, declarer, tricks, entered_by, updated_at, on_devices)
         VALUES (?, 1, ?, '', NULL, NULL, ?, ?, 1)
         ON CONFLICT (event_code, table_no, board) DO UPDATE SET
           contract = '', declarer = NULL, tricks = NULL, entered_by = excluded.entered_by,
           updated_at = excluded.updated_at, on_devices = 1
         WHERE contract <> 'SKIP'`,
      )
      .bind(code, board, enteredBy, updatedAt),
  ]);
}

// ---- Bidding ------------------------------------------------------------------------------------

interface CallRow {
  board: number;
  seq: number;
  seat: Seat;
  call: string;
}

const toCallDto = (r: CallRow): CallDto => ({ board: r.board, seq: r.seq, seat: r.seat, call: r.call });

/** A board's calls so far, in order. */
export async function getCalls(db: D1Database, code: string, board: number): Promise<CallDto[]> {
  const { results } = await db
    .prepare("SELECT board, seq, seat, call FROM calls WHERE event_code = ? AND board = ? ORDER BY seq")
    .bind(code, board)
    .all<CallRow>();
  return results.map(toCallDto);
}

/**
 * Every auction bid on the devices, on every board: the one being bid or played, and finished ones
 * (for the bidding review). Starting a board's auction again deletes its old calls.
 */
export async function getAllCalls(db: D1Database, code: string): Promise<CallDto[]> {
  const { results } = await db
    .prepare("SELECT board, seq, seat, call FROM calls WHERE event_code = ? ORDER BY board, seq")
    .bind(code)
    .all<CallRow>();
  return results.map(toCallDto);
}

/**
 * A bidding-only board whose contract can't be scored (no double dummy in the game file): it's done,
 * but not being played. Keeps its calls, for the review.
 */
export async function endWithoutPlay(db: D1Database, code: string, board: number, updatedAt: string) {
  await db.prepare("UPDATE results SET on_devices = 0, updated_at = ? WHERE event_code = ? AND board = ?").bind(updatedAt, code, board).run();
}

/** Records a call. False if that call number is already taken (someone else got there first). */
export async function insertCall(db: D1Database, code: string, k: CallDto, calledAt: string): Promise<boolean> {
  try {
    await db
      .prepare("INSERT INTO calls (event_code, table_no, board, seq, seat, call, called_at) VALUES (?, 1, ?, ?, ?, ?, ?)")
      .bind(code, k.board, k.seq, k.seat, k.call, calledAt)
      .run();
    return true;
  } catch (e) {
    if (String(e).includes("UNIQUE") || String(e).includes("PRIMARY KEY")) return false;
    throw e;
  }
}

// ---- Card play ----------------------------------------------------------------------------------

interface PlayRow {
  board: number;
  seq: number;
  seat: Seat;
  card: string;
}

const toPlay = (r: PlayRow): PlayDto => ({ board: r.board, seq: r.seq, seat: r.seat, card: r.card });

/** A board's cards so far, in order. */
export async function getPlays(db: D1Database, code: string, board: number): Promise<PlayDto[]> {
  const { results } = await db
    .prepare("SELECT board, seq, seat, card FROM plays WHERE event_code = ? AND board = ? ORDER BY seq")
    .bind(code, board)
    .all<PlayRow>();
  return results.map(toPlay);
}

/**
 * The cards played on every board played on the devices: the one being played, and finished ones
 * (for the play review). Starting a board again deletes its old cards.
 */
export async function getAllPlays(db: D1Database, code: string): Promise<PlayDto[]> {
  const { results } = await db
    .prepare("SELECT board, seq, seat, card FROM plays WHERE event_code = ? ORDER BY board, seq")
    .bind(code)
    .all<PlayRow>();
  return results.map(toPlay);
}

/** Records a card. False if that card number is already taken (someone else got there first). */
export async function insertPlay(db: D1Database, code: string, p: PlayDto, playedAt: string): Promise<boolean> {
  try {
    await db
      .prepare("INSERT INTO plays (event_code, table_no, board, seq, seat, card, played_at) VALUES (?, 1, ?, ?, ?, ?, ?)")
      .bind(code, p.board, p.seq, p.seat, p.card, playedAt)
      .run();
    return true;
  } catch (e) {
    if (String(e).includes("UNIQUE") || String(e).includes("PRIMARY KEY")) return false;
    throw e;
  }
}

// ---- Claims -------------------------------------------------------------------------------------

interface ClaimRow {
  board: number;
  seat: Seat;
  tricks: number;
  accepted_by: string;
}

const toClaim = (r: ClaimRow): ClaimDto => ({
  board: r.board,
  seat: r.seat,
  tricks: r.tricks,
  acceptedBy: [...r.accepted_by] as Seat[],
});

export async function getClaim(db: D1Database, code: string, board: number): Promise<ClaimDto | null> {
  const row = await db
    .prepare("SELECT board, seat, tricks, accepted_by FROM claims WHERE event_code = ? AND board = ?")
    .bind(code, board)
    .first<ClaimRow>();
  return row ? toClaim(row) : null;
}

/** Claims on every board being played on devices right now (not yet finished). */
export async function getLiveClaims(db: D1Database, code: string): Promise<ClaimDto[]> {
  const { results } = await db
    .prepare(
      `SELECT k.board, k.seat, k.tricks, k.accepted_by FROM claims k
       JOIN results r ON r.event_code = k.event_code AND r.table_no = k.table_no AND r.board = k.board
       WHERE k.event_code = ? AND r.on_devices = 1 AND r.tricks IS NULL
       ORDER BY k.board`,
    )
    .bind(code)
    .all<ClaimRow>();
  return results.map(toClaim);
}

export async function insertClaim(db: D1Database, code: string, k: ClaimDto, createdAt: string) {
  await db
    .prepare("INSERT INTO claims (event_code, table_no, board, seat, tricks, accepted_by, created_at) VALUES (?, 1, ?, ?, ?, '', ?)")
    .bind(code, k.board, k.seat, k.tricks, createdAt)
    .run();
}

export async function setClaimAccepted(db: D1Database, code: string, board: number, acceptedBy: Seat[]) {
  await db
    .prepare("UPDATE claims SET accepted_by = ? WHERE event_code = ? AND board = ?")
    .bind(acceptedBy.join(""), code, board)
    .run();
}

export async function deleteClaim(db: D1Database, code: string, board: number) {
  await db.prepare("DELETE FROM claims WHERE event_code = ? AND board = ?").bind(code, board).run();
}

/**
 * Results for the game, optionally only those changed at or after `since`. Inclusive on purpose:
 * re-sending a result the phone already has is harmless; missing one isn't.
 */
export async function getResults(db: D1Database, code: string, since?: string): Promise<ResultDto[]> {
  const { results } = since
    ? await db
        .prepare("SELECT * FROM results WHERE event_code = ? AND updated_at >= ? ORDER BY board")
        .bind(code, since)
        .all<ResultRow>()
    : await db.prepare("SELECT * FROM results WHERE event_code = ? ORDER BY board").bind(code).all<ResultRow>();
  return results.map(toResult);
}

// ---- Seat requests ------------------------------------------------------------------------------

export interface SeatRequestRow {
  id: string;
  slot: number;
  name: string;
  player_id: string;
  status: "pending" | "allowed" | "denied" | "cancelled";
  answered_by: number | null;
  created_at: string;
}

export const toSeatRequest = (r: SeatRequestRow): SeatRequestDto => ({
  id: r.id,
  slot: r.slot,
  name: r.name,
  createdAt: r.created_at,
});

export async function insertSeatRequest(db: D1Database, code: string, r: SeatRequestRow) {
  await db
    .prepare(
      "INSERT INTO seat_requests (id, event_code, slot, name, player_id, status, created_at) VALUES (?, ?, ?, ?, ?, 'pending', ?)",
    )
    .bind(r.id, code, r.slot, r.name, r.player_id, r.created_at)
    .run();
}

export async function getSeatRequest(db: D1Database, code: string, id: string): Promise<SeatRequestRow | null> {
  return db
    .prepare("SELECT * FROM seat_requests WHERE event_code = ? AND id = ?")
    .bind(code, id)
    .first<SeatRequestRow>();
}

/** Pending requests made after `since` (older ones have lapsed), oldest first. */
export async function getPendingSeatRequests(db: D1Database, code: string, since: string): Promise<SeatRequestRow[]> {
  const { results } = await db
    .prepare(
      "SELECT * FROM seat_requests WHERE event_code = ? AND status = 'pending' AND created_at > ? ORDER BY created_at",
    )
    .bind(code, since)
    .all<SeatRequestRow>();
  return results;
}

/**
 * Close a pending request. Returns false if it was no longer pending (someone else answered first),
 * so only one answer ever wins.
 */
export async function closeSeatRequest(
  db: D1Database,
  code: string,
  id: string,
  status: "allowed" | "denied" | "cancelled",
  answeredBy: number | null,
): Promise<boolean> {
  const res = await db
    .prepare("UPDATE seat_requests SET status = ?, answered_by = ? WHERE event_code = ? AND id = ? AND status = 'pending'")
    .bind(status, answeredBy, code, id)
    .run();
  return res.meta.changes > 0;
}

/**
 * The seat changes hands: the requester's key and name replace the old player's. Being the owner
 * goes with the seat; a bot's or a player without the app's seat now has someone on a device.
 */
export async function replacePlayer(db: D1Database, code: string, slot: number, playerId: string, name: string) {
  await db
    .prepare("UPDATE players SET player_id = ?, name = ?, is_bot = 0, no_app = 0 WHERE event_code = ? AND slot = ?")
    .bind(playerId, name, code, slot)
    .run();
}

/**
 * Delete every game whose `expires_at` has passed, with its players, results and seat requests.
 * Returns the deleted games' codes.
 */
export async function deleteExpiredEvents(db: D1Database, now: string): Promise<string[]> {
  const { results } = await db
    .prepare("SELECT code FROM events WHERE expires_at <= ?")
    .bind(now)
    .all<{ code: string }>();
  if (results.length === 0) return [];
  const expired = "SELECT code FROM events WHERE expires_at <= ?";
  await db.batch([
    db.prepare(`DELETE FROM seat_requests WHERE event_code IN (${expired})`).bind(now),
    db.prepare(`DELETE FROM claims WHERE event_code IN (${expired})`).bind(now),
    db.prepare(`DELETE FROM plays WHERE event_code IN (${expired})`).bind(now),
    db.prepare(`DELETE FROM results WHERE event_code IN (${expired})`).bind(now),
    db.prepare(`DELETE FROM players WHERE event_code IN (${expired})`).bind(now),
    db.prepare("DELETE FROM events WHERE expires_at <= ?").bind(now),
  ]);
  return results.map((r) => r.code);
}

export async function deleteEvent(db: D1Database, code: string) {
  await db.batch([
    db.prepare("DELETE FROM seat_requests WHERE event_code = ?").bind(code),
    db.prepare("DELETE FROM claims WHERE event_code = ?").bind(code),
    db.prepare("DELETE FROM plays WHERE event_code = ?").bind(code),
    db.prepare("DELETE FROM results WHERE event_code = ?").bind(code),
    db.prepare("DELETE FROM players WHERE event_code = ?").bind(code),
    db.prepare("DELETE FROM events WHERE code = ?").bind(code),
  ]);
}
