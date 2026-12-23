// apps/desktop/src/features/fps/aggregate.ts

import type { FpsSecond, FpsStreamInfo, FpsSummary, FrameHistogram, FrameRow } from "@/types/fps";

import {
  addFrame,
  averageFps,
  cloneHistogram,
  createHistogram,
  histogramTotals,
  lowFps,
  percentileMs,
} from "./histogram";

// First guesses. Tune them against real captures.
export const DEFAULT_WARMUP_MS = 3000; // the first seconds of a capture are distorted
export const DEFAULT_WINDOW_MS = 1000;
export const STUTTER_FACTOR = 2; // a frame this many times the recent median
export const STUTTER_MIN_MS = 20; // and at least this long
const HISTORY_FRAMES = 120; // frames the recent median is taken from
const HISTORY_MIN_FRAMES = 30; // no stutter verdict before this many
const MAX_STREAMS = 16; // swap chains tracked at once
const MAX_WINDOW_FRAMES = 4000; // memory cap for one window (1 s at 4000 FPS)
const ACTIVE_WITHIN_MS = 5000; // a stream is "current" if it showed a frame this recently

export interface AggregatorOptions {
  warmupMs?: number;
  windowMs?: number;
  /** Wall-clock time of the start of the trace, to give each second a real `t`. */
  anchorMs?: number | null;
}

interface Window {
  startMs: number;
  frameTimes: number[];
  stutters: number;
  modes: Map<string, number>;
}

interface Stream {
  key: string;
  processId: number;
  application: string;
  swapChain: string | null;
  firstTimeMs: number;
  lastTimeMs: number;
  kept: number;
  stutters: number;
  histogram: FrameHistogram;
  history: number[];
  base: number; // time grid origin of the windows
  index: number; // current window number on that grid
  window: Window | null;
}

export interface AggregatorStats {
  framesCounted: number;
  framesInWarmup: number;
  lateFrames: number;
  framesInDroppedStreams: number;
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/** Nearest-rank percentile of a list (p from 0 to 1). */
function percentile(values: number[], p: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  const rank = Math.min(sorted.length, Math.max(1, Math.ceil(p * sorted.length)));
  return sorted[rank - 1];
}

/**
 * Turns frames into per-second statistics and a session summary. Frames are
 * kept apart per process and per swap chain, because two swap chains in one
 * process would otherwise add up to a wrong FPS.
 *
 * The first `warmupMs` of every stream are ignored. Windows start at the first
 * counted frame (and again after a pause), so every closed window is a full
 * second and its FPS is simply its frame count.
 */
export class FpsAggregator {
  private readonly warmupMs: number;
  private readonly windowMs: number;
  private readonly anchorMs: number | null;
  private streams = new Map<string, Stream>();
  private counters: AggregatorStats = { framesCounted: 0, framesInWarmup: 0, lateFrames: 0, framesInDroppedStreams: 0 };

  constructor(options: AggregatorOptions = {}) {
    this.warmupMs = options.warmupMs ?? DEFAULT_WARMUP_MS;
    this.windowMs = options.windowMs ?? DEFAULT_WINDOW_MS;
    this.anchorMs = options.anchorMs ?? null;
  }

  /** Adds one frame. Returns the windows this frame closed (usually none or one). */
  add(row: FrameRow): FpsSecond[] {
    if (!Number.isFinite(row.timeMs) || !Number.isFinite(row.frameMs) || row.frameMs <= 0) return [];

    const key = `${row.processId}:${row.swapChain ?? ""}`;
    let s = this.streams.get(key);
    if (!s) {
      if (this.streams.size >= MAX_STREAMS) {
        this.counters.framesInDroppedStreams += 1;
        return [];
      }
      s = {
        key,
        processId: row.processId,
        application: row.application,
        swapChain: row.swapChain,
        firstTimeMs: row.timeMs,
        lastTimeMs: row.timeMs,
        kept: 0,
        stutters: 0,
        histogram: createHistogram(),
        history: [],
        base: 0,
        index: 0,
        window: null,
      };
      this.streams.set(key, s);
    }

    s.lastTimeMs = Math.max(s.lastTimeMs, row.timeMs);

    if (row.timeMs - s.firstTimeMs < this.warmupMs) {
      this.counters.framesInWarmup += 1;
      return [];
    }

    const closed: FpsSecond[] = [];
    const first = s.window === null;

    if (first) {
      s.base = row.timeMs;
      s.index = 0;
      s.window = this.newWindow(s.base);
    } else {
      let idx = Math.floor((row.timeMs - s.base) / this.windowMs);
      if (idx < s.index) {
        // Time went backwards. Count the frame in the current window.
        this.counters.lateFrames += 1;
        idx = s.index;
      }
      if (idx === s.index + 1) {
        closed.push(this.close(s, false));
        s.index = idx;
        s.window = this.newWindow(s.base + idx * this.windowMs);
      } else if (idx > s.index + 1) {
        // A pause. Start a new full window at this frame instead of counting a partial one.
        closed.push(this.close(s, false));
        s.base = row.timeMs;
        s.index = 0;
        s.window = this.newWindow(s.base);
      }
    }

    // A stutter is a frame much longer than the recent frames
    const stutter =
      s.history.length >= HISTORY_MIN_FRAMES &&
      row.frameMs > Math.max(STUTTER_FACTOR * median(s.history), STUTTER_MIN_MS);
    s.history.push(row.frameMs);
    if (s.history.length > HISTORY_FRAMES) s.history.shift();

    addFrame(s.histogram, row.frameMs);
    s.kept += 1;
    this.counters.framesCounted += 1;
    if (stutter) s.stutters += 1;

    const w = s.window as Window;
    if (w.frameTimes.length < MAX_WINDOW_FRAMES) w.frameTimes.push(row.frameMs);
    if (stutter) w.stutters += 1;
    if (row.presentMode) w.modes.set(row.presentMode, (w.modes.get(row.presentMode) ?? 0) + 1);

    return closed;
  }

