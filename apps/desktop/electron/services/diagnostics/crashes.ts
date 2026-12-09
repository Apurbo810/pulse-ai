// apps/desktop/electron/services/diagnostics/crashes.ts

import { execFile } from "node:child_process";
import { promisify } from "node:util";

import type {
  CrashEvent,
  CrashHistory,
  CrashKind,
} from "../../../src/types/diagnostics";

const execFileAsync = promisify(execFile);

export interface RawCrashRow {
  k: "power" | "whea" | "app";
  t: number;
  id: number;
  lvl?: string | null;
  p?: unknown; // event data fields, as strings
  m?: string | null; // message text
}

const BUGCHECK_NAMES: Record<number, string> = {
  0xa: "IRQL_NOT_LESS_OR_EQUAL",
  0x1a: "MEMORY_MANAGEMENT",
  0x1e: "KMODE_EXCEPTION_NOT_HANDLED",
  0x3b: "SYSTEM_SERVICE_EXCEPTION",
  0x50: "PAGE_FAULT_IN_NONPAGED_AREA",
  0x7a: "KERNEL_DATA_INPAGE_ERROR",
  0x7e: "SYSTEM_THREAD_EXCEPTION_NOT_HANDLED",
  0x9f: "DRIVER_POWER_STATE_FAILURE",
  0xc2: "BAD_POOL_CALLER",
  0xd1: "DRIVER_IRQL_NOT_LESS_OR_EQUAL",
  0xef: "CRITICAL_PROCESS_DIED",
  0x116: "VIDEO_TDR_FAILURE",
  0x117: "VIDEO_TDR_TIMEOUT_DETECTED",
  0x124: "WHEA_UNCORRECTABLE_ERROR",
  0x133: "DPC_WATCHDOG_VIOLATION",
  0x139: "KERNEL_SECURITY_CHECK_FAILURE",
};

const EXCEPTION_NAMES: Record<string, string> = {
  c0000005: "ACCESS_VIOLATION",
  c000001d: "ILLEGAL_INSTRUCTION",
  c00000fd: "STACK_OVERFLOW",
  c0000409: "STACK_BUFFER_OVERRUN",
  e0434352: ".NET exception",
  "80000003": "BREAKPOINT",
};

export function bugcheckName(code: number): string | null {
  return BUGCHECK_NAMES[code] ?? null;
}

export function exceptionName(code: string): string | null {
  return EXCEPTION_NAMES[code.toLowerCase()] ?? null;
}

const hex = (n: number) => `0x${n.toString(16).toUpperCase()}`;

function fields(row: RawCrashRow): string[] {
  if (Array.isArray(row.p)) return row.p.map((v) => String(v ?? ""));
  if (typeof row.p === "string") return [row.p];
  return [];
}

function parsePower(row: RawCrashRow): CrashEvent | null {
  if (row.id !== 41) return null;

  const parsed = Number(fields(row)[0]);
  const code = Number.isFinite(parsed) ? parsed : 0;

  if (code === 0) {
    return {
      t: row.t,
      kind: "unexpected-shutdown",
      title: "Unexpected shutdown",
      detail:
        "Windows restarted without shutting down cleanly. No stop code was recorded.",
    };
  }

  const name = bugcheckName(code);
  return {
    t: row.t,
    kind: "bluescreen",
    title: `Blue screen: ${name ?? hex(code)}`,
    detail: `Stop code ${hex(code)}${name ? ` (${name})` : ""}.`,
    bugcheck: code,
    bugcheckName: name,
  };
}

function parseWhea(row: RawCrashRow): CrashEvent | null {
  const message = (row.m ?? "").slice(0, 600);
  const component = message.match(/Reported by component:\s*(.+)/i)?.[1]?.trim();
  const source = message.match(/Error Source:\s*(.+)/i)?.[1]?.trim();
  const fatal = row.id === 18 || /\bfatal\b/i.test(message);

  return {
    t: row.t,
    kind: "hardware-error",
    title: `${fatal ? "Fatal" : "Corrected"} hardware error`,
    detail: [component, source].filter(Boolean).join(", ") || "No details recorded.",
    component,
    source,
    fatal,
  };
}

