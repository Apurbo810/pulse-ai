// apps/desktop/src/features/diagnostics/useDiagnostics.ts

import { useCallback, useEffect, useRef, useState } from "react";

import type { RecorderStatus, SessionMeta } from "@/types/diagnostics";

const IDLE: RecorderStatus = {
  recording: false,
  session: null,
  elapsedMs: 0,
  sampleCount: 0,
  lastSample: null,
};

const message = (e: unknown) =>
  e instanceof Error ? e.message.replace(/^Error invoking remote method '[^']*': (Error: )?/, "") : String(e);

export function useDiagnostics() {
  const [status, setStatus] = useState<RecorderStatus>(IDLE);
  const [sessions, setSessions] = useState<SessionMeta[]>([]);
  const [error, setError] = useState<string | null>(null);
  const wasRecording = useRef(false);
  const busy = useRef(false);

  const refreshSessions = useCallback(async () => {
    try {
      setSessions(await window.diagnostics.list());
    } catch (e) {
      setError(message(e));
    }
  }, []);

  useEffect(() => {
    let alive = true;
    void refreshSessions();

    const poll = async () => {
      if (busy.current) return;
      busy.current = true;
      try {
        const next = await window.diagnostics.status();
        if (!alive) return;
        setStatus(next);
        // A recording just ended (stopped, or reached its time limit)
        if (wasRecording.current && !next.recording) void refreshSessions();
        wasRecording.current = next.recording;
      } catch (e) {
        if (alive) setError(message(e));
      } finally {
        busy.current = false;
      }
    };

    void poll();
    const timer = setInterval(() => void poll(), 1000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [refreshSessions]);

  const start = useCallback(async (maxDurationMs: number) => {
    setError(null);
    try {
      await window.diagnostics.start({ maxDurationMs });
      const next = await window.diagnostics.status();
      setStatus(next);
      wasRecording.current = next.recording;
    } catch (e) {
      setError(message(e));
    }
  }, []);

  const stop = useCallback(async () => {
    setError(null);
    try {
      await window.diagnostics.stop();
      setStatus(await window.diagnostics.status());
      wasRecording.current = false;
      await refreshSessions();
    } catch (e) {
      setError(message(e));
    }
  }, [refreshSessions]);

  const remove = useCallback(
    async (id: string) => {
      setError(null);
      try {
        await window.diagnostics.remove(id);
        await refreshSessions();
      } catch (e) {
        setError(message(e));
      }
    },
    [refreshSessions]
  );

  return { status, sessions, error, start, stop, remove, refreshSessions };
}