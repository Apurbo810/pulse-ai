// apps/desktop/src/features/diagnostics/processHistory.ts

import type { Sample } from "@/types/diagnostics";

export interface ProcessSummary {
  name: string;
  snapshots: number; // process-list snapshots it appeared in
  appearedShare: number; // snapshots / totalSnapshots, 0 to 1
  maxInstances: number; // most processes with this name seen at once
  avgCpu: number; // % of total CPU, over the snapshots it appeared in
  maxCpu: number;
  avgMemoryMB: number;
  maxMemoryMB: number;
  maxGpu: number; // %
  maxDiskMBps: number;
  load: number; // ranking aid: avgCpu + half of max GPU + half of max disk MB/s
}

export interface ProcessHistory {
  totalSnapshots: number;
  processes: ProcessSummary[]; // heaviest first
}

interface Totals {
  name: string;
  snapshots: number;
  maxInstances: number;
  cpuSum: number;
  cpuMax: number;
  memSum: number;
  memMax: number;
  gpuMax: number;
  diskMax: number;
}

const num = (value: number) => (Number.isFinite(value) ? value : 0);
const round1 = (value: number) => Math.round(value * 10) / 10;

export function summarizeProcesses(samples: Sample[], limit = 15): ProcessHistory {
  // Only some samples carry a process list
  const snapshots = samples.filter((s) => s.topProcesses.length > 0);
  const totals = new Map<string, Totals>();

  for (const snapshot of snapshots) {
    // Add processes with the same name together within one snapshot
    const byName = new Map<
      string,
      { name: string; count: number; cpu: number; mem: number; gpu: number; disk: number }
    >();

    for (const p of snapshot.topProcesses) {
      const name = p.name.trim();
      if (!name) continue;
      const key = name.toLowerCase();
      const cur = byName.get(key) ?? { name, count: 0, cpu: 0, mem: 0, gpu: 0, disk: 0 };
      cur.count += 1;
      cur.cpu += num(p.cpu);
      cur.mem += num(p.memoryMB);
      cur.gpu += num(p.gpu);
      cur.disk += num(p.diskMBps);
      byName.set(key, cur);
    }

    for (const [key, cur] of byName) {
      const t = totals.get(key) ?? {
        name: cur.name,
        snapshots: 0,
        maxInstances: 0,
        cpuSum: 0,
        cpuMax: 0,
        memSum: 0,
        memMax: 0,
        gpuMax: 0,
        diskMax: 0,
      };
      t.snapshots += 1;
      t.maxInstances = Math.max(t.maxInstances, cur.count);
      t.cpuSum += cur.cpu;
      t.cpuMax = Math.max(t.cpuMax, cur.cpu);
      t.memSum += cur.mem;
      t.memMax = Math.max(t.memMax, cur.mem);
      t.gpuMax = Math.max(t.gpuMax, Math.min(100, cur.gpu));
      t.diskMax = Math.max(t.diskMax, cur.disk);
      totals.set(key, t);
    }
  }

  const processes: ProcessSummary[] = [...totals.values()]
    .map((t) => {
      const avgCpu = t.cpuSum / t.snapshots;
      return {
        name: t.name,
        snapshots: t.snapshots,
        appearedShare: round1((t.snapshots / snapshots.length) * 100) / 100,
        maxInstances: t.maxInstances,
        avgCpu: round1(avgCpu),
        maxCpu: round1(t.cpuMax),
        avgMemoryMB: Math.round(t.memSum / t.snapshots),
        maxMemoryMB: Math.round(t.memMax),
        maxGpu: round1(t.gpuMax),
        maxDiskMBps: round1(t.diskMax),
        load: round1(avgCpu + t.gpuMax / 2 + t.diskMax / 2),
      };
    })
    .sort((a, b) => b.load - a.load || b.avgMemoryMB - a.avgMemoryMB)
    .slice(0, Math.max(1, limit));

  return { totalSnapshots: snapshots.length, processes };
}