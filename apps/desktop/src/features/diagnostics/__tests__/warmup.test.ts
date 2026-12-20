// apps/desktop/src/features/diagnostics/__tests__/warmup.test.ts

import { describe, expect, it } from "vitest";

import { WARMUP_SAMPLES, withoutWarmup } from "../warmup";

describe("withoutWarmup", () => {
  it("drops the first samples of a normal recording", () => {
    const list = Array.from({ length: 12 }, (_, i) => i);
    expect(withoutWarmup(list)).toEqual(list.slice(WARMUP_SAMPLES));
  });

  it("keeps short recordings whole", () => {
    const list = [1, 2, 3, 4, 5, 6, 7, 8, 9];
    expect(withoutWarmup(list)).toBe(list);
  });

  it("starts trimming at 10 samples", () => {
    expect(withoutWarmup(Array.from({ length: 10 }, (_, i) => i))).toHaveLength(8);
  });

  it("handles an empty list", () => {
    expect(withoutWarmup([])).toEqual([]);
  });
});