// Whether bot hints show ("✓ The bot would bid this too", "✓ The bot would play this too"): always
// in practice (you and three bots), never in a game with other people, where a hint would be an
// unfair edge. No setting: App works it out from who's at the table. The bidding and play screens
// read it from here.

import { createContext, useContext } from "react";

export const BotHintsContext = createContext(false);

export function useBotHints(): boolean {
  return useContext(BotHintsContext);
}
