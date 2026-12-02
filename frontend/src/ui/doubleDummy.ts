// A board's double dummy, for the result screen: the table of tricks and the optimal contract (par).
// From the game file where it has them; otherwise worked out on this device (DDS, in the worker
// pool), once per board, and kept for the visit so reopening the result costs nothing.

import { useEffect, useState } from "react";
import type { DoubleDummyTable, Par } from "../core/doubleDummy";
import type { Board } from "../providers/types";
import { doubleDummy } from "../services";

export interface BoardDoubleDummy {
  /** Tricks for every declarer in every strain; null if this device couldn't work them out. */
  tricks: DoubleDummyTable | null;
  /** The optimal contract; null if there's none to show. Its contracts can be empty (only the score known). */
  par: Par | null;
}

const done = new WeakMap<Board, Promise<BoardDoubleDummy>>();

async function work(board: Board): Promise<BoardDoubleDummy> {
  const source = board.doubleDummy;
  const tricks = source?.tricks ?? (doubleDummy ? await doubleDummy.table(board.hands).catch(() => null) : null);
  // The source's optimal contract when it names one (the Common Game's); otherwise DDS's, from the
  // table; failing that, the source's score alone.
  if (source?.par && source.par.contracts.length > 0) return { tricks, par: source.par };
  const solved = tricks && doubleDummy ? await doubleDummy.par(tricks, board.dealer, board.vul).catch(() => null) : null;
  return { tricks, par: solved ?? source?.par ?? null };
}

/** The board's double dummy once it's ready (null meanwhile, or with no board). */
export function useDoubleDummy(board: Board | null): BoardDoubleDummy | null {
  const [result, setResult] = useState<{ board: Board; dd: BoardDoubleDummy } | null>(null);
  useEffect(() => {
    if (!board) return;
    let cancelled = false;
    let p = done.get(board);
    if (!p) {
      p = work(board);
      done.set(board, p);
    }
    void p.then((dd) => !cancelled && setResult({ board, dd }));
    return () => {
      cancelled = true;
    };
  }, [board]);
  return board && result?.board === board ? result.dd : null;
}
