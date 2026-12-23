// apps/desktop/src/types/fps.ts

/** One presented frame, as read from a PresentMon CSV row. */
export interface FrameRow {
  application: string;
  processId: number;
  swapChain: string | null;
  timeMs: number; // TimeInMs: relative to the start of the PresentMon trace
  frameMs: number; // MsBetweenPresents
  presentMode: string | null;
}

/** One second of frames from one swap chain of one process. */
export interface FpsSecond {
  processId: number;
  application: string;
  swapChain: string | null;
  startMs: number; // window start, on the TimeInMs scale
  t: number | null; // startMs on the wall clock, when the aggregator has an anchor
  frames: number;
  fps: number | null; // null for the last, incomplete window of a capture
  avgFrameMs: number;
  p99FrameMs: number; // nearest-rank 99th percentile of this window's frames
  maxFrameMs: number;
  stutters: number;
  presentMode: string | null; // the most common one in the window
  partial: boolean;
}

/**
 * Frame-time histogram: 0.25 ms buckets up to 50 ms, 1 ms buckets up to 250 ms,
 * and one overflow bucket. `sums` holds the exact total frame time per bucket,
 * so low-percentile FPS stays accurate without storing every frame.
 */
export interface FrameHistogram {
  counts: number[];
  sums: number[];
}

export interface FpsSummary {
  processId: number;
  application: string;
  swapChain: string | null;
  frames: number;
  durationMs: number; // total of the counted frame times
  avgFps: number; // frames divided by total frame time
  low1Fps: number; // average of the worst 1 % of frames, as FPS
  low01Fps: number; // same for the worst 0.1 %
  medianFrameMs: number;
  p99FrameMs: number;
  stutters: number;
  histogram: FrameHistogram;
}

export interface FpsStreamInfo {
  processId: number;
  application: string;
  swapChain: string | null;
  frames: number; // frames counted after the warm-up
  lastTimeMs: number;
  dominant: boolean; // the swap chain with the most frames for its process
}
