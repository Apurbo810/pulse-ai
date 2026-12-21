// apps/desktop/src/features/games/playTime.ts

import type { ActiveGame, GamesState, PlaySession, RunningGame } from "../../types/games";

export const MIN_SESSION_MS = 30_000;
export const MAX_SESSIONS = 500;
export const MAX_NOTE_LENGTH = 2000;

const GAME_ID = /^[A-Za-z0-9:_.-]{1,100}$/;
export const isGameId = (value: unknown): value is string =>
  typeof value === "string" && GAME_ID.test(value);

const finite = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);

export function emptyState(): GamesState {
  return { notes: {}, sessions: [], active: {} };
}

export interface GameEvent {
  type: "started" | "stopped";
  gameId: string;
  name: string;
  at: number;
  durationMs?: number;
}

function trim(sessions: PlaySession[]): PlaySession[] {
  if (sessions.length <= MAX_SESSIONS) return sessions;
  return [...sessions].sort((a, b) => a.endedAt - b.endedAt).slice(-MAX_SESSIONS);
}

const toSession = (gameId: string, a: ActiveGame): PlaySession => ({
  gameId,
  name: a.name,
  startedAt: a.startedAt,
  endedAt: a.lastSeen,
});

/**
 * One detection round. A game that is not running any more is closed at the
 * last time it was seen. Sessions shorter than MIN_SESSION_MS are not kept.
 */
export function advance(
  state: GamesState,
  running: RunningGame[],
  now: number
): { state: GamesState; events: GameEvent[] } {
  const active: Record<string, ActiveGame> = { ...state.active };
  const sessions = [...state.sessions];
  const events: GameEvent[] = [];
  const seen = new Set<string>();

  for (const { game } of running) {
    seen.add(game.id);
    const current = active[game.id];
    if (current) {
      active[game.id] = { ...current, lastSeen: now };
    } else {
      active[game.id] = { name: game.name, startedAt: now, lastSeen: now };
      events.push({ type: "started", gameId: game.id, name: game.name, at: now });
    }
  }

  for (const [gameId, a] of Object.entries(active)) {
    if (seen.has(gameId)) continue;
    const session = toSession(gameId, a);
    const durationMs = session.endedAt - session.startedAt;
    if (durationMs >= MIN_SESSION_MS) sessions.push(session);
    events.push({ type: "stopped", gameId, name: a.name, at: now, durationMs });
    delete active[gameId];
  }

  return { state: { notes: state.notes, sessions: trim(sessions), active }, events };
}

/** At startup nothing is running yet, so games left "active" were cut short. */
export function recoverActive(state: GamesState): GamesState {
  const sessions = [...state.sessions];
  for (const [gameId, a] of Object.entries(state.active)) {
    const session = toSession(gameId, a);
    if (session.endedAt - session.startedAt >= MIN_SESSION_MS) sessions.push(session);
  }
  return { notes: state.notes, sessions: trim(sessions), active: {} };
}

export interface PlaySummary {
  totalMs: number;
  sessionCount: number;
  lastPlayedAt: number | null;
}

/** Totals per game, counting a game that is running right now. */
export function summarizePlay(state: GamesState): Record<string, PlaySummary> {
  const out: Record<string, PlaySummary> = {};
  const entry = (id: string) => (out[id] ??= { totalMs: 0, sessionCount: 0, lastPlayedAt: null });
  const later = (a: number | null, b: number) => (a === null || b > a ? b : a);

  for (const s of state.sessions) {
    const e = entry(s.gameId);
    e.totalMs += s.endedAt - s.startedAt;
    e.sessionCount += 1;
    e.lastPlayedAt = later(e.lastPlayedAt, s.endedAt);
  }
  for (const [id, a] of Object.entries(state.active)) {
    const e = entry(id);
    e.totalMs += a.lastSeen - a.startedAt;
    e.sessionCount += 1;
    e.lastPlayedAt = later(e.lastPlayedAt, a.lastSeen);
  }
  return out;
}

export function formatDuration(ms: number): string {
  const minutes = Math.floor(ms / 60_000);
  if (minutes < 1) return "less than a minute";
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
}

/** Cleans a note from the renderer: text only, capped in length. */
export function sanitizeNote(value: unknown): string | null {
  return typeof value === "string" ? value.slice(0, MAX_NOTE_LENGTH) : null;
}

/** Reads the saved file and drops anything that does not look right. */
export function parseState(raw: unknown): GamesState {
  const state = emptyState();
  if (!raw || typeof raw !== "object") return state;
  const r = raw as Record<string, unknown>;

  if (r.notes && typeof r.notes === "object") {
    for (const [id, note] of Object.entries(r.notes)) {
      if (isGameId(id) && typeof note === "string" && note.trim()) {
        state.notes[id] = note.slice(0, MAX_NOTE_LENGTH);
      }
    }
  }

  if (Array.isArray(r.sessions)) {
    for (const item of r.sessions) {
      const s = item as Record<string, unknown> | null;
      if (!s || typeof s !== "object") continue;
      if (isGameId(s.gameId) && typeof s.name === "string" && finite(s.startedAt) && finite(s.endedAt) && s.endedAt >= s.startedAt) {
        state.sessions.push({ gameId: s.gameId, name: s.name, startedAt: s.startedAt, endedAt: s.endedAt });
      }
    }
  }

  if (r.active && typeof r.active === "object") {
    for (const [id, item] of Object.entries(r.active)) {
      const a = item as Record<string, unknown> | null;
      if (!a || typeof a !== "object") continue;
      if (isGameId(id) && typeof a.name === "string" && finite(a.startedAt) && finite(a.lastSeen) && a.lastSeen >= a.startedAt) {
        state.active[id] = { name: a.name, startedAt: a.startedAt, lastSeen: a.lastSeen };
      }
    }
  }

  state.sessions = trim(state.sessions);
  return state;
}