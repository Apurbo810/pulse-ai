// apps/desktop/electron/services/games/index.ts

import { ipcMain } from "electron";
import si from "systeminformation";

import type { GameLibrary } from "../../../src/types/games";
import { findRunningGames } from "./detect";
import { scanLibrary } from "./library";

const CACHE_MS = 10 * 60_000;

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

  ipcMain.handle("games:library", (_event, force: unknown) => getLibrary(force === true));

  ipcMain.handle("games:running", async () => {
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
  });

  return { getLibrary };
}