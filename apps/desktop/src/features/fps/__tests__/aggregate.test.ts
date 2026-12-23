// apps/desktop/src/features/fps/__tests__/aggregate.test.ts

import { describe, expect, it } from "vitest";

import type { FpsSecond, FrameRow } from "@/types/fps";
import { FpsAggregator, STUTTER_MIN_MS } from "../aggregate";
import { makeFrames } from "./helpers";

function run(agg: FpsAggregator, rows: FrameRow[]): FpsSecond[] {
  return rows.flatMap((row) => agg.add(row));
}

/** Frames every 20 ms (50 FPS), so every second holds exactly 50 frames. */
const steady = (from = 0, to = 8000) => makeFrames(from, to, 20);

function withFrameTime(rows: FrameRow[], atMs: number, frameMs: number): FrameRow[] {
  return rows.map((r) => (r.timeMs === atMs ? { ...r, frameMs } : r));
}

describe("warm-up", () => {
  it("ignores the first 3 seconds of a stream", () => {
    const agg = new FpsAggregator();
    run(agg, steady(0, 8000));
    expect(agg.stats()).toMatchObject({ framesInWarmup: 150, framesCounted: 250 });
  });

  it("starts the first window at the first counted frame", () => {
    const agg = new FpsAggregator();
    const closed = run(agg, steady(0, 8000));
    expect(closed[0].startMs).toBe(3000);
  });

  it("keeps a bad start out of the statistics", () => {
    const rows = [...makeFrames(0, 1500, 100), ...steady(1500, 9000)]; // 10 FPS, then 50 FPS
    const withWarmup = new FpsAggregator();
    const noWarmup = new FpsAggregator({ warmupMs: 0 });
    run(withWarmup, rows);
    run(noWarmup, rows);

    expect(withWarmup.summary(100)!.low1Fps).toBeCloseTo(50, 0);
    expect(noWarmup.summary(100)!.low1Fps).toBeLessThan(15);
  });

  it("is counted for each process on its own", () => {
    const agg = new FpsAggregator();
    // The second game starts presenting 10 seconds after the first
    const rows = [...steady(0, 20_000), ...makeFrames(10_000, 20_000, 20, { pid: 200 })].sort((a, b) => a.timeMs - b.timeMs);
    run(agg, rows);
    const second = agg.streamsInfo().find((s) => s.processId === 200)!;
    expect(second.frames).toBe(350); // frames from 13 s to 20 s
  });
});

describe("one-second windows", () => {
  it("counts the frames of every closed second as its FPS", () => {
    const agg = new FpsAggregator();
    const closed = run(agg, steady(0, 8000));
    expect(closed).toHaveLength(4);
    for (const w of closed) {
      expect(w).toMatchObject({ frames: 50, fps: 50, partial: false, stutters: 0 });
      expect(w.avgFrameMs).toBe(20);
      expect(w.p99FrameMs).toBe(20);
    }
    expect(closed.map((w) => w.startMs)).toEqual([3000, 4000, 5000, 6000]);
  });

  it("marks the last window partial and gives it no FPS", () => {
    const agg = new FpsAggregator();
    run(agg, steady(0, 8000));
    const last = agg.flush();
    expect(last).toHaveLength(1);
    expect(last[0]).toMatchObject({ frames: 50, fps: null, partial: true });
    expect(agg.flush()).toEqual([]);
  });

  it("adds a wall-clock time when it has an anchor", () => {
    const agg = new FpsAggregator({ anchorMs: 1_000_000 });
    const closed = run(agg, steady(0, 5000));
    expect(closed[0].t).toBe(1_003_000);
    expect(run(new FpsAggregator(), steady(0, 5000))[0].t).toBeNull();
  });

  it("starts a fresh full window after a pause, without empty windows", () => {
    const agg = new FpsAggregator();
    const rows = [...steady(0, 6000), ...steady(8700, 11_000)];
    const closed = [...run(agg, rows)];

    expect(closed.map((w) => w.startMs)).toEqual([3000, 4000, 5000, 8700, 9700]);
    expect(closed.every((w) => w.frames === 50 && w.fps === 50)).toBe(true);
  });

  it("describes the frame times of a window", () => {
    const agg = new FpsAggregator({ warmupMs: 0 });
    const rows = makeFrames(0, 1000, 20).map((r, i) => ({ ...r, frameMs: i === 49 ? 59 : 19 }));
    run(agg, rows);
    const [w] = agg.flush();
    expect(w.avgFrameMs).toBeCloseTo(19.8, 6);
    expect(w.maxFrameMs).toBe(59);
    expect(w.p99FrameMs).toBe(59); // rank 50 of 50
  });

  it("reports the most common present mode of the window", () => {
    const agg = new FpsAggregator({ warmupMs: 0 });
    const rows = makeFrames(0, 400, 100).map((r, i) => ({ ...r, presentMode: i === 0 ? "Composed: Flip" : "Hardware: Independent Flip" }));
    run(agg, rows);
    expect(agg.flush()[0].presentMode).toBe("Hardware: Independent Flip");
    expect(run(new FpsAggregator({ warmupMs: 0 }), makeFrames(0, 400, 100, { mode: null }))).toEqual([]);
  });
});

