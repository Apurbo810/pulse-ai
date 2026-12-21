// apps/desktop/src/types/electron-games.d.ts

import type { GameLibrary, GamesState, RunningGame } from "./games";

export {};

declare global {
  interface Window {
    games: {
      library: (force?: boolean) => Promise<GameLibrary>;
      running: () => Promise<RunningGame[]>;
      state: () => Promise<GamesState>;
      refresh: () => Promise<GamesState>;
      setNote: (gameId: string, text: string) => Promise<void>;
    };
  }
}