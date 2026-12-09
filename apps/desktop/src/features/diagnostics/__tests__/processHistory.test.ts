// apps/desktop/src/features/diagnostics/__tests__/processHistory.test.ts

import { describe, expect, it } from "vitest";

import type { Sample, TopProcessSample } from "@/types/diagnostics";
import { summarizeProcesses } from "../processHistory";

const proc = (
  name: string,
  cpu = 0,
  memoryMB = 0,
  gpu = 0,
  diskMBps = 0
): TopProcessSample => ({ pid: 1, name, cpu, memoryMB, gpu, diskMBps });

const sample = (...topProcesses: TopProcessSample[]): Sample =>
  ({ t: 0, topProcesses }) as unknown as Sample;

describe("summarizeProcesses", () => {
  it("returns nothing when no sample has a process list", () => {
    expect(summarizeProcesses([sample(), sample()])).toEqual({
      totalSnapshots: 0,
      processes: [],
    });
    expect(summarizeProcesses([])).toEqual({ totalSnapshots: 0, processes: [] });
  });

  it("averages over the snapshots a process appeared in", () => {
    const result = summarizeProcesses([
      sample(proc("a.exe", 10, 100), proc("b.exe", 1, 10)),
      sample(proc("a.exe", 30, 300)),
      sample(), // no list, not counted
    ]);

    expect(result.totalSnapshots).toBe(2);
    const a = result.processes.find((p) => p.name === "a.exe")!;
    expect(a).toMatchObject({ snapshots: 2, avgCpu: 20, maxCpu: 30, avgMemoryMB: 200, maxMemoryMB: 300 });
    expect(a.appearedShare).toBe(1);
    expect(result.processes.find((p) => p.name === "b.exe")!.appearedShare).toBe(0.5);
  });

  it("adds processes with the same name together in one snapshot", () => {
    const result = summarizeProcesses([
      sample(proc("Edge.exe", 5, 200), proc("edge.exe", 7, 300), proc("EDGE.EXE", 3, 100)),
    ]);

    expect(result.processes).toHaveLength(1);
    expect(result.processes[0]).toMatchObject({
      name: "Edge.exe",
      maxInstances: 3,
      avgCpu: 15,
      avgMemoryMB: 600,
    });
  });

  it("keeps the peak GPU and disk, and caps GPU at 100", () => {
    const result = summarizeProcesses([
      sample(proc("game.exe", 2, 1000, 80, 0)),
      sample(proc("game.exe", 2, 1000, 70, 30)),
      sample(proc("game.exe", 2, 1000, 60, 5), proc("game.exe", 2, 1000, 60, 5)),
    ]);

    expect(result.processes[0].maxGpu).toBe(100); // 60 + 60 capped
    expect(result.processes[0].maxDiskMBps).toBe(30);
  });

  it("ranks the heaviest process first", () => {
    const result = summarizeProcesses([
      sample(proc("idle.exe", 1, 5000), proc("cpu.exe", 40, 100), proc("game.exe", 5, 100, 90)),
    ]);
    expect(result.processes.map((p) => p.name)).toEqual(["game.exe", "cpu.exe", "idle.exe"]);
  });

  it("respects the limit and ignores bad values", () => {
    const many = Array.from({ length: 30 }, (_, i) => proc(`p${i}.exe`, i));
    const result = summarizeProcesses([sample(...many, proc("bad.exe", NaN, NaN)), sample(proc("  ", 50))], 5);

    expect(result.processes).toHaveLength(5);
    expect(result.processes.every((p) => Number.isFinite(p.load))).toBe(true);
    expect(result.processes.some((p) => p.name === "")).toBe(false);
  });
});