describe("stutter detection", () => {
  const stutters = (rows: FrameRow[]) => {
    const agg = new FpsAggregator();
    run(agg, rows);
    return agg.summary(100)!.stutters;
  };

  it("counts a frame that is much longer than the recent ones", () => {
    expect(stutters(withFrameTime(steady(), 5000, 100))).toBe(1);
  });

  it("does not count a small delay", () => {
    expect(stutters(withFrameTime(steady(), 5000, 25))).toBe(0); // under twice the median
  });

  it("counts a frame just over twice the median", () => {
    expect(stutters(withFrameTime(steady(), 5000, 45))).toBe(1);
  });

  it("needs the frame to be long in absolute terms too", () => {
    const fast = makeFrames(0, 8000, 5); // 200 FPS
    expect(stutters(withFrameTime(fast, 5000, 12))).toBe(0); // twice the median, but short
    expect(stutters(withFrameTime(fast, 5000, STUTTER_MIN_MS + 5))).toBe(1);
  });

  it("makes no judgement before it has seen enough frames", () => {
    expect(stutters(withFrameTime(steady(), 3200, 100))).toBe(0); // the 11th counted frame
  });

  it("does not count slow frames from the warm-up", () => {
    const rows = withFrameTime(steady(), 1000, 300);
    const agg = new FpsAggregator();
    run(agg, rows);
    expect(agg.summary(100)).toMatchObject({ stutters: 0, frames: 250 });
  });

  it("puts the stutter in the right window", () => {
    const agg = new FpsAggregator();
    const closed = run(agg, withFrameTime(steady(), 5000, 100));
    expect(closed.map((w) => w.stutters)).toEqual([0, 0, 1, 0]);
  });
});

describe("bad input", () => {
  it("ignores frames that cannot be real", () => {
    const agg = new FpsAggregator({ warmupMs: 0 });
    const base = makeFrames(0, 100, 20)[0];
    for (const bad of [{ frameMs: 0 }, { frameMs: -5 }, { frameMs: NaN }, { timeMs: NaN }, { timeMs: Infinity }]) {
      expect(agg.add({ ...base, ...bad })).toEqual([]);
    }
    expect(agg.streamsInfo()).toEqual([]);
  });

  it("counts a frame that belongs to an earlier second in the current window", () => {
    const agg = new FpsAggregator({ warmupMs: 0 });
    // 75 frames reach into the second window, then a frame stamped 500 ms arrives
    const rows = [...makeFrames(0, 1500, 20), { ...makeFrames(0, 20, 20)[0], timeMs: 500 }];
    run(agg, rows);
    expect(agg.stats().lateFrames).toBe(1);
    expect(agg.flush()[0].frames).toBe(26); // 25 on time, plus the late one
  });
});

