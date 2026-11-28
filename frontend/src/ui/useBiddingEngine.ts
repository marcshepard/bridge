// The bidding engine for a screen: null until it has loaded (the first time, a 2 MB download), and
// `failed` when it couldn't load (no connection, or a browser without WebAssembly).

import { useEffect, useState } from "react";
import type { BiddingEngine } from "../core/bidding/engine";
import { biddingEngine } from "../services";

let loaded: BiddingEngine | null = null;

export function useBiddingEngine(): { engine: BiddingEngine | null; failed: boolean } {
  const [engine, setEngine] = useState<BiddingEngine | null>(loaded);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (engine) return;
    let live = true;
    biddingEngine().then(
      (e) => {
        loaded = e;
        if (live) setEngine(e);
      },
      () => live && setFailed(true),
    );
    return () => {
      live = false;
    };
  }, [engine]);
  return { engine, failed };
}
