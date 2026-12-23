// apps/desktop/src/features/fps/__tests__/helpers.ts

import { readFileSync } from "node:fs";

import type { FrameRow } from "@/types/fps";

export const readFixture = (name: string): string =>
  readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8");

/** Cuts text into chunks of the given sizes, repeating the list. Joined, they equal the text. */
export function chunk(text: string, sizes: number[]): string[] {
  const out: string[] = [];
  let at = 0;
  for (let i = 0; at < text.length; i += 1) {
    const size = sizes[i % sizes.length];
    out.push(text.slice(at, at + size));
    at += size;
  }
  return out;
}

export interface MakeFramesOptions {
  pid?: number;
  app?: string;
  swapChain?: string | null;
  mode?: string | null;
}

/** Frames of equal length from `fromMs` up to (not including) `toMs`. */
export function makeFrames(fromMs: number, toMs: number, frameMs: number, o: MakeFramesOptions = {}): FrameRow[] {
  const rows: FrameRow[] = [];
  for (let t = fromMs; t < toMs; t += frameMs) {
    rows.push({
      application: o.app ?? "game.exe",
      processId: o.pid ?? 100,
      swapChain: o.swapChain === undefined ? "0xA" : o.swapChain,
      timeMs: t,
      frameMs,
      presentMode: o.mode === undefined ? "Hardware: Independent Flip" : o.mode,
    });
  }
  return rows;
}