  /** Closes the open windows, marked partial, at the end of a capture. */
  flush(): FpsSecond[] {
    const out: FpsSecond[] = [];
    for (const s of this.streams.values()) {
      if (s.window && s.window.frameTimes.length > 0) out.push(this.close(s, true));
      s.window = null;
    }
    return out;
  }

  /** The swap chains seen, with the main one of each process marked. */
  streamsInfo(): FpsStreamInfo[] {
    const best = new Map<number, number>();
    for (const s of this.streams.values()) best.set(s.processId, Math.max(best.get(s.processId) ?? 0, s.kept));

    return [...this.streams.values()].map((s) => ({
      processId: s.processId,
      application: s.application,
      swapChain: s.swapChain,
      frames: s.kept,
      lastTimeMs: s.lastTimeMs,
      dominant: s.kept > 0 && s.kept === best.get(s.processId),
    }));
  }

  /**
   * The process that is presenting frames now: the one with the most counted
   * frames among those that showed a frame in the last few seconds.
   */
  primary(): number | null {
    let latest = -Infinity;
    for (const s of this.streams.values()) latest = Math.max(latest, s.lastTimeMs);

    const byProcess = new Map<number, number>();
    for (const s of this.streams.values()) {
      if (s.kept > 0 && latest - s.lastTimeMs <= ACTIVE_WITHIN_MS) {
        byProcess.set(s.processId, (byProcess.get(s.processId) ?? 0) + s.kept);
      }
    }

    let winner: number | null = null;
    let most = 0;
    for (const [pid, frames] of byProcess) {
      if (frames > most) {
        most = frames;
        winner = pid;
      }
    }
    return winner;
  }

  /** The summary of one process, taken from its main swap chain. null if nothing was counted. */
  summary(processId: number): FpsSummary | null {
    let main: Stream | null = null;
    for (const s of this.streams.values()) {
      if (s.processId === processId && s.kept > 0 && (!main || s.kept > main.kept)) main = s;
    }
    if (!main) return null;

    const { frames, sumMs } = histogramTotals(main.histogram);
    const avg = averageFps(main.histogram);
    const low1 = lowFps(main.histogram, 0.01);
    const low01 = lowFps(main.histogram, 0.001);
    const med = percentileMs(main.histogram, 0.5);
    const p99 = percentileMs(main.histogram, 0.99);
    if (avg === null || low1 === null || low01 === null || med === null || p99 === null) return null;

    return {
      processId: main.processId,
      application: main.application,
      swapChain: main.swapChain,
      frames,
      durationMs: sumMs,
      avgFps: avg,
      low1Fps: low1,
      low01Fps: low01,
      medianFrameMs: med,
      p99FrameMs: p99,
      stutters: main.stutters,
      histogram: cloneHistogram(main.histogram),
    };
  }

  stats(): AggregatorStats {
    return { ...this.counters };
  }

  reset(): void {
    this.streams = new Map();
    this.counters = { framesCounted: 0, framesInWarmup: 0, lateFrames: 0, framesInDroppedStreams: 0 };
  }

  private newWindow(startMs: number): Window {
    return { startMs, frameTimes: [], stutters: 0, modes: new Map() };
  }

  private close(s: Stream, partial: boolean): FpsSecond {
    const w = s.window as Window;
    const times = w.frameTimes;

    let mode: string | null = null;
    let top = 0;
    for (const [name, count] of w.modes) {
      if (count > top) {
        top = count;
        mode = name;
      }
    }

    return {
      processId: s.processId,
      application: s.application,
      swapChain: s.swapChain,
      startMs: w.startMs,
      t: this.anchorMs === null ? null : this.anchorMs + w.startMs,
      frames: times.length,
      fps: partial ? null : (times.length * 1000) / this.windowMs,
      avgFrameMs: times.reduce((a, b) => a + b, 0) / times.length,
      p99FrameMs: percentile(times, 0.99),
      maxFrameMs: Math.max(...times),
      stutters: w.stutters,
      presentMode: mode,
      partial,
    };
  }
}
