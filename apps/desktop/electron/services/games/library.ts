// apps/desktop/electron/services/games/library.ts

import { execFile } from "node:child_process";
import { promises as fs } from "node:fs";
import path from "node:path";
import { promisify } from "node:util";

import type { Game, GameLibrary } from "../../../src/types/games";
import {
  isLikelyTool,
  parseAppManifest,
  parseEpicItem,
  parseLibraryFolders,
  steamGame,
} from "./parse";

const execFileAsync = promisify(execFile);

const readText = (p: string) => fs.readFile(p, "utf8").catch(() => null);
const isDir = (p: string) => fs.stat(p).then((s) => s.isDirectory()).catch(() => false);

async function findSteamRoot(): Promise<string | null> {
  try {
    const { stdout } = await execFileAsync(
      "reg",
      ["query", "HKCU\\Software\\Valve\\Steam", "/v", "SteamPath"],
      { windowsHide: true, timeout: 5_000 }
    );
    const match = stdout.match(/SteamPath\s+REG_SZ\s+(.+)/i);
    if (match) {
      const found = match[1].trim().replace(/\//g, "\\");
      if (await isDir(found)) return found;
    }
  } catch {
    // fall through to the default location
  }

  const fallback = path.join(process.env["ProgramFiles(x86)"] ?? "C:\\Program Files (x86)", "Steam");
  return (await isDir(fallback)) ? fallback : null;
}

async function readSteam(): Promise<{ games: Game[]; libraries: number; found: boolean }> {
  const root = await findSteamRoot();
  if (!root) return { games: [], libraries: 0, found: false };

  const libraries = new Set<string>([root]);
  for (const relative of ["steamapps\\libraryfolders.vdf", "config\\libraryfolders.vdf"]) {
    const text = await readText(path.join(root, relative));
    if (text) parseLibraryFolders(text).forEach((p) => libraries.add(path.normalize(p)));
  }

  const games = new Map<string, Game>();

  for (const library of libraries) {
    const steamapps = path.join(library, "steamapps");
    const names = await fs.readdir(steamapps).catch(() => [] as string[]); // a drive may be unplugged

    for (const name of names) {
      if (!/^appmanifest_\d+\.acf$/i.test(name)) continue;

      const text = await readText(path.join(steamapps, name));
      const manifest = text ? parseAppManifest(text) : null;
      if (!manifest || isLikelyTool(manifest.name, manifest.appId)) continue;

      const installDir = path.join(steamapps, "common", manifest.installDir);
      if (!(await isDir(installDir))) continue; // listed, but not installed here

      games.set(`steam:${manifest.appId}`, steamGame(manifest, installDir));
    }
  }

  return { games: [...games.values()], libraries: libraries.size, found: true };
}

async function readEpic(): Promise<{ games: Game[]; found: boolean }> {
  const dir = path.join(process.env.ProgramData ?? "C:\\ProgramData", "Epic", "EpicGamesLauncher", "Data", "Manifests");
  const names = await fs.readdir(dir).catch(() => null);
  if (!names) return { games: [], found: false };

  const games: Game[] = [];
  for (const name of names) {
    if (!name.toLowerCase().endsWith(".item")) continue;
    const text = await readText(path.join(dir, name));
    const game = text ? parseEpicItem(text) : null;
    if (game && (await isDir(game.installDir))) games.push(game);
  }
  return { games, found: true };
}

export async function scanLibrary(): Promise<GameLibrary> {
  if (process.platform !== "win32") {
    return { scannedAt: Date.now(), games: [], sources: { steam: { found: false, libraries: 0 }, epic: { found: false } } };
  }

  const [steam, epic] = await Promise.all([
    readSteam().catch(() => ({ games: [] as Game[], libraries: 0, found: false })),
    readEpic().catch(() => ({ games: [] as Game[], found: false })),
  ]);

  const games = [...steam.games, ...epic.games].sort((a, b) => a.name.localeCompare(b.name));

  return {
    scannedAt: Date.now(),
    games,
    sources: {
      steam: { found: steam.found, libraries: steam.libraries },
      epic: { found: epic.found },
    },
  };
}