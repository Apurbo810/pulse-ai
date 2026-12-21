// apps/desktop/src/features/games/__tests__/playTime.test.ts

import { describe, expect, it } from "vitest";

import type { GamesState, RunningGame } from "@/types/games";
import {
  MAX_SESSIONS,
  MIN_SESSION_MS,
  advance,
  emptyState,
  formatDuration,
  isGameId,
  parseState,
  recoverActive,
  sanitizeNote,
  summarizePlay,
} from "../playTime";

const running = (id: string, name = id): RunningGame => ({
  game: { id, name, source: "steam", installDir: "x" },
  mainProcess: "a.exe", mainPid: 1, pids: [1], memoryMB: 1,
});

describe("advance", () => {
  it("starts a session when a game appears", () => {
    const { state, events } = advance(emptyState(), [running("steam:730", "CS2")], 1000);
    expect(events).toEqual([{ type: "started", gameId: "steam:730", name: "CS2", at: 1000 }]);
    expect(state.active["steam:730"]).toEqual({ name: "CS2", startedAt: 1000, lastSeen: 1000 });
  });

  it("only refreshes lastSeen while the game keeps running", () => {
    const first = advance(emptyState(), [running("a")], 1000).state;
    const { state, events } = advance(first, [running("a")], 16_000);
    expect(events).toEqual([]);
    expect(state.active.a).toMatchObject({ startedAt: 1000, lastSeen: 16_000 });
  });

  it("closes a session at the last time the game was seen", () => {
    let s = advance(emptyState(), [running("a")], 0).state;
    s = advance(s, [running("a")], 60_000).state;
    const { state, events } = advance(s, [], 75_000);

    expect(state.active).toEqual({});
    expect(state.sessions).toEqual([{ gameId: "a", name: "a", startedAt: 0, endedAt: 60_000 }]);
    expect(events).toEqual([{ type: "stopped", gameId: "a", name: "a", at: 75_000, durationMs: 60_000 }]);
  });

  it("does not keep very short sessions", () => {
    const s = advance(emptyState(), [running("a")], 0).state;
    const { state, events } = advance(s, [], 15_000);
    expect(state.sessions).toEqual([]);
    expect(events[0].type).toBe("stopped");
  });

  it("tracks several games and leaves the input unchanged", () => {
    const start = advance(emptyState(), [running("a"), running("b")], 0).state;
    const frozen = JSON.stringify(start);
    const { state } = advance(start, [running("b")], 40_000);
    expect(JSON.stringify(start)).toBe(frozen);
    expect(Object.keys(state.active)).toEqual(["b"]);
  });

  it("keeps only the newest sessions", () => {
    const sessions = Array.from({ length: MAX_SESSIONS + 5 }, (_, i) => ({
      gameId: "a", name: "a", startedAt: i * 100_000, endedAt: i * 100_000 + 50_000,
    }));
    const { state } = advance({ ...emptyState(), sessions }, [], 0);
    expect(state.sessions).toHaveLength(MAX_SESSIONS);
    expect(state.sessions[0].startedAt).toBe(5 * 100_000);
  });
});

describe("recoverActive", () => {
  it("closes games left active, at their last sighting", () => {
    const state: GamesState = {
      ...emptyState(),
      active: { a: { name: "a", startedAt: 0, lastSeen: 600_000 }, b: { name: "b", startedAt: 0, lastSeen: 5000 } },
    };
    const recovered = recoverActive(state);
    expect(recovered.active).toEqual({});
    expect(recovered.sessions).toEqual([{ gameId: "a", name: "a", startedAt: 0, endedAt: 600_000 }]);
  });
});

describe("summarizePlay", () => {
  it("adds up finished sessions and the one running now", () => {
    const summary = summarizePlay({
      notes: {},
      sessions: [
        { gameId: "a", name: "a", startedAt: 0, endedAt: 60_000 },
        { gameId: "a", name: "a", startedAt: 100_000, endedAt: 160_000 },
      ],
      active: { a: { name: "a", startedAt: 200_000, lastSeen: 230_000 }, b: { name: "b", startedAt: 0, lastSeen: 40_000 } },
    });
    expect(summary.a).toEqual({ totalMs: 150_000, sessionCount: 3, lastPlayedAt: 230_000 });
    expect(summary.b.totalMs).toBe(40_000);
  });

  it("is empty with no history", () => {
    expect(summarizePlay(emptyState())).toEqual({});
  });
});

describe("formatDuration", () => {
  it("is short and readable", () => {
    expect(formatDuration(20_000)).toBe("less than a minute");
    expect(formatDuration(45 * 60_000)).toBe("45 min");
    expect(formatDuration(2 * 3_600_000)).toBe("2 h");
    expect(formatDuration(2 * 3_600_000 + 5 * 60_000)).toBe("2 h 5 min");
  });
});

describe("parseState", () => {
  it("keeps good data and drops bad entries", () => {
    const state = parseState({
      notes: { "steam:730": "max fps", "bad id!": "x", "steam:1": "  " },
      sessions: [
        { gameId: "a", name: "a", startedAt: 1, endedAt: 2 },
        { gameId: "a", name: "a", startedAt: 5, endedAt: 2 },
        null,
        { gameId: "../x", name: "x", startedAt: 1, endedAt: 2 },
      ],
      active: { a: { name: "a", startedAt: 1, lastSeen: 3 }, b: { name: "b" } },
    });
    expect(state.notes).toEqual({ "steam:730": "max fps" });
    expect(state.sessions).toHaveLength(1);
    expect(Object.keys(state.active)).toEqual(["a"]);
  });

  it("gives an empty state for junk", () => {
    expect(parseState(null)).toEqual(emptyState());
    expect(parseState("text")).toEqual(emptyState());
    expect(parseState({})).toEqual(emptyState());
  });
});

describe("input checks", () => {
  it("accepts only plain game ids", () => {
    expect(isGameId("steam:730")).toBe(true);
    expect(isGameId("epic:Sugar")).toBe(true);
    expect(isGameId("../evil")).toBe(false);
    expect(isGameId("")).toBe(false);
    expect(isGameId(5)).toBe(false);
  });

  it("caps notes and rejects non-text", () => {
    expect(sanitizeNote("x".repeat(5000))).toHaveLength(2000);
    expect(sanitizeNote(5)).toBeNull();
    expect(MIN_SESSION_MS).toBe(30_000);
  });
});