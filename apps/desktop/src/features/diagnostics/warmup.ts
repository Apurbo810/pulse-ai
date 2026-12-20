// apps/desktop/src/features/diagnostics/warmup.ts

// The first samples of a recording are distorted: the recorder is starting up
// and the Windows counters have not reported yet.
export const WARMUP_SAMPLES = 2;
const MIN_SAMPLES_TO_TRIM = 10; // in a shorter recording every sample counts

/** The samples that count towards statistics and the diagnosis. */
export function withoutWarmup<T>(samples: T[]): T[] {
  return samples.length >= MIN_SAMPLES_TO_TRIM ? samples.slice(WARMUP_SAMPLES) : samples;
}