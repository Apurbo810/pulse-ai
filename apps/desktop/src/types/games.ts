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


export interface PlaySession {
  gameId: string;
  name: string;
  startedAt: number;
  endedAt: number;
}

export interface ActiveGame {
  name: string;
  startedAt: number;
  lastSeen: number;
}

export interface GamesState {
  notes: Record<string, string>;
  sessions: PlaySession[]; // finished sessions
  active: Record<string, ActiveGame>; // games running now
}