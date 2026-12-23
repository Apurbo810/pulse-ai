// apps/desktop/src/features/fps/__tests__/histogram.test.ts

import { describe, expect, it } from "vitest";

import {
  BUCKET_COUNT,
  OVERFLOW_INDEX,
  addFrame,
  averageFps,
  bucketIndex,
  createHistogram,
  histogramTotals,
  lowFps,
  mergeHistograms,
  parseHistogram,
  percentileMs,
  serializeHistogram,
} from "../histogram";
import { CsvFrameStream } from "../csv";
import { readFixture } from "./helpers";

function from(frames: number[]) {
  const h = createHistogram();
  for (const f of frames) addFrame(h, f);
  return h;
}

/** The exact answer, from the sorted frame times. */
function exactLow(frames: number[], fraction: number): number {
  const sorted = [...frames].sort((a, b) => a - b);
  const k = Math.max(1, Math.floor(sorted.length * fraction));
  const worst = sorted.slice(-k);
  return (1000 * k) / worst.reduce((a, b) => a + b, 0);
}

describe("bucketIndex", () => {
  it.each([
    [0.1, 0],
    [0.2499, 0],
    [0.25, 1],
    [16.67, 66],
    [49.9999, 199],
    [50, 200],
    [50.9999, 200],
    [51, 201],
    [249.999, 399],
    [250, OVERFLOW_INDEX],
    [1e9, OVERFLOW_INDEX],
  ])("puts %f ms in bucket %i", (ms, index) => {
    expect(bucketIndex(ms)).toBe(index);
  });

  it("rejects values that cannot be frame times", () => {
    for (const bad of [0, -1, NaN, Infinity, -Infinity]) expect(bucketIndex(bad)).toBe(-1);
  });
});

describe("addFrame", () => {
  it("counts frames and their exact time", () => {
    const h = from([16, 17, 16.5]);
    expect(histogramTotals(h)).toEqual({ frames: 3, sumMs: 49.5 });
  });

  it("ignores values that are not frame times", () => {
    const h = createHistogram();
    expect(addFrame(h, NaN)).toBe(false);
    expect(addFrame(h, 0)).toBe(false);
    expect(histogramTotals(h)).toEqual({ frames: 0, sumMs: 0 });
  });
});

describe("statistics", () => {
  it("are null for an empty histogram", () => {
    const h = createHistogram();
    expect(averageFps(h)).toBeNull();
    expect(lowFps(h)).toBeNull();
    expect(percentileMs(h, 0.5)).toBeNull();
  });

  it("average FPS is frames divided by total time, not an average of FPS values", () => {
    // 99 frames at 10 ms and one at 100 ms: 100 frames in 1090 ms
    const h = from([...Array(99).fill(10), 100]);
    expect(averageFps(h)).toBeCloseTo(91.743, 2);
  });

  it("1 % low is the average of the slowest 1 % of frames", () => {
    const h = from([...Array(99).fill(10), 100]);
    expect(lowFps(h, 0.01)).toBeCloseTo(10, 6); // the one 100 ms frame
    expect(lowFps(h, 0.001)).toBeCloseTo(10, 6); // at least one frame is always used
  });

  it("uses part of a bucket when only some of its frames count", () => {
    // 4 frames in one bucket (20.0 to 20.25 ms), the worst 25 % is one frame
    const h = from([20.1, 20.1, 20.1, 20.1]);
    expect(lowFps(h, 0.25)).toBeCloseTo(1000 / 20.1, 6);
  });

  it("percentile uses the nearest rank", () => {
    const h = from([...Array(99).fill(10), 100]);
    expect(percentileMs(h, 0.5)).toBeCloseTo(10, 6);
    expect(percentileMs(h, 0.99)).toBeCloseTo(10, 6); // rank 99 of 100
    expect(percentileMs(h, 1)).toBeCloseTo(100, 6);
    expect(percentileMs(h, Number.NaN)).toBeNull();
  });

  it("handles frames in the overflow bucket with their real time", () => {
    const h = from([16, 16, 16, 900]);
    expect(lowFps(h, 0.25)).toBeCloseTo(1000 / 900, 6);
  });

  it("stays close to the exact answer on the real CS2 capture", () => {
    const stream = new CsvFrameStream();
    const frames = stream.push(readFixture("cs2.csv")).map((r) => r.frameMs);
    const h = from(frames);

    for (const fraction of [0.01, 0.001]) {
      const exact = exactLow(frames, fraction);
      expect(Math.abs(lowFps(h, fraction)! - exact) / exact).toBeLessThan(0.005);
    }
    expect(averageFps(h)!).toBeCloseTo((1000 * frames.length) / frames.reduce((a, b) => a + b, 0), 9);
  });
});

describe("mergeHistograms", () => {
  it("equals one histogram built from all the frames", () => {
    const a = [10, 12, 14, 300];
    const b = [11, 13, 400, 16.6];
    const merged = mergeHistograms(from(a), from(b));
    const together = from([...a, ...b]);
    expect(merged.counts).toEqual(together.counts);
    merged.sums.forEach((s, i) => expect(s).toBeCloseTo(together.sums[i], 9));
  });

  it("does not change its inputs", () => {
    const a = from([10]);
    mergeHistograms(a, from([20]));
    expect(histogramTotals(a).frames).toBe(1);
  });
});

describe("serialize and parse", () => {
  it("survives a trip through JSON", () => {
    const h = from([16.6667, 16.6667, 40.123456]);
    const back = parseHistogram(JSON.parse(JSON.stringify(serializeHistogram(h))));
    expect(back).not.toBeNull();
    expect(back!.counts).toEqual(h.counts);
    expect(histogramTotals(back!).sumMs).toBeCloseTo(histogramTotals(h).sumMs, 2);
  });

  it("rounds the sums to three decimals", () => {
    const s = serializeHistogram(from([16.123456789]));
    expect(s.sums[bucketIndex(16.123456789)]).toBe(16.123);
  });

  it("is small when written as JSON", () => {
    expect(JSON.stringify(serializeHistogram(createHistogram())).length).toBeLessThan(4000);
  });

  it("rejects anything that is not a valid histogram", () => {
    const good = serializeHistogram(from([16.6]));
    const bad = (mutate: (h: { counts: unknown[]; sums: unknown[] }) => void) => {
      const copy = { counts: [...good.counts] as unknown[], sums: [...good.sums] as unknown[] };
      mutate(copy);
      return parseHistogram(copy);
    };

    expect(parseHistogram(good)).not.toBeNull();
    expect(parseHistogram(null)).toBeNull();
    expect(parseHistogram("text")).toBeNull();
    expect(parseHistogram({ counts: [], sums: [] })).toBeNull();
    expect(parseHistogram({ counts: new Array(BUCKET_COUNT).fill(0) })).toBeNull();
    expect(bad((h) => (h.counts[0] = -1))).toBeNull();
    expect(bad((h) => (h.counts[0] = 1.5))).toBeNull();
    expect(bad((h) => (h.sums[0] = "x"))).toBeNull();
    expect(bad((h) => (h.sums[0] = Infinity))).toBeNull();
    expect(bad((h) => (h.counts[3] = 2))).toBeNull(); // frames with no time
    expect(bad((h) => (h.sums[3] = 5))).toBeNull(); // time with no frames
  });

  it("returns a copy, not the object it was given", () => {
    const good = serializeHistogram(from([16.6]));
    const back = parseHistogram(good)!;
    back.counts[0] = 99;
    expect(good.counts[0]).toBe(0);
  });
});
