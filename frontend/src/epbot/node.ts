// EPBot in Node (tests, the harness): the same WebAssembly the browser loads, from public/epbot.

import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { type EpbotEngine, loadEpbot } from "./engine";

let engine: Promise<EpbotEngine> | null = null;

/** EPBot, started once per process. */
export function epbotFromDisk(): Promise<EpbotEngine> {
  if (!engine) {
    // Next to this file in the source tree; from frontend/ when bundled (the harness runs there).
    const here = resolve(fileURLToPath(new URL(".", import.meta.url)), "../../public/epbot/_framework/dotnet.js");
    const path = existsSync(here) ? here : resolve(process.cwd(), "public/epbot/_framework/dotnet.js");
    engine = loadEpbot(pathToFileURL(path).href);
  }
  return engine;
}
