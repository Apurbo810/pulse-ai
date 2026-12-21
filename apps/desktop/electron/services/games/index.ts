// apps/desktop/electron/services/games/index.ts

import { app, ipcMain } from "electron";
import path from "node:path";
import si from "systeminformation";

import type { GameLibrary, RunningGame } from "../../../src/types/games";
import { findRunningGames } from "./detect";
import { scanLibrary } from "./library";
import { JsonGamesStore } from "./stateStore";
import { GameTracker } from "./tracker";

const CACHE_MS = 10 * 60_000;
const TRACKER_START_DELAY_MS = 10_000; // keep app start-up light

export function createGames() {
  let cache: GameLibrary | null = null;
  let inFlight: Promise<GameLibrary> | null = null;

  async function getLibrary(force: boolean): Promise<GameLibrary> {
    if (!force && cache && Date.now() - cache.scannedAt < CACHE_MS) return cache;
    if (!inFlight) {
      inFlight = scanLibrary()
        .then((library) => (cache = library))
        .finally(() => {
          inFlight = null;
        });
    }
    return inFlight;
  }

  async function getRunning(): Promise<RunningGame[]> {
    const [library, processes] = await Promise.all([getLibrary(false), si.processes()]);
    return findRunningGames(
      library.games,
      processes.list.map((p) => ({
        pid: p.pid,
        name: p.name,
        executablePath: p.path || null,
        memoryMB: Math.round((p.memRss || 0) / 1024),
      }))
    );
  }

  const tracker = new GameTracker(
    new JsonGamesStore(path.join(app.getPath("userData"), "games", "state.json")),
    getRunning
  );
  setTimeout(() => {
    tracker.start().catch((error) => console.error("Game tracker failed to start:", error));
  }, TRACKER_START_DELAY_MS);

  ipcMain.handle("games:library", (_event, force: unknown) => getLibrary(force === true));
  ipcMain.handle("games:running", () => getRunning());
  ipcMain.handle("games:state", () => tracker.getState());
  ipcMain.handle("games:refresh", () => tracker.tick());
  ipcMain.handle("games:setNote", (_event, gameId: unknown, text: unknown) =>
    tracker.setNote(gameId, text)
  );

  return { getLibrary, tracker };
}