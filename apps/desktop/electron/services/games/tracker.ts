// apps/desktop/electron/services/games/tracker.ts

import type { GamesState, RunningGame } from "../../../src/types/games";
import {
  advance,
  emptyState,
  isGameId,
  recoverActive,
  sanitizeNote,
  type GameEvent,
} from "../../../src/features/games/playTime";
import type { GamesStateStore } from "./stateStore";

const LAST_SEEN_SAVE_MS = 60_000; // while a game runs, save its progress this often

interface Options {
  intervalMs?: number;
  now?: () => number;
  onEvent?: (event: GameEvent) => void;
}

export class GameTracker {
  private state: GamesState = emptyState();
  private timer: ReturnType<typeof setInterval> | null = null;
  private loaded: Promise<void> | null = null;
  private busy = false;
  private lastSaved = 0;
  private readonly intervalMs: number;
  private readonly now: () => number;
  private readonly onEvent?: (event: GameEvent) => void;

  constructor(
    private readonly store: GamesStateStore,
    private readonly detect: () => Promise<RunningGame[]>,
    options: Options = {}
  ) {
    this.intervalMs = options.intervalMs ?? 15_000;
    this.now = options.now ?? Date.now;
    this.onEvent = options.onEvent;
  }

  async start(): Promise<void> {
    if (this.timer || this.loaded) return;

    this.loaded = (async () => {
      try {
        this.state = recoverActive(await this.store.load());
      } catch (error) {
        console.error("Games state could not be read:", error);
        this.state = emptyState();
      }
      await this.persist();
    })();
    await this.loaded;

    this.timer = setInterval(() => void this.tick(), this.intervalMs);
    await this.tick();
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  getState(): GamesState {
    return {
      notes: { ...this.state.notes },
      sessions: [...this.state.sessions],
      active: { ...this.state.active },
    };
  }

  /** One detection round. A failed detection never ends a play session. */
  async tick(): Promise<GamesState> {
    await this.loaded;
    if (this.busy) return this.getState();
    this.busy = true;

    try {
      let running: RunningGame[];
      try {
        running = await this.detect();
      } catch {
        return this.getState();
      }

      const now = this.now();
      const { state, events } = advance(this.state, running, now);
      this.state = state;

      const playing = Object.keys(state.active).length > 0;
      if (events.length > 0 || (playing && now - this.lastSaved >= LAST_SEEN_SAVE_MS)) {
        await this.persist();
      }

      for (const event of events) {
        try {
          this.onEvent?.(event);
        } catch (error) {
          console.error("Game event handler failed:", error);
        }
      }
    } finally {
      this.busy = false;
    }
    return this.getState();
  }

  async setNote(gameId: unknown, text: unknown): Promise<void> {
    await this.loaded;
    const note = sanitizeNote(text);
    if (!isGameId(gameId) || note === null) throw new Error("Invalid note.");

    const notes = { ...this.state.notes };
    if (note.trim() === "") delete notes[gameId];
    else notes[gameId] = note;

    this.state = { ...this.state, notes };
    await this.persist();
  }

  private async persist(): Promise<void> {
    try {
      await this.store.save(this.state);
      this.lastSaved = this.now();
    } catch (error) {
      console.error("Games state could not be saved:", error);
    }
  }
}