// apps/desktop/src/features/diagnostics/__tests__/diagnosis.test.ts

import { describe, expect, it } from "vitest";

import type {
  CrashEvent,
  CrashHistory,
  DiagnosisReport,
  Sample,
  SessionMeta,
  TopProcessSample,
} from "@/types/diagnostics";
import { diagnose } from "../diagnosis";

const SENSORS = [
  "cpuUsage", "cpuPerformance", "cpuTemperature", "cpuVoltage", "memory", "pageFile",
  "gpuUsage", "gpuTemperature", "gpuPower", "gpuClock", "diskActivity", "diskQueue", "network",
] as const;

function session(disks: SessionMeta["hardware"]["disks"] = []): SessionMeta {
  const sensors = Object.fromEntries(
    SENSORS.map((k) => [k, k !== "cpuTemperature" && k !== "cpuVoltage"])
  ) as SessionMeta["sensors"];

  return {
    id: "s1", reason: "manual", startedAt: 0, endedAt: 60_000, state: "completed",
    intervalMs: 2000, sampleCount: 0, isAdmin: false, sensors, appVersion: "t",
    hardware: { cpuName: "CPU", cpuCores: 6, cpuBaseGHz: 3.6, ramTotalMB: 16000, gpuName: "GPU", disks, powerPlan: "Balanced" },
  };
}

interface Opts {
  cpu?: number; clock?: number; mem?: number; page?: number; gpu?: number;
  temp?: number; flags?: number; disk?: number; queue?: number; top?: TopProcessSample[];
}

function sample(i: number, o: Opts = {}): Sample {
  return {
    t: i * 2000,
    cpu: { usage: o.cpu ?? 20, perCore: [], performancePercent: o.clock ?? 105, temperatureC: null, voltageV: null },
    memory: { usedPercent: o.mem ?? 50, usedMB: null, pageFileUsedPercent: o.page ?? null },
    gpu: { usage: o.gpu ?? 10, temperatureC: o.temp ?? 50, powerW: null, coreClockMHz: null, memoryUsedMB: null, throttleReasons: o.flags ?? null },
    disk: { activePercent: o.disk ?? 2, queueLength: o.queue ?? 0.1 },
    network: { downBytesPerSec: null, upBytesPerSec: null },
    topProcesses: o.top ?? [],
  };
}

const run = (n: number, o: Opts = {}) => Array.from({ length: n }, (_, i) => sample(i, o));
const ids = (r: DiagnosisReport) => r.findings.map((f) => f.id);
const find = (r: DiagnosisReport, id: string) => r.findings.find((f) => f.id === id);
const proc = (name: string, over: Partial<TopProcessSample> = {}): TopProcessSample =>
  ({ pid: 1, name, cpu: 0, memoryMB: 0, gpu: 0, diskMBps: 0, ...over });

function crashHistory(events: CrashEvent[]): CrashHistory {
  const counts = { "unexpected-shutdown": 0, bluescreen: 0, "hardware-error": 0, "app-crash": 0 };
  for (const e of events) counts[e.kind] += 1;
  return { generatedAt: 0, days: 30, available: true, events, counts };
}
const ev = (kind: CrashEvent["kind"], extra: Partial<CrashEvent> = {}): CrashEvent =>
  ({ t: 1_700_000_000_000, kind, title: "x", detail: "y", ...extra });

describe("a healthy recording", () => {
  it("finds no problem", () => {
    const r = diagnose(session(), run(20));
    expect(ids(r)).toEqual(["no-issues"]);
    expect(r.summary).toBe("No clear performance problem was found in this recording.");
  });

  it("treats an idle GPU (0 %) as a real value, not a problem", () => {
    expect(ids(diagnose(session(), run(20, { gpu: 0, flags: 1 })))).toEqual(["no-issues"]);
  });
});

