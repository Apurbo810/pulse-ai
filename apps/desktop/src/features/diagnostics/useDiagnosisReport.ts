// apps/desktop/src/features/diagnostics/useDiagnosisReport.ts

import { useEffect, useMemo, useState } from "react";

import type { CrashHistory, Sample, SessionMeta } from "@/types/diagnostics";

import { diagnose } from "./diagnosis";

/**
 * Builds the report for a session. The Windows crash log takes a few seconds
 * to read, so it is loaded once in the background and the report updates
 * when it arrives.
 */
export function useDiagnosisReport(session: SessionMeta | null, samples: Sample[] | null) {
  const [crashes, setCrashes] = useState<CrashHistory | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    window.diagnostics
      .crashes(30)
      .then((history) => alive && setCrashes(history))
      .catch(() => alive && setCrashes(null))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, []);

  const report = useMemo(
    () => (session && samples ? diagnose(session, samples, crashes) : null),
    [session, samples, crashes]
  );

  return { report, crashesLoading: loading };
}