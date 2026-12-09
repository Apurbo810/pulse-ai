// apps/desktop/electron/services/diagnostics/processCounters.ts

import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export interface ProcessCounterRow {
  p: string; // counter path
  i: string; // instance name
  v: number; // value
}

export interface ProcessCounters {
  gpu: Map<number, number>; // % per process id
  disk: Map<number, number>; // bytes per second per process id
}

// One PowerShell call for both counters. Two parallel calls fight each
// other and each takes 3 to 9 seconds.
const COMMAND = [
  "$s = (Get-Counter -Counter '\\GPU Engine(*)\\Utilization Percentage','\\Process(*)\\IO Read Bytes/sec','\\Process(*)\\IO Write Bytes/sec','\\Process(*)\\ID Process' -ErrorAction SilentlyContinue).CounterSamples | Where-Object { $_.Status -eq 0 }",
  "$s | ForEach-Object { [PSCustomObject]@{ p = $_.Path; i = $_.InstanceName; v = [math]::Round($_.CookedValue, 3) } } | ConvertTo-Json -Compress",
].join("; ");

export function aggregateProcessCounters(rows: ProcessCounterRow[]): ProcessCounters {
  const gpu = new Map<number, number>();
  const procs = new Map<string, { pid: number | null; io: number }>();

  for (const row of rows) {
    if (!Number.isFinite(row.v)) continue;
    const path = row.p.toLowerCase();

    if (path.includes("\\gpu engine(")) {
      const match = row.i.match(/^pid_(\d+)_/);
      if (match) {
        const pid = Number(match[1]);
        gpu.set(pid, (gpu.get(pid) ?? 0) + Math.max(0, row.v));
      }
      continue;
    }

    const entry = procs.get(row.i) ?? { pid: null, io: 0 };
    if (path.endsWith("\\id process")) {
      entry.pid = row.v;
    } else if (
      path.endsWith("\\io read bytes/sec") ||
      path.endsWith("\\io write bytes/sec")
    ) {
      entry.io += Math.max(0, row.v);
    }
    procs.set(row.i, entry);
  }

  const disk = new Map<number, number>();
  for (const entry of procs.values()) {
    if (entry.pid !== null && entry.pid > 0) {
      disk.set(entry.pid, (disk.get(entry.pid) ?? 0) + entry.io);
    }
  }
  for (const [pid, usage] of gpu) gpu.set(pid, Math.min(100, usage));

  return { gpu, disk };
}

export async function readProcessCounters(): Promise<ProcessCounters> {
  const empty = { gpu: new Map<number, number>(), disk: new Map<number, number>() };
  if (process.platform !== "win32") return empty;

  try {
    const { stdout } = await execFileAsync(
      "powershell.exe",
      ["-NoProfile", "-NonInteractive", "-Command", COMMAND],
      { timeout: 25_000, windowsHide: true, maxBuffer: 16 * 1024 * 1024 }
    );
    if (!stdout.trim()) return empty;

    const parsed = JSON.parse(stdout) as ProcessCounterRow | ProcessCounterRow[];
    return aggregateProcessCounters(Array.isArray(parsed) ? parsed : [parsed]);
  } catch {
    return empty;
  }
}