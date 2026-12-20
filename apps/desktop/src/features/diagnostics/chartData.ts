// apps/desktop/src/features/diagnostics/chartData.ts

import type { Reading, Sample } from "@/types/diagnostics";
import { withoutWarmup } from "./warmup";

export interface Point {
  t: number; // seconds since the first sample
  value: number | null; // null = no reading, shown as a gap
}

export interface SeriesStats {
  count: number;
  min: number;
  avg: number;
  max: number;
}

export interface MetricDef {
  key: string;
  label: string;
  unit: string;
  axis: "percent" | "auto"; // percent charts always show at least 0 to 100
  color: string;
  digits: number;
  pick: (sample: Sample) => Reading;
}

export const METRICS: MetricDef[] = [
  { key: "cpu", label: "CPU usage", unit: "%", axis: "percent", color: "#2563eb", digits: 0, pick: (s) => s.cpu.usage },
  { key: "cpuClock", label: "CPU clock (% of base speed)", unit: "%", axis: "auto", color: "#0d9488", digits: 0, pick: (s) => s.cpu.performancePercent },
  { key: "memory", label: "Memory used", unit: "%", axis: "percent", color: "#7c3aed", digits: 0, pick: (s) => s.memory.usedPercent },
  { key: "gpu", label: "GPU usage", unit: "%", axis: "percent", color: "#16a34a", digits: 0, pick: (s) => s.gpu.usage },
  { key: "gpuTemp", label: "GPU temperature", unit: "°C", axis: "auto", color: "#dc2626", digits: 0, pick: (s) => s.gpu.temperatureC },
  {
    key: "disk",
    label: "Disk active time",
    unit: "%",
    axis: "percent",
    color: "#ea580c",
    digits: 0,
    // The Windows counter can exceed 100 when the queue is long. Task Manager caps it.
    pick: (s) =>
      s.disk.activePercent === null ? null : Math.min(100, s.disk.activePercent),
  },
  {
    key: "network",
    label: "Network download",
    unit: "KB/s",
    axis: "auto",
    color: "#0891b2",
    digits: 0,
    pick: (s) =>
      s.network.downBytesPerSec === null ? null : s.network.downBytesPerSec / 1024,
  },
];

const finite = (value: Reading): number | null =>
  typeof value === "number" && Number.isFinite(value) ? value : null;

/** Keeps the chart light by averaging neighbouring points. Empty buckets stay empty. */
export function downsample(points: Point[], maxPoints: number): Point[] {
  if (maxPoints < 1 || points.length <= maxPoints) return points;

  const size = Math.ceil(points.length / maxPoints);
  const out: Point[] = [];

  for (let i = 0; i < points.length; i += size) {
    const bucket = points.slice(i, i + size);
    const values = bucket
      .map((p) => p.value)
      .filter((v): v is number => v !== null);

    out.push({
      t: bucket[0].t,
      value: values.length ? values.reduce((a, b) => a + b, 0) / values.length : null,
    });
  }

  return out;
}

/** Min, average and max of the real readings. null when there are none. */
export function seriesStats(values: Reading[]): SeriesStats | null {
  const real = values.map(finite).filter((v): v is number => v !== null);
  if (real.length === 0) return null;

  return {
    count: real.length,
    min: Math.min(...real),
    avg: real.reduce((a, b) => a + b, 0) / real.length,
    max: Math.max(...real),
  };
}

export interface MetricSeries {
  def: MetricDef;
  points: Point[];
  stats: SeriesStats | null; // from the raw readings, not the averaged points
}

export function buildMetric(
  samples: Sample[],
  def: MetricDef,
  maxPoints = 240
): MetricSeries {
  if (samples.length === 0) return { def, points: [], stats: null };

  const start = samples[0].t;
  const raw = samples.map((s) => finite(def.pick(s)));
  const points = samples.map((s, i) => ({ t: (s.t - start) / 1000, value: raw[i] }));

  return { def, points: downsample(points, maxPoints), stats: seriesStats(withoutWarmup(raw)) };
}