// apps/desktop/src/types/games.ts

export type GameSource = "steam" | "epic";

export interface Game {
  id: string; // "steam:730", "epic:Sugar"
  name: string;
  source: GameSource;
  installDir: string;
  appId?: string;
  sizeBytes?: number;
}

export interface GameLibrary {
  scannedAt: number;
  games: Game[];
  sources: {
    steam: { found: boolean; libraries: number };
    epic: { found: boolean };
  };
}

export interface RunningGame {
  game: Game;
  mainProcess: string;
  mainPid: number;
  pids: number[];
  memoryMB: number;
}