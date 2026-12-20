// apps/desktop/src/features/analysis/hooks/useAnalysis.ts

import { useCallback, useEffect, useRef, useState } from "react";

import { findRunningGames } from "@/features/games/detect";
import { analyzeProcesses } from "@/features/processes/analysis/analysisEngine";
import type { ProcessAnalysis } from "@/features/processes/analysis/types";
import type { Game, RunningGame } from "@/types/games";

export function useAnalysis(intervalMs = 3000) {
  const [analyses, setAnalyses] = useState<ProcessAnalysis[]>([]);
  const [runningGames, setRunningGames] = useState<RunningGame[]>([]);
  const [loading, setLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<number | null>(null);
  const busy = useRef(false);
  const library = useRef<Game[]>([]);

  // The installed games are read once; the main process caches the scan
  useEffect(() => {
    window.games
      .library()
      .then((l) => {
        library.current = l.games;
      })
      .catch(() => {
        // without the list, nothing is treated as a game
      });
  }, []);

  const refresh = useCallback(async () => {
    if (busy.current) return; // skip overlapping requests
    busy.current = true;

    try {
      const [processes, memory] = await Promise.all([
        window.system.getProcesses(),
        window.system.getMemory(),
      ]);

      const running = findRunningGames(
        library.current,
        processes.map((p) => ({
          pid: p.pid,
          name: p.name,
          executablePath: p.executablePath,
          memoryMB: p.memory,
        }))
      );
      setRunningGames(running);

      setAnalyses(
        analyzeProcesses(processes, {
          totalMemoryMB: memory.total / 1024 / 1024,
          memoryUsagePercent: memory.total > 0 ? (memory.used / memory.total) * 100 : 0,
          gamePids: new Set(running.flatMap((r) => r.pids)),
        })
      );
      setLastUpdated(Date.now());
    } catch (error) {
      console.error("Analysis failed:", error);
    } finally {
      busy.current = false;
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (intervalMs <= 0) return; // 0 = manual refresh only

    void refresh();

    const timer = setInterval(() => {
      if (!document.hidden) void refresh(); // pause while window is hidden
    }, intervalMs);

    return () => clearInterval(timer);
  }, [refresh, intervalMs]);

  return { analyses, runningGames, loading, lastUpdated, refresh };
}