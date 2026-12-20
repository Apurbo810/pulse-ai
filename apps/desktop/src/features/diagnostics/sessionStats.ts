// apps/desktop/src/features/diagnostics/sessionStats.ts

import type { Sample } from "@/types/diagnostics";

import { METRICS, seriesStats, type Point, type SeriesStats } from "./chartData";
import { withoutWarmup } from "./warmup";

export interface SessionSummary {
  sampleCount: number;
  durationSec: number;
  metrics: Record<string, SeriesStats | null>; // keyed by METRICS key
}

export function summarizeSession(samples: Sample[]): SessionSummary {
  const steady = withoutWarmup(samples);
  const metrics: Record<string, SeriesStats | null> = {};
  for (const def of METRICS) metrics[def.key] = seriesStats(steady.map(def.pick));

  const durationSec =
    samples.length > 1 ? (samples[samples.length - 1].t - samples[0].t) / 1000 : 0;

  return { sampleCount: samples.length, durationSec, metrics };
}

export interface MetricChange {
  key: string;
  label: string;
  unit: string;
  digits: number;
  a: SeriesStats | null;
  b: SeriesStats | null;
  avgDelta: number | null; // b minus a
  avgPercent: number | null; // change of the average, relative to a
  maxDelta: number | null;
}

/** a is the earlier session, b the later one. Changes are b compared with a. */
export function compareSummaries(a: SessionSummary, b: SessionSummary): MetricChange[] {
  return METRICS.map((def) => {
    const sa = a.metrics[def.key] ?? null;
    const sb = b.metrics[def.key] ?? null;
    const avgDelta = sa && sb ? sb.avg - sa.avg : null;

    return {
      key: def.key,
      label: def.label,
      unit: def.unit,
      digits: def.digits,
      a: sa,
      b: sb,
      avgDelta,
      avgPercent: avgDelta !== null && sa && sa.avg > 0 ? (avgDelta / sa.avg) * 100 : null,
      maxDelta: sa && sb ? sb.max - sa.max : null,
    };
  });
}

export interface OverlayPoint {
  t: number; // seconds since each session's own start
  a: number | null;
  b: number | null;
}

/** Puts two series on one time axis (seconds since each session started). */
export function overlaySeries(a: Point[], b: Point[]): OverlayPoint[] {
  const key = (t: number) => Math.round(t * 10) / 10;
  const merged = new Map<number, OverlayPoint>();

  for (const p of a) merged.set(key(p.t), { t: key(p.t), a: p.value, b: null });
  for (const p of b) {
    const k = key(p.t);
    const existing = merged.get(k);
    if (existing) existing.b = p.value;
    else merged.set(k, { t: k, a: null, b: p.value });
  }

  return [...merged.values()].sort((x, y) => x.t - y.t);
}

/** "▲ +3 % (+5 %)", or "no change" when the change rounds to zero. */
export function formatChange(
  delta: number | null,
  percent: number | null,
  digits: number,
  unit: string
): string {
  if (delta === null) return "—";

  const rounded = Number(delta.toFixed(digits));
  if (rounded === 0) return "no change";

  const arrow = rounded > 0 ? "▲" : "▼";
  const sign = rounded > 0 ? "+" : "";
  const share =
    percent !== null && Math.round(percent) !== 0
      ? ` (${percent > 0 ? "+" : ""}${Math.round(percent)} %)`
      : "";

  return `${arrow} ${sign}${rounded.toFixed(digits)} ${unit}${share}`;
}