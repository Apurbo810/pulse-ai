// apps/desktop/src/features/fps/histogram.ts

import type { FrameHistogram } from "@/types/fps";

export const FINE_WIDTH_MS = 0.25;
export const FINE_MAX_MS = 50;
export const FINE_BUCKETS = 200;
export const COARSE_WIDTH_MS = 1;
export const COARSE_MAX_MS = 250;
export const COARSE_BUCKETS = 200;
export const OVERFLOW_INDEX = FINE_BUCKETS + COARSE_BUCKETS;
export const BUCKET_COUNT = OVERFLOW_INDEX + 1;

export function createHistogram(): FrameHistogram {
  return { counts: new Array<number>(BUCKET_COUNT).fill(0), sums: new Array<number>(BUCKET_COUNT).fill(0) };
}

/** Bucket for a frame time, or -1 when the value cannot be a frame time. */
export function bucketIndex(ms: number): number {
  if (!Number.isFinite(ms) || ms <= 0) return -1;
  if (ms < FINE_MAX_MS) return Math.floor(ms / FINE_WIDTH_MS);
  if (ms < COARSE_MAX_MS) return FINE_BUCKETS + Math.floor((ms - FINE_MAX_MS) / COARSE_WIDTH_MS);
  return OVERFLOW_INDEX;
}

/** Returns false (and changes nothing) for a value that is not a frame time. */
export function addFrame(h: FrameHistogram, ms: number): boolean {
  const i = bucketIndex(ms);
  if (i < 0) return false;
  h.counts[i] += 1;
  h.sums[i] += ms;
  return true;
}

export function mergeHistograms(a: FrameHistogram, b: FrameHistogram): FrameHistogram {
  const out = createHistogram();
  for (let i = 0; i < BUCKET_COUNT; i += 1) {
    out.counts[i] = a.counts[i] + b.counts[i];
    out.sums[i] = a.sums[i] + b.sums[i];
  }
  return out;
}

export function cloneHistogram(h: FrameHistogram): FrameHistogram {
  return { counts: [...h.counts], sums: [...h.sums] };
}

export function histogramTotals(h: FrameHistogram): { frames: number; sumMs: number } {
  let frames = 0;
  let sumMs = 0;
  for (let i = 0; i < BUCKET_COUNT; i += 1) {
    frames += h.counts[i];
    sumMs += h.sums[i];
  }
  return { frames, sumMs };
}

/** Frames divided by total frame time. null when there are no frames. */
export function averageFps(h: FrameHistogram): number | null {
  const { frames, sumMs } = histogramTotals(h);
  return frames > 0 && sumMs > 0 ? (1000 * frames) / sumMs : null;
}

/**
 * "1 % low" FPS: the average of the slowest `fraction` of frames, as FPS.
 * At least one frame is used. null when there are no frames.
 */
export function lowFps(h: FrameHistogram, fraction = 0.01): number | null {
  const { frames } = histogramTotals(h);
  if (frames === 0) return null;

  const wanted = Math.max(1, Math.floor(frames * fraction));
  let remaining = wanted;
  let worstSum = 0;

  for (let i = BUCKET_COUNT - 1; i >= 0 && remaining > 0; i -= 1) {
    const count = h.counts[i];
    if (count === 0) continue;
    const take = Math.min(remaining, count);
    // The exact total of the bucket, scaled when only some of its frames count
    worstSum += h.sums[i] * (take / count);
    remaining -= take;
  }

  return worstSum > 0 ? (1000 * wanted) / worstSum : null;
}

/** Nearest-rank percentile of the frame times (p from 0 to 1). null when empty. */
export function percentileMs(h: FrameHistogram, p: number): number | null {
  const { frames } = histogramTotals(h);
  if (frames === 0 || !Number.isFinite(p)) return null;

  const rank = Math.min(frames, Math.max(1, Math.ceil(Math.min(1, Math.max(0, p)) * frames)));
  let seen = 0;
  for (let i = 0; i < BUCKET_COUNT; i += 1) {
    seen += h.counts[i];
    if (seen >= rank) return h.sums[i] / h.counts[i]; // the bucket's own average
  }
  return null;
}

/** Rounds the sums, so a saved histogram stays small. */
export function serializeHistogram(h: FrameHistogram): FrameHistogram {
  return { counts: [...h.counts], sums: h.sums.map((s) => Math.round(s * 1000) / 1000) };
}

/** Checks a histogram read from a file or from the renderer. null if it is not valid. */
export function parseHistogram(value: unknown): FrameHistogram | null {
  if (!value || typeof value !== "object") return null;
  const { counts, sums } = value as Record<string, unknown>;
  if (!Array.isArray(counts) || !Array.isArray(sums)) return null;
  if (counts.length !== BUCKET_COUNT || sums.length !== BUCKET_COUNT) return null;

  for (let i = 0; i < BUCKET_COUNT; i += 1) {
    const c = counts[i];
    const s = sums[i];
    if (typeof c !== "number" || !Number.isInteger(c) || c < 0) return null;
    if (typeof s !== "number" || !Number.isFinite(s) || s < 0) return null;
    if ((c === 0) !== (s === 0)) return null; // a bucket with frames has time, and the reverse
  }
  return { counts: [...(counts as number[])], sums: [...(sums as number[])] };
}
