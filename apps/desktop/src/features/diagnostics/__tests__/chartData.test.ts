// apps/desktop/src/features/diagnostics/__tests__/chartData.test.ts

import { describe, expect, it } from "vitest";

import type { Sample } from "@/types/diagnostics";
import { METRICS, buildMetric, downsample, seriesStats } from "../chartData";

function sample(
  t: number,
  o: { cpu?: number | null; down?: number | null } = {}
): Sample {
  return {
    t,
    cpu: { usage: o.cpu ?? null, perCore: [], performancePercent: null, temperatureC: null, voltageV: null },
    memory: { usedPercent: null, usedMB: null, pageFileUsedPercent: null },
    gpu: { usage: null, temperatureC: null, powerW: null, coreClockMHz: null, memoryUsedMB: null, throttleReasons: null },
    disk: { activePercent: null, queueLength: null },
    network: { downBytesPerSec: o.down ?? null, upBytesPerSec: null },
    topProcesses: [],
  };
}

const cpu = METRICS.find((m) => m.key === "cpu")!;
const network = METRICS.find((m) => m.key === "network")!;

describe("buildMetric", () => {
  it("uses seconds since the first sample and keeps missing readings as gaps", () => {
    const { points } = buildMetric(
      [sample(10_000, { cpu: 5 }), sample(12_000), sample(14_000, { cpu: 9 })],
      cpu
    );
    expect(points).toEqual([
      { t: 0, value: 5 },
      { t: 2, value: null },
      { t: 4, value: 9 },
    ]);
  });

  it("turns bad numbers into gaps", () => {
    const { points } = buildMetric([sample(0, { cpu: NaN }), sample(1000, { cpu: Infinity })], cpu);
    expect(points.map((p) => p.value)).toEqual([null, null]);
  });

  it("handles no samples", () => {
    expect(buildMetric([], cpu)).toEqual({ def: cpu, points: [], stats: null });
  });

  it("treats 0 as a real reading, not a missing one", () => {
    const { stats } = buildMetric([sample(0, { cpu: 0 }), sample(1000, { cpu: 0 })], cpu);
    expect(stats).toEqual({ count: 2, min: 0, avg: 0, max: 0 });
  });

  it("converts network bytes per second to KB/s", () => {
    const { points } = buildMetric([sample(0, { down: 2048 })], network);
    expect(points[0].value).toBe(2);
  });

  it("leaves the first two start-up samples out of the statistics, but still draws them", () => {
    const samples = Array.from({ length: 12 }, (_, i) => sample(i * 1000, { cpu: i < 2 ? 100 : 10 }));
    const { points, stats } = buildMetric(samples, cpu);
    expect(points[0].value).toBe(100);
    expect(stats).toEqual({ count: 10, min: 10, avg: 10, max: 10 });
  });

  it("takes statistics from the raw readings, not the averaged points", () => {
    const samples = Array.from({ length: 1000 }, (_, i) => sample(i * 1000, { cpu: i === 500 ? 100 : 0 }));
    const { points, stats } = buildMetric(samples, cpu, 100);
    expect(points.length).toBeLessThanOrEqual(100);
    expect(stats?.max).toBe(100); // the spike is still reported
  });

  it("caps disk active time at 100 %, like Task Manager", () => {
    const disk = METRICS.find((m) => m.key === "disk")!;
    const high = { ...sample(0), disk: { activePercent: 619, queueLength: null } };
    const { points, stats } = buildMetric([high, { ...sample(1000), disk: { activePercent: 30, queueLength: null } }], disk);
    expect(points.map((p) => p.value)).toEqual([100, 30]);
    expect(stats?.max).toBe(100);
  });
});

describe("seriesStats", () => {
  it("ignores missing readings", () => {
    expect(seriesStats([10, null, 30])).toEqual({ count: 2, min: 10, avg: 20, max: 30 });
  });

  it("is null when nothing was reported", () => {
    expect(seriesStats([null, null])).toBeNull();
    expect(seriesStats([])).toBeNull();
  });
});

describe("downsample", () => {
  it("averages buckets and leaves all-empty buckets empty", () => {
    const points = [1, 3, null, null, 5, 7].map((value, i) => ({ t: i, value }));
    expect(downsample(points, 3)).toEqual([
      { t: 0, value: 2 },
      { t: 2, value: null },
      { t: 4, value: 6 },
    ]);
  });

  it("returns short series unchanged", () => {
    const points = [{ t: 0, value: 1 }];
    expect(downsample(points, 5)).toBe(points);
  });
});

describe("METRICS", () => {
  it("has a unique key for every chart", () => {
    const keys = METRICS.map((m) => m.key);
    expect(new Set(keys).size).toBe(keys.length);
  });
});