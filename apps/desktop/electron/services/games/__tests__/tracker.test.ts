// apps/desktop/electron/services/games/__tests__/tracker.test.ts

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { GamesState, RunningGame } from "../../../../src/types/games";
import { emptyState, type GameEvent } from "../../../../src/features/games/playTime";
import type { GamesStateStore } from "../stateStore";
import { GameTracker } from "../tracker";

class FakeStore implements GamesStateStore {
  initial: GamesState = emptyState();
  saved: GamesState[] = [];
  async load() {
    return structuredClone(this.initial);
  }
  async save(state: GamesState) {
    this.saved.push(structuredClone(state));
  }
}

const cs2: RunningGame = {
  game: { id: "steam:730", name: "Counter-Strike 2", source: "steam", installDir: "x" },
  mainProcess: "cs2.exe", mainPid: 1, pids: [1], memoryMB: 1,
};

function setup() {
  const store = new FakeStore();
  const events: GameEvent[] = [];
  const control = { running: [] as RunningGame[], fail: false };
  const detect = async () => {
    if (control.fail) throw new Error("process list failed");
    return control.running;
  };
  const tracker = new GameTracker(store, detect, { intervalMs: 15_000, onEvent: (e) => events.push(e) });
  return { store, events, control, tracker };
}

describe("GameTracker", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(1_000_000);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("notices when a game starts and when it stops, and records the session", async () => {
    const { tracker, control, events } = setup();
    control.running = [cs2];
    await tracker.start();
    expect(events.map((e) => e.type)).toEqual(["started"]);

    await vi.advanceTimersByTimeAsync(30_000); // two more checks while playing
    control.running = [];
    await vi.advanceTimersByTimeAsync(15_000);
    tracker.stop();

    expect(events.map((e) => e.type)).toEqual(["started", "stopped"]);
    const state = tracker.getState();
    expect(state.active).toEqual({});
    expect(state.sessions).toHaveLength(1);
    expect(state.sessions[0].endedAt - state.sessions[0].startedAt).toBe(30_000);
  });

  it("does not end a session when a check fails", async () => {
    const { tracker, control, events } = setup();
    control.running = [cs2];
    await tracker.start();

    control.fail = true;
    await vi.advanceTimersByTimeAsync(45_000);
    tracker.stop();

    expect(events.map((e) => e.type)).toEqual(["started"]);
    expect(Object.keys(tracker.getState().active)).toEqual(["steam:730"]);
  });

  it("closes games left active by a crash when it starts", async () => {
    const { tracker, store } = setup();
    store.initial = {
      ...emptyState(),
      active: { "steam:730": { name: "CS2", startedAt: 0, lastSeen: 600_000 } },
    };
    await tracker.start();
    tracker.stop();

    const state = tracker.getState();
    expect(state.active).toEqual({});
    expect(state.sessions).toEqual([{ gameId: "steam:730", name: "CS2", startedAt: 0, endedAt: 600_000 }]);
  });

  it("saves notes, and removes a note when it is emptied", async () => {
    const { tracker, store } = setup();
    await tracker.start();

    await tracker.setNote("steam:730", "max fps");
    expect(tracker.getState().notes).toEqual({ "steam:730": "max fps" });
    expect(store.saved.at(-1)?.notes["steam:730"]).toBe("max fps");

    await tracker.setNote("steam:730", "   ");
    expect(tracker.getState().notes).toEqual({});
    tracker.stop();
  });

  it("rejects notes for unsafe ids or non-text", async () => {
    const { tracker } = setup();
    await tracker.start();
    await expect(tracker.setNote("../evil", "x")).rejects.toThrow();
    await expect(tracker.setNote("steam:730", 5)).rejects.toThrow();
    tracker.stop();
  });

  it("does not write to disk on every check while nothing changes", async () => {
    const { tracker, store, control } = setup();
    control.running = [cs2];
    await tracker.start();
    const afterStart = store.saved.length;

    await vi.advanceTimersByTimeAsync(30_000);
    tracker.stop();
    expect(store.saved.length).toBe(afterStart);
  });
});