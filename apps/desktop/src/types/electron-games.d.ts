// apps/desktop/src/types/electron-games.d.ts

import type { GameLibrary, RunningGame } from "./games";

export {};

declare global {
  interface Window {
    games: {
      library: (force?: boolean) => Promise<GameLibrary>;
      running: () => Promise<RunningGame[]>;
    };
  }
}