describe("processes and swap chains", () => {
  it("keeps two processes apart", () => {
    const agg = new FpsAggregator();
    const rows = [...steady(0, 8000), ...makeFrames(0, 8000, 10, { pid: 200, app: "other.exe" })].sort((a, b) => a.timeMs - b.timeMs);
    run(agg, rows);
    expect(agg.summary(100)).toMatchObject({ frames: 250, application: "game.exe", avgFps: 50 });
    expect(agg.summary(200)).toMatchObject({ frames: 500, application: "other.exe", avgFps: 100 });
  });

  it("does not add two swap chains of one process together", () => {
    const agg = new FpsAggregator();
    const rows = [...steady(0, 8000), ...makeFrames(0, 8000, 100, { swapChain: "0xB" })].sort((a, b) => a.timeMs - b.timeMs);
    run(agg, rows);

    expect(agg.summary(100)).toMatchObject({ swapChain: "0xA", frames: 250, avgFps: 50 });
    const info = agg.streamsInfo();
    expect(info.find((s) => s.swapChain === "0xA")!.dominant).toBe(true);
    expect(info.find((s) => s.swapChain === "0xB")!.dominant).toBe(false);
  });

  it("picks the process that is presenting now as primary", () => {
    const agg = new FpsAggregator();
    // Process 200 has more frames, but it stopped presenting 6 seconds ago
    const rows = [...steady(0, 10_000), ...makeFrames(0, 4000, 2, { pid: 200 })].sort((a, b) => a.timeMs - b.timeMs);
    run(agg, rows);
    expect(agg.streamsInfo().find((s) => s.processId === 200)!.frames).toBeGreaterThan(agg.streamsInfo().find((s) => s.processId === 100)!.frames);
    expect(agg.primary()).toBe(100);
  });

  it("picks the process with the most frames when both are current", () => {
    const agg = new FpsAggregator();
    const rows = [...steady(0, 8000), ...makeFrames(0, 8000, 10, { pid: 200 })].sort((a, b) => a.timeMs - b.timeMs);
    run(agg, rows);
    expect(agg.primary()).toBe(200);
  });

  it("has no primary before anything is counted", () => {
    const agg = new FpsAggregator();
    expect(agg.primary()).toBeNull();
    run(agg, steady(0, 2000)); // still in the warm-up
    expect(agg.primary()).toBeNull();
  });

  it("stops tracking new swap chains beyond the limit, and says so", () => {
    const agg = new FpsAggregator();
    for (let i = 0; i < 17; i += 1) agg.add({ ...steady(0, 20)[0], swapChain: `0x${i}` });
    expect(agg.streamsInfo()).toHaveLength(16);
    expect(agg.stats().framesInDroppedStreams).toBe(1);
  });
});

describe("summary", () => {
  it("is null before any frame is counted", () => {
    const agg = new FpsAggregator();
    expect(agg.summary(100)).toBeNull();
    run(agg, steady(0, 2000));
    expect(agg.summary(100)).toBeNull();
    expect(agg.summary(999)).toBeNull();
  });

  it("describes a steady stream", () => {
    const agg = new FpsAggregator();
    run(agg, steady(0, 8000));
    const s = agg.summary(100)!;
    expect(s).toMatchObject({ frames: 250, avgFps: 50, low1Fps: 50, low01Fps: 50, medianFrameMs: 20, p99FrameMs: 20, stutters: 0 });
    expect(s.durationMs).toBeCloseTo(5000, 6);
  });

  it("returns a copy of the histogram", () => {
    const agg = new FpsAggregator();
    run(agg, steady(0, 8000));
    const s = agg.summary(100)!;
    s.histogram.counts[0] = 999;
    expect(agg.summary(100)!.histogram.counts[0]).toBe(0);
  });

  it("starts over after reset", () => {
    const agg = new FpsAggregator();
    run(agg, steady(0, 8000));
    agg.reset();
    expect(agg.summary(100)).toBeNull();
    expect(agg.stats()).toEqual({ framesCounted: 0, framesInWarmup: 0, lateFrames: 0, framesInDroppedStreams: 0 });
    expect(agg.streamsInfo()).toEqual([]);
  });
});
