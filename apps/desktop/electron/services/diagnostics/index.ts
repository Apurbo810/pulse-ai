// apps/desktop/electron/services/diagnostics/index.ts

import { app, ipcMain } from "electron";
import path from "node:path";
import os from "node:os";
import si from "systeminformation";

import { OWN_PROCESS_NAME, type StartOptions } from "../../../src/types/diagnostics";
import type { GameLibrary } from "../../../src/types/games";
import { findRunningGames } from "../../../src/features/games/detect";
import { CounterStream } from "./counters";
import { pickPrimaryNetwork, pickTopProcesses } from "./parsers";
import { Recorder, type SamplerDeps } from "./recorder";
import { recoverInterruptedSessions } from "./recovery";
import {
  readHardwareSummary,
  readIsAdmin,
  readNvidia,
} from "./sensors";
import { JsonlSessionStore, isValidSessionId } from "./storage";
import { getCpuInfo, getCpuPerCore, getGpuInfo } from "../system";
import { readProcessCounters } from "./processCounters";
import { readCrashHistory } from "./crashes";
import { saveExport } from "./exportFile";

// The renderer can send anything, so only accept plain numbers.
// Recordings started from the UI are always "manual".
function sanitizeOptions(input: unknown): StartOptions {
  const raw = (input ?? {}) as Record<string, unknown>;
  const options: StartOptions = { reason: "manual" };
  if (typeof raw.intervalMs === "number") options.intervalMs = raw.intervalMs;
  if (typeof raw.maxDurationMs === "number") options.maxDurationMs = raw.maxDurationMs;
  return options;
}

export function createDiagnostics(getLibrary: (force: boolean) => Promise<GameLibrary>) {
  const store = new JsonlSessionStore(
    path.join(app.getPath("userData"), "diagnostics")
  );
  const counters = new CounterStream(2);
  const seenGames = new Set<string>();

  const deps: SamplerDeps = {
    begin: () => {
      seenGames.clear();
      counters.start();
    },
    end: () => counters.stop(),
    seenGames: () => [...seenGames],

    readCpu: () => ({ usage: getCpuInfo().usage, perCore: getCpuPerCore() }),

    // os.totalmem/freemem are instant and start no process, unlike si.mem()
    readMemory: async () => {
      const total = os.totalmem();
      const used = total - os.freemem();
      return {
        usedPercent: total > 0 ? (used / total) * 100 : null,
        usedMB: Math.round(used / 1024 / 1024),
      };
    },

    readCounters: () => counters.read(),
    readGpu: readNvidia,
        // Network speed comes from the counter stream that is already running
    readNetwork: async () => {
      const rows = counters.read().networkAdapters ?? [];
      return pickPrimaryNetwork(
        rows.map((r) => ({ iface: r.name, operstate: "up", rx_sec: r.down, tx_sec: r.up }))
      );
    },

// apps/desktop/electron/services/diagnostics/index.ts  (replaces the whole readTopProcesses block)

    readTopProcesses: async () => {
      const [processes, perProcess] = await Promise.all([
        si.processes(),
        readProcessCounters(),
      ]);

      const library = await getLibrary(false).catch(() => null);
      if (library) {
        const running = findRunningGames(
          library.games,
          processes.list.map((p) => ({
            pid: p.pid,
            name: p.name,
            executablePath: p.path || null,
            memoryMB: Math.round((p.memRss || 0) / 1024),
          }))
        );
        running.forEach((r) => seenGames.add(r.game.name));
      }

      // Label Pulse AI's own processes, so the report can tell them from your programs
      const own = new Set(app.getAppMetrics().map((metric) => metric.pid));
      const list = processes.list.map((p) =>
        own.has(p.pid) ? { ...p, name: OWN_PROCESS_NAME } : p
      );

      return pickTopProcesses(list, 5, 3, {
        gpu: perProcess.gpu,
        disk: perProcess.disk,
      });
    },

    readHardware: async () => {
      const gpu = await getGpuInfo().catch(() => null);
      const name = gpu && gpu.model !== "Unknown GPU" ? gpu.model : null;
      return readHardwareSummary(name);
    },

    readIsAdmin,
  };

  const recorder = new Recorder(store, deps, app.getVersion());

  // At startup nothing can be recording, so any unfinished session was cut
  // short. Repair those first, then remove old ones.
  // Keep the last 50 sessions, for at most 30 days.
  const ready = recoverInterruptedSessions(store)
    .then((repaired) => {
      if (repaired > 0) console.log(`Diagnostics: repaired ${repaired} interrupted session(s).`);
      return store.prune({ maxSessions: 50, maxAgeDays: 30 });
    })
    .then(() => undefined)
    .catch((error) => console.error("Diagnostics startup cleanup failed:", error));

  ipcMain.handle("diagnostics:start", async (_event, options: unknown) => {
    await ready; // recovery must not mistake a new recording for an old one
    return recorder.start(sanitizeOptions(options));
  });
  ipcMain.handle("diagnostics:stop", () => recorder.stop());
  ipcMain.handle("diagnostics:status", () => recorder.status());

  ipcMain.handle("diagnostics:crashes", (_event, days: unknown) =>
    readCrashHistory(typeof days === "number" ? days : 30)
    );

  ipcMain.handle("diagnostics:export", (event, request: unknown) =>
    saveExport(event.sender, request)
  );

  ipcMain.handle("diagnostics:list", async () => {
    await ready;
    const sessions = await store.list();
    const live = recorder.status().session;
    // The file on disk lags behind a recording in progress, so show live numbers
    return live ? sessions.map((s) => (s.id === live.id ? live : s)) : sessions;
  });

  ipcMain.handle("diagnostics:getSamples", (_event, id: unknown) => {
    if (!isValidSessionId(id)) throw new Error("Invalid session id.");
    return store.readSamples(id);
  });

  ipcMain.handle("diagnostics:remove", async (_event, id: unknown) => {
    if (!isValidSessionId(id)) throw new Error("Invalid session id.");
    if (recorder.status().session?.id === id) {
      throw new Error("Stop the recording before deleting it.");
    }
    await store.delete(id);
  });

  return {
    isRecording: () => recorder.isRecording(),
    stop: () => recorder.stop(),
  };
}