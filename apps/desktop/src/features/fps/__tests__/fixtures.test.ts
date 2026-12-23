// apps/desktop/src/features/fps/__tests__/fixtures.test.ts
//
// Real PresentMon 2.6.0 captures from the developer's PC (Ryzen 5 3500X, GTX 1650,
// 59.79 Hz monitor). The expected numbers below were computed separately, in
// Python, from the same CSV files with the same rules (3 s warm-up, one-second
// windows, exact frame times), so they do not come from the code under test.

import { describe, expect, it } from "vitest";

import type { FpsSecond, FrameRow } from "@/types/fps";
import { FpsAggregator } from "../aggregate";
import { CsvFrameStream } from "../csv";
import { chunk, readFixture } from "./helpers";

const parse = (name: string): FrameRow[] => new CsvFrameStream().push(readFixture(name));
const near = (actual: number, expected: number, relative: number) =>
  expect(Math.abs(actual - expected) / expected).toBeLessThan(relative);

function aggregate(rows: FrameRow[], warmupMs?: number) {
  const agg = new FpsAggregator({ warmupMs, anchorMs: 1_700_000_000_000 });
  const closed: FpsSecond[] = rows.flatMap((r) => agg.add(r));
  return { agg, closed, partial: agg.flush() };
}

describe("CS2 capture (cs2.exe, PID 21872, 20 s)", () => {
  const rows = parse("cs2.csv");
  const { agg, closed, partial } = aggregate(rows);
  const s = agg.summary(21872)!;

  it("skips the slow start and counts the rest", () => {
    expect(rows).toHaveLength(1182);
    expect(agg.stats()).toMatchObject({ framesInWarmup: 112, framesCounted: 1070, lateFrames: 0 });
  });

  it("gives the frame count of every second", () => {
    expect(closed.map((w) => w.frames)).toEqual([64, 64, 63, 64, 63, 64, 64, 63, 64, 63, 62, 64, 63, 64, 64, 64]);
    expect(closed.every((w) => !w.partial && w.fps === w.frames)).toBe(true);
    expect(closed[0].startMs).toBeCloseTo(3139.9668, 3);
    expect(closed[0].t).toBeCloseTo(1_700_000_000_000 + 3139.9668, 3);
    expect(partial).toHaveLength(1);
    expect(partial[0]).toMatchObject({ frames: 53, fps: null, partial: true });
  });

  it("reports the summary the independent computation found", () => {
    expect(s.frames).toBe(1070);
    expect(s.avgFps).toBeCloseTo(63.515, 2);
    expect(s.durationMs).toBeCloseTo(16846.42, 1);
    near(s.low1Fps, 41.487, 0.005);
    near(s.low01Fps, 23.246, 0.01);
    expect(Math.abs(s.medianFrameMs - 15.649)).toBeLessThan(0.15);
    expect(Math.abs(s.p99FrameMs - 19.522)).toBeLessThan(0.3);
    expect(s.stutters).toBe(1);
    expect(s).toMatchObject({ application: "cs2.exe", swapChain: "0x16684EA3140" });
  });

  it("shows why the warm-up is skipped: without it the 1 % low collapses", () => {
    const raw = aggregate(rows, 0).agg.summary(21872)!;
    near(raw.low1Fps, 8.709, 0.01);
    expect(raw.low1Fps).toBeLessThan(s.low1Fps / 4);
  });

  it("finds the present mode", () => {
    expect(closed.at(-1)!.presentMode).toBe("Hardware: Independent Flip");
  });

  it("gives the same result when the text arrives in small chunks", () => {
    const stream = new CsvFrameStream();
    const chunked = chunk(readFixture("cs2.csv"), [4096]).flatMap((c) => stream.push(c));
    const again = aggregate(chunked).agg.summary(21872)!;
    expect(again).toEqual(s);
  });
});

describe("Dead by Daylight excerpt (first 500 rows, PID 13096)", () => {
  const rows = parse("dbd-excerpt.csv");
  const { agg, closed, partial } = aggregate(rows);
  const s = agg.summary(rows[0].processId)!;

  it("matches the independent computation", () => {
    expect(rows).toHaveLength(500);
    expect(closed.map((w) => w.frames)).toEqual([60, 60, 60, 57, 60]);
    expect(partial[0].frames).toBe(22);
    expect(s.frames).toBe(319);
    expect(s.avgFps).toBeCloseTo(59.349, 2);
    near(s.low1Fps, 20.027, 0.01);
    expect(Math.abs(s.medianFrameMs - 16.638)).toBeLessThan(0.15);
    expect(s.stutters).toBe(1);
  });
});

describe("both games in one stream", () => {
  const cs2 = parse("cs2.csv");
  const dbd = parse("dbd-excerpt.csv");
  const merged = [...cs2, ...dbd].sort((a, b) => a.timeMs - b.timeMs);
  const { agg } = aggregate(merged);

  it("keeps each game's statistics the same as when it is read alone", () => {
    expect(agg.summary(cs2[0].processId)).toEqual(aggregate(cs2).agg.summary(cs2[0].processId));
    expect(agg.summary(dbd[0].processId)).toEqual(aggregate(dbd).agg.summary(dbd[0].processId));
  });

  it("sees two streams and picks the game that is still presenting", () => {
    expect(agg.streamsInfo().filter((s) => s.dominant)).toHaveLength(2);
    // The excerpt of Dead by Daylight ends about 11 s before the CS2 capture
    expect(agg.primary()).toBe(cs2[0].processId);
  });
});