function parseApp(row: RawCrashRow): CrashEvent | null {
  if (row.id !== 1000) return null;

  const p = fields(row);
  const app = p[0]?.trim();
  const module = p[3]?.trim();
  const code = p[6]?.trim().toLowerCase();

  // Other events share this id, so require a real exception code
  if (!app || !code || !/^[0-9a-f]{8}$/.test(code)) return null;

  const name = exceptionName(code);
  return {
    t: row.t,
    kind: "app-crash",
    title: `${app} crashed`,
    detail: `Exception ${code}${name ? ` (${name})` : ""}${module ? ` in ${module}` : ""}.`,
    app,
    module: module || undefined,
    exceptionCode: code,
    exceptionName: name,
  };
}

/** Turns raw event log rows into crash records, newest first, without duplicates. */
export function parseCrashRows(rows: RawCrashRow[]): CrashEvent[] {
  const events: CrashEvent[] = [];
  const seen = new Set<string>();

  for (const row of rows) {
    if (!row || typeof row.t !== "number" || !Number.isFinite(row.t)) continue;

    const event =
      row.k === "power" ? parsePower(row)
      : row.k === "whea" ? parseWhea(row)
      : row.k === "app" ? parseApp(row)
      : null;
    if (!event) continue;

    const key = `${event.kind}|${event.t}|${event.title}|${event.detail}`;
    if (seen.has(key)) continue;
    seen.add(key);
    events.push(event);
  }

  return events.sort((a, b) => b.t - a.t);
}

export function countCrashes(events: CrashEvent[]): Record<CrashKind, number> {
  const counts: Record<CrashKind, number> = {
    "unexpected-shutdown": 0,
    bluescreen: 0,
    "hardware-error": 0,
    "app-crash": 0,
  };
  for (const event of events) counts[event.kind] += 1;
  return counts;
}

// ---------- Reading the Windows event log ----------

const MIN_DAYS = 1;
const MAX_DAYS = 90;

function buildScript(days: number): string {
  const row = (kind: string, props: string, message: string) =>
    `ForEach-Object { [PSCustomObject]@{ k='${kind}'; t=([DateTimeOffset]$_.TimeCreated).ToUnixTimeMilliseconds(); id=$_.Id; lvl=$_.LevelDisplayName; p=${props}; m=${message} } }`;

  return [
    `$start = (Get-Date).AddDays(-${days})`,
    "$out = @()",
    `$out += Get-WinEvent -FilterHashtable @{LogName='System';ProviderName='Microsoft-Windows-Kernel-Power';Id=41;StartTime=$start} -ErrorAction SilentlyContinue | ${row("power", "@($_.Properties | ForEach-Object { [string]$_.Value })", "''")}`,
    `$out += Get-WinEvent -FilterHashtable @{LogName='System';ProviderName='Microsoft-Windows-WHEA-Logger';StartTime=$start} -ErrorAction SilentlyContinue | ${row("whea", "@()", "[string]$_.Message")}`,
    `$out += Get-WinEvent -FilterHashtable @{LogName='Application';ProviderName='Application Error';Id=1000;StartTime=$start} -ErrorAction SilentlyContinue | ${row("app", "@($_.Properties | ForEach-Object { [string]$_.Value })", "''")}`,
    "ConvertTo-Json -InputObject @($out) -Compress -Depth 4",
  ].join("; ");
}

let inFlight: Promise<CrashHistory> | null = null;

export function readCrashHistory(days = 30): Promise<CrashHistory> {
  if (inFlight) return inFlight; // never run two queries at once

  const span = Math.min(
    MAX_DAYS,
    Math.max(MIN_DAYS, Math.round(Number.isFinite(days) ? days : 30))
  );

  const run = async (): Promise<CrashHistory> => {
    const base = {
      generatedAt: Date.now(),
      days: span,
      events: [] as CrashEvent[],
      counts: countCrashes([]),
    };

    if (process.platform !== "win32") {
      return { ...base, available: false, error: "Windows only." };
    }

    try {
      const { stdout } = await execFileAsync(
        "powershell.exe",
        ["-NoProfile", "-NonInteractive", "-Command", buildScript(span)],
        { timeout: 30_000, windowsHide: true, maxBuffer: 16 * 1024 * 1024 }
      );

      const text = stdout.trim();
      const parsed: unknown = text ? JSON.parse(text) : [];
      const rows = (Array.isArray(parsed) ? parsed : [parsed]) as RawCrashRow[];
      const events = parseCrashRows(rows);

      return { ...base, available: true, events, counts: countCrashes(events) };
    } catch (error) {
      return {
        ...base,
        available: false,
        error: String((error as Error).message ?? error).split("\n")[0],
      };
    }
  };

  inFlight = run().finally(() => {
    inFlight = null;
  });
  return inFlight;
}