// apps/desktop/electron/services/games/detect.ts

import type { Game, RunningGame } from "../../../src/types/games";

export interface ProcessLite {
  pid: number;
  name: string;
  executablePath: string | null;
  memoryMB: number;
}

export function normalizeDir(path: string): string {
  return path.trim().replace(/\//g, "\\").replace(/\\+$/, "").toLowerCase();
}

/** The game whose install folder contains this executable, or null. */
export function gameForPath(games: Game[], exePath: string | null | undefined): Game | null {
  if (!exePath) return null;
  const path = normalizeDir(exePath);

  let best: Game | null = null;
  let bestLength = 0;
  for (const game of games) {
    const dir = normalizeDir(game.installDir);
    if (dir.length > bestLength && path.startsWith(`${dir}\\`)) {
      best = game;
      bestLength = dir.length;
    }
  }
  return best;
}

const HELPER =
  /easyanticheat|anticheat|battleye|crash|launcher|helper|handler|redist|setup|unins|vcredist|dxsetup|bootstrap|webhelper|service/i;

/** Installed games that have a process running from their folder right now. */
export function findRunningGames(games: Game[], processes: ProcessLite[]): RunningGame[] {
  const groups = new Map<string, { game: Game; items: ProcessLite[] }>();

  for (const process of processes) {
    const game = gameForPath(games, process.executablePath);
    if (!game) continue;
    const group = groups.get(game.id) ?? { game, items: [] };
    group.items.push(process);
    groups.set(game.id, group);
  }

  return [...groups.values()].map(({ game, items }) => {
    const byMemory = [...items].sort((a, b) => b.memoryMB - a.memoryMB);
    // The game itself, not its anti-cheat or crash helper
    const main = byMemory.find((p) => !HELPER.test(p.name)) ?? byMemory[0];

    return {
      game,
      mainProcess: main.name,
      mainPid: main.pid,
      pids: items.map((p) => p.pid),
      memoryMB: items.reduce((sum, p) => sum + p.memoryMB, 0),
    };
  });
}