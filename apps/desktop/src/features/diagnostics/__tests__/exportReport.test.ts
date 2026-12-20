// apps/desktop/src/features/diagnostics/__tests__/exportReport.test.ts

import { describe, expect, it } from "vitest";

import type { Sample, SessionMeta } from "@/types/diagnostics";
import { diagnose } from "../diagnosis";
import { exportBaseName, jsonExport, markdownExport } from "../exportReport";

const session: SessionMeta = {
  id: "s1", reason: "manual", startedAt: new Date(2026, 11, 16, 11, 52).getTime(), endedAt: null,
  state: "completed", intervalMs: 2000, sampleCount: 20, isAdmin: false, appVersion: "0.12.0",
  sensors: { cpuTemperature: false, cpuVoltage: false } as unknown as SessionMeta["sensors"],
  hardware: {
    cpuName: "Ryzen 5 3500X", cpuCores: 6, cpuBaseGHz: 3.6, ramTotalMB: 16384, gpuName: "GTX 1650",
    disks: [{ name: "WDC | HDD", type: "HDD", health: "Healthy" }], powerPlan: "Balanced",
  },
};

function sample(i: number, mem: number): Sample {
  return {
    t: i * 2000,
    cpu: { usage: 30, perCore: [], performancePercent: 105, temperatureC: null, voltageV: null },
    memory: { usedPercent: mem, usedMB: null, pageFileUsedPercent: null },
    gpu: { usage: 10, temperatureC: 50, powerW: null, coreClockMHz: null, memoryUsedMB: null, throttleReasons: null },
    disk: { activePercent: 2, queueLength: 0.1 },
    network: { downBytesPerSec: null, upBytesPerSec: null },
    topProcesses: i === 0 ? [{ pid: 1, name: "a|b.exe", cpu: 5, memoryMB: 500, gpu: 0, diskMBps: 0 }] : [],
  };
}

const samples = Array.from({ length: 20 }, (_, i) => sample(i, 93));
const report = diagnose(session, samples, null, 0);
const NOW = Date.UTC(2026, 11, 16, 12, 0);

describe("exportBaseName", () => {
  it("is built from the recording start time", () => {
    expect(exportBaseName(session)).toBe("pulse-ai-diagnosis-2026-12-16-1152");
  });
});

describe("markdownExport", () => {
  const out = markdownExport(session, samples, report, NOW);

  it("is a Markdown request with a suggested name", () => {
    expect(out.kind).toBe("markdown");
    expect(out.suggestedName).toBe("pulse-ai-diagnosis-2026-12-16-1152");
  });

  it("contains the summary, every finding and its evidence and actions", () => {
    expect(out.content).toContain("# Pulse AI diagnosis");
    expect(out.content).toContain(report.summary);
    for (const f of report.findings) {
      expect(out.content).toContain(f.title);
      for (const line of [...f.evidence, ...f.actions]) expect(out.content).toContain(line);
    }
  });

  it("describes the PC and the measurements", () => {
    expect(out.content).toContain("Ryzen 5 3500X");
    expect(out.content).toContain("16.0 GB RAM");
    expect(out.content).toContain("| Memory used | 93 % | 93 % |");
  });

  it("escapes pipe characters inside table cells", () => {
    expect(out.content).toContain("a\\|b.exe");
  });

  it("warns that the file contains hardware and program names", () => {
    expect(out.content).toContain("check it before sharing");
  });

  it("works with no samples", () => {
    const empty = markdownExport(session, [], diagnose(session, [], null, 0), NOW);
    expect(empty.content).toContain("| CPU usage | — | — |");
    expect(empty.content).not.toContain("## Heaviest programs");
  });

  it("uses readable names for sensors this PC did not report", () => {
    expect(out.content).toContain("CPU temperature");
    expect(out.content).not.toContain("cpuTemperature");
  });

  it("names the games that were running", () => {
    const withGame = markdownExport({ ...session, games: ["Counter-Strike 2"] }, samples, report, NOW);
    expect(withGame.content).toContain("- Games running: Counter-Strike 2");
    expect(out.content).not.toContain("Games running");
  });
});

describe("jsonExport", () => {
  const out = jsonExport(session, samples, report, NOW);
  const data = JSON.parse(out.content);

  it("is valid JSON with a format marker", () => {
    expect(out.kind).toBe("json");
    expect(data.format).toBe("pulse-ai-diagnosis");
    expect(data.version).toBe(1);
    expect(data.exportedAt).toBe(new Date(NOW).toISOString());
  });

  it("includes the session, report, statistics and every sample", () => {
    expect(data.session.id).toBe("s1");
    expect(data.report.findings.length).toBe(report.findings.length);
    expect(data.summary.sampleCount).toBe(20);
    expect(data.samples).toHaveLength(20);
    expect(data.processes.processes[0].name).toBe("a|b.exe");
  });
});