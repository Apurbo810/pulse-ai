// apps/desktop/src/features/diagnostics/__tests__/sessionStats.test.ts

import { describe, expect, it } from "vitest";

import type { Sample } from "@/types/diagnostics";
import { compareSummaries, formatChange, overlaySeries, summarizeSession } from "../sessionStats";

function sample(t: number, cpu: number | null, gpu: number | null = null): Sample {
  return {
    t,
    cpu: { usage: cpu, perCore: [], performancePercent: null, temperatureC: null, voltageV: null },
    memory: { usedPercent: null, usedMB: null, pageFileUsedPercent: null },
    gpu: { usage: gpu, temperatureC: null, powerW: null, coreClockMHz: null, memoryUsedMB: null, throttleReasons: null },
    disk: { activePercent: null, queueLength: null },
    network: { downBytesPerSec: null, upBytesPerSec: null },
    topProcesses: [],
  };
}

describe("summarizeSession", () => {
  it("summarizes every metric and the length", () => {
    const s = summarizeSession([sample(0, 10), sample(2000, 30), sample(4000, null)]);
    expect(s.sampleCount).toBe(3);
    expect(s.durationSec).toBe(4);
    expect(s.metrics.cpu).toEqual({ count: 2, min: 10, avg: 20, max: 30 });
    expect(s.metrics.memory).toBeNull();
  });

  it("handles an empty session", () => {
    expect(summarizeSession([])).toMatchObject({ sampleCount: 0, durationSec: 0 });
  });

  it("leaves start-up samples out of the statistics but counts them in the length", () => {
    const samples = Array.from({ length: 12 }, (_, i) => sample(i * 2000, i < 2 ? 100 : 10));
    const s = summarizeSession(samples);
    expect(s.sampleCount).toBe(12);
    expect(s.durationSec).toBe(22);
    expect(s.metrics.cpu).toEqual({ count: 10, min: 10, avg: 10, max: 10 });
  });
});

describe("compareSummaries", () => {
  const a = summarizeSession([sample(0, 20, 10), sample(2000, 20, 10)]);
  const b = summarizeSession([sample(0, 30, null), sample(2000, 50, null)]);
  const rows = compareSummaries(a, b);
  const row = (key: string) => rows.find((r) => r.key === key)!;

  it("reports the change of b compared with a", () => {
    expect(row("cpu")).toMatchObject({ avgDelta: 20, avgPercent: 100, maxDelta: 30 });
  });

  it("gives no change when a metric is missing in either session", () => {
    expect(row("gpu").avgDelta).toBeNull();
    expect(row("gpu").avgPercent).toBeNull();
    expect(row("memory").a).toBeNull();
  });

  it("does not divide by zero", () => {
    const zero = summarizeSession([sample(0, 0)]);
    const some = summarizeSession([sample(0, 40)]);
    const cpu = compareSummaries(zero, some).find((r) => r.key === "cpu")!;
    expect(cpu.avgDelta).toBe(40);
    expect(cpu.avgPercent).toBeNull();
  });

  it("covers every chart metric", () => {
    expect(rows.length).toBeGreaterThanOrEqual(7);
  });
});

describe("overlaySeries", () => {
  it("lines up points by time and sorts them", () => {
    const out = overlaySeries(
      [{ t: 0, value: 1 }, { t: 2, value: 2 }],
      [{ t: 2, value: 20 }, { t: 4, value: 40 }]
    );
    expect(out).toEqual([
      { t: 0, a: 1, b: null },
      { t: 2, a: 2, b: 20 },
      { t: 4, a: null, b: 40 },
    ]);
  });

  it("ignores tiny time differences", () => {
    const out = overlaySeries([{ t: 2.01, value: 1 }], [{ t: 1.99, value: 9 }]);
    expect(out).toEqual([{ t: 2, a: 1, b: 9 }]);
  });
});

describe("formatChange", () => {
  it("shows nothing for a missing change", () => {
    expect(formatChange(null, null, 0, "%")).toBe("—");
  });

  it("says no change when the difference rounds to zero, never -0", () => {
    expect(formatChange(-0.3, -0.4, 0, "%")).toBe("no change");
    expect(formatChange(0.04, 0.2, 1, "°C")).toBe("no change");
  });

  it("shows direction, size and percentage", () => {
    expect(formatChange(3.2, 5.4, 0, "%")).toBe("▲ +3 % (+5 %)");
    expect(formatChange(-7.1, -46, 0, "%")).toBe("▼ -7 % (-46 %)");
  });

  it("leaves out a percentage that rounds to zero or is unknown", () => {
    expect(formatChange(2, null, 0, "%")).toBe("▲ +2 %");
    expect(formatChange(2, 0.2, 0, "%")).toBe("▲ +2 %");
  });
});