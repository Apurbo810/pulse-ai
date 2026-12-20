// apps/desktop/electron/services/games/parse.ts

import type { Game } from "../../../src/types/games";

// ---------- Steam's text format (VDF / ACF) ----------

export interface VdfObject {
  [key: string]: VdfValue;
}
export type VdfValue = string | VdfObject;

type Token = { kind: "str"; value: string } | { kind: "open" } | { kind: "close" };

function tokenize(text: string): Token[] {
  const tokens: Token[] = [];
  // Comments, quoted strings and braces. A quoted string is matched first when
  // it starts earlier, so "//" inside a path is not treated as a comment.
  const re = /\/\/[^\n]*|"((?:[^"\\]|\\.)*)"|([{}])/g;

  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    if (m[1] !== undefined) {
      const value = m[1].replace(/\\(.)/g, (_, c: string) => (c === "n" ? "\n" : c === "t" ? "\t" : c));
      tokens.push({ kind: "str", value });
    } else if (m[2] === "{") tokens.push({ kind: "open" });
    else if (m[2] === "}") tokens.push({ kind: "close" });
  }
  return tokens;
}

/** Keys are lower-cased, because Steam does not care about their case. */
export function parseVdf(text: string): VdfObject {
  const tokens = tokenize(text);
  let pos = 0;

  function readObject(): VdfObject {
    const obj: VdfObject = {};
    while (pos < tokens.length) {
      const t = tokens[pos];
      if (t.kind === "close") {
        pos += 1;
        return obj;
      }
      if (t.kind !== "str") {
        pos += 1; // stray brace
        continue;
      }
      const key = t.value.toLowerCase();
      const next = tokens[pos + 1];
      if (next?.kind === "open") {
        pos += 2;
        obj[key] = readObject();
      } else if (next?.kind === "str") {
        obj[key] = next.value;
        pos += 2;
      } else {
        pos += 1;
      }
    }
    return obj;
  }

  return readObject();
}

const asObject = (v: VdfValue | undefined): VdfObject | null =>
  v !== undefined && typeof v === "object" ? v : null;
const asString = (v: VdfValue | undefined): string | null =>
  typeof v === "string" ? v : null;

const LOOKS_LIKE_PATH = /^[A-Za-z]:[\\/]|^\\\\/;

/** All Steam library folders listed in libraryfolders.vdf (new and old format). */
export function parseLibraryFolders(text: string): string[] {
  const root = asObject(parseVdf(text).libraryfolders);
  if (!root) return [];

  const paths: string[] = [];
  for (const value of Object.values(root)) {
    // New format: "1" { "path" "F:\\SteamLibrary" ... }. Old format: "1" "F:\\SteamLibrary".
    const candidate = typeof value === "string" ? value : asString(asObject(value)?.path);
    if (candidate && LOOKS_LIKE_PATH.test(candidate)) paths.push(candidate);
  }
  return [...new Set(paths)];
}

export interface AppManifest {
  appId: string;
  name: string;
  installDir: string;
  sizeBytes?: number;
}

export function parseAppManifest(text: string): AppManifest | null {
  const state = asObject(parseVdf(text).appstate);
  const appId = asString(state?.appid);
  const name = asString(state?.name);
  const installDir = asString(state?.installdir);
  if (!state || !appId || !name || !installDir) return null;

  const size = Number(asString(state.sizeondisk));
  return { appId, name, installDir, sizeBytes: Number.isFinite(size) && size > 0 ? size : undefined };
}

// Steam also lists tools and runtimes as "apps"
const TOOL_NAME =
  /redistributable|steamworks|steam linux runtime|proton|\bsdk\b|dedicated server|soundtrack|wallpaper engine|unreal engine|epic online services/i;
const TOOL_APP_IDS = new Set(["228980"]); // Steamworks Common Redistributables

export function isLikelyTool(name: string, appId?: string): boolean {
  return TOOL_NAME.test(name) || (appId !== undefined && TOOL_APP_IDS.has(appId));
}

export function steamGame(manifest: AppManifest, installDir: string): Game {
  return {
    id: `steam:${manifest.appId}`,
    name: manifest.name,
    source: "steam",
    installDir,
    appId: manifest.appId,
    sizeBytes: manifest.sizeBytes,
  };
}

// ---------- Epic Games ----------

export function parseEpicItem(json: string): Game | null {
  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(json) as Record<string, unknown>;
  } catch {
    return null;
  }

  const name = raw.DisplayName;
  const installDir = raw.InstallLocation;
  if (typeof name !== "string" || typeof installDir !== "string" || !name || !installDir) return null;
  if (raw.bIsIncompleteInstall === true) return null;
  if (isLikelyTool(name)) return null;

  const appName = typeof raw.AppName === "string" ? raw.AppName : name;
  return { id: `epic:${appName}`, name, source: "epic", installDir };
}