describe("memory", () => {
  it("is high above 92 % and names the biggest memory users", () => {
    const r = diagnose(session(), run(20, { mem: 93, page: 30, top: [proc("chrome.exe", { memoryMB: 3000 })] }));
    const f = find(r, "memory-pressure")!;
    expect(f.severity).toBe("high");
    expect(f.evidence.join(" ")).toContain("93 %");
    expect(f.evidence.join(" ")).toContain("chrome.exe");
    expect(f.evidence.join(" ")).toContain("page file");
  });

  it("is medium between 85 and 92 %, and silent below", () => {
    expect(find(diagnose(session(), run(20, { mem: 88 })), "memory-pressure")?.severity).toBe("medium");
    expect(find(diagnose(session(), run(20, { mem: 80 })), "memory-pressure")).toBeUndefined();
  });

  it("does not tell the user to restart a Windows system process", () => {
    const r = diagnose(
      session(),
      run(20, { mem: 90, top: [proc("Memory Compression", { memoryMB: 2800 }), proc("cs2.exe", { memoryMB: 1900 })] })
    );
    const f = find(r, "memory-pressure")!;
    expect(f.evidence.join(" ")).toContain("Memory Compression");
    expect(f.actions.join(" ")).toContain("cs2.exe");
    expect(f.actions.join(" ")).not.toContain("Memory Compression");
  });

  it("never tells the user to restart Pulse AI itself", () => {
    const r = diagnose(
      session(),
      run(20, { mem: 90, top: [proc("Pulse AI (this app)", { memoryMB: 3000 }), proc("cs2.exe", { memoryMB: 1900 })] })
    );
    const f = find(r, "memory-pressure")!;
    expect(f.actions.join(" ")).toContain("cs2.exe");
    expect(f.actions.join(" ")).not.toContain("Pulse AI");
  });
});

describe("cpu", () => {
  it("is high when the CPU is saturated", () => {
    expect(find(diagnose(session(), run(20, { cpu: 95 })), "cpu-bound")?.severity).toBe("high");
  });

  it("is medium when it spikes often but the average is moderate", () => {
    const samples = Array.from({ length: 20 }, (_, i) => sample(i, { cpu: i < 8 ? 95 : 40 }));
    expect(find(diagnose(session(), samples), "cpu-bound")?.severity).toBe("medium");
  });

  it("stays silent for a normal gaming load", () => {
    expect(find(diagnose(session(), run(20, { cpu: 55 })), "cpu-bound")).toBeUndefined();
  });
});

describe("gpu", () => {
  it("says the graphics card is the limit when the CPU is not", () => {
    const f = find(diagnose(session(), run(20, { gpu: 98, cpu: 30 })), "gpu-bound")!;
    expect(f.evidence.join(" ")).toContain("CPU averaged 30 %");
  });

  it("flags heat and power limits only while the GPU is busy", () => {
    expect(ids(diagnose(session(), run(20, { gpu: 90, flags: 0x20 })))).toContain("gpu-throttling");
    expect(ids(diagnose(session(), run(20, { gpu: 90, flags: 0x1 })))).not.toContain("gpu-throttling");
    expect(ids(diagnose(session(), run(20, { gpu: 5, flags: 0x20 })))).not.toContain("gpu-throttling");
  });

  it("flags a hot graphics card", () => {
    expect(find(diagnose(session(), run(20, { temp: 88 })), "gpu-hot")?.severity).toBe("medium");
    expect(find(diagnose(session(), run(20, { temp: 91 })), "gpu-hot")?.severity).toBe("high");
    expect(find(diagnose(session(), run(20, { temp: 80 })), "gpu-hot")).toBeUndefined();
  });
});

describe("disk", () => {
  it("is high when the disk was saturated for a quarter of the time", () => {
    const samples = Array.from({ length: 20 }, (_, i) => sample(i, { disk: i < 8 ? 100 : 2 }));
    expect(find(diagnose(session(), samples), "disk-saturation")?.severity).toBe("high");
  });

  it("ignores the first two start-up samples", () => {
    const samples = Array.from({ length: 12 }, (_, i) => sample(i, { disk: i < 2 ? 100 : 2 }));
    expect(ids(diagnose(session(), samples))).not.toContain("disk-saturation");
  });

  it("caps the Windows counter at 100 %", () => {
    const f = find(diagnose(session(), run(20, { disk: 619 })), "disk-saturation")!;
    expect(f.evidence.join(" ")).toContain("average 100 %");
  });

  it("mentions a hard drive when there is one", () => {
    const hdd = [{ name: "WDC WD10EZEX", type: "HDD" as const, health: "Healthy" }];
    const f = find(diagnose(session(hdd), run(20, { disk: 100 })), "disk-saturation")!;
    expect(f.evidence.join(" ")).toContain("hard drive");
    expect(f.actions.join(" ")).toContain("SSD");
  });
});

describe("cpu throttling", () => {
  it("is found when a busy CPU stays below its base clock", () => {
    expect(ids(diagnose(session(), run(20, { cpu: 90, clock: 70 })))).toContain("cpu-throttling");
  });

  it("is not found when the clock stays at or above base speed", () => {
    expect(ids(diagnose(session(), run(20, { cpu: 90, clock: 105 })))).not.toContain("cpu-throttling");
  });
});

describe("system instability", () => {
  it("reports shutdowns, blue screens and app crashes from the event log", () => {
    const events = [
      ...Array.from({ length: 13 }, () => ev("unexpected-shutdown")),
      ev("bluescreen", { bugcheckName: "VIDEO_TDR_FAILURE" }),
      ev("bluescreen", { bugcheckName: "PAGE_FAULT_IN_NONPAGED_AREA" }),
      ev("app-crash", { app: "Godot.exe" }),
    ];
    const f = find(diagnose(session(), run(20), crashHistory(events)), "system-instability")!;
    expect(f.severity).toBe("high");
    expect(f.source).toBe("event-log");
    expect(f.evidence.join(" ")).toContain("13 unexpected shutdowns");
    expect(f.evidence.join(" ")).toContain("VIDEO_TDR_FAILURE");
    expect(f.summary).toContain("cannot say why");
  });

  it("is medium for a single unexpected shutdown", () => {
    const r = diagnose(session(), run(20), crashHistory([ev("unexpected-shutdown")]));
    expect(find(r, "system-instability")?.severity).toBe("medium");
  });

  it("is silent when there are no crashes or the log could not be read", () => {
    expect(ids(diagnose(session(), run(20), crashHistory([])))).not.toContain("system-instability");
    const unreadable = { ...crashHistory([ev("bluescreen")]), available: false };
    expect(ids(diagnose(session(), run(20), unreadable))).not.toContain("system-instability");
    expect(ids(diagnose(session(), run(20), null))).not.toContain("system-instability");
  });
});

describe("report", () => {
  it("warns about a short recording", () => {
    const r = diagnose(session(), run(5));
    expect(ids(r)).toContain("short-recording");
  });

  it("does not claim 'no problem' without data", () => {
    const r = diagnose(session(), []);
    expect(ids(r)).toEqual(["short-recording"]);
    expect(r.summary).toContain("not enough data");
    expect(r.durationSec).toBe(0);
  });

  it("puts the most serious finding first", () => {
    const r = diagnose(session(), run(20, { mem: 95, gpu: 98 }));
    expect(ids(r).slice(0, 2)).toEqual(["memory-pressure", "gpu-bound"]);
    expect(r.summary).toContain("Memory is almost full");
  });

  it("lowers confidence for short recordings", () => {
    expect(find(diagnose(session(), run(40, { mem: 93 })), "memory-pressure")?.confidence).toBe("high");
    expect(find(diagnose(session(), run(12, { mem: 93 })), "memory-pressure")?.confidence).toBe("medium");
  });

  it("lists the sensors this PC did not report", () => {
    const r = diagnose(session(), run(20));
    expect(r.unavailableSensors).toEqual(["cpuTemperature", "cpuVoltage"]);
    expect(r.sessionId).toBe("s1");
    expect(r.durationSec).toBe(38);
  });
});