import { describe, expect, it } from "vitest";

import type { ProcessInfo } from "@/types/system";
import { analyzeProcesses } from "../analysisEngine";

const ctx = { totalMemoryMB: 16000, memoryUsagePercent: 50 };

const busy = (pid: number, name: string, path: string): ProcessInfo => ({
  pid,
  name,
  cpu: 90,
  gpu: 95,
  disk: 0,
  memory: 1000,
  executablePath: path,
  isCritical: false,
});

function samples(processes: ProcessInfo[], gamePids?: Set<number>, times = 4) {
  let result = analyzeProcesses(processes, { ...ctx, gamePids });
  for (let i = 1; i < times; i += 1) {
    result = analyzeProcesses(processes, { ...ctx, gamePids });
  }
  return result;
}

describe("running games in the analysis", () => {
  it("still reports a busy ordinary program", () => {
    const result = samples([busy(910001, "tool.exe", "C:\\Program Files\\Tool\\tool.exe")]);
    expect(result.some((a) => a.category === "cpu")).toBe(true);
  });

  it("does not report a game's CPU or GPU use", () => {
    const game = busy(910002, "cs2.exe", "E:\\SteamLibrary\\steamapps\\common\\CS\\cs2.exe");
    const result = samples([game], new Set([910002]));
    expect(result.filter((a) => ["cpu", "gpu", "memory", "disk"].includes(a.category))).toEqual([]);
  });

  it("still checks a game's process for suspicious signs", () => {
    const fake = busy(910003, "svchost.exe", "F:\\SteamLibrary\\steamapps\\common\\Game\\svchost.exe");
    const result = samples([fake], new Set([910003]));
    expect(result.some((a) => a.category === "suspicious")).toBe(true);
  });

  it("works when no games are given", () => {
    expect(() => analyzeProcesses([], ctx)).not.toThrow();
  });
});
