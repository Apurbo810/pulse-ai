// apps/desktop/src/features/diagnostics/useSessionSamples.ts

import { useEffect, useState } from "react";

import type { Sample } from "@/types/diagnostics";

interface Result {
  id: string;
  samples: Sample[];
  error: string | null;
}

export function useSessionSamples(id: string | null) {
  const [result, setResult] = useState<Result | null>(null);

  useEffect(() => {
    if (!id) return;
    let alive = true;

    window.diagnostics
      .getSamples(id)
      .then((samples) => alive && setResult({ id, samples, error: null }))
      .catch((e) => alive && setResult({ id, samples: [], error: String(e) }));

    return () => {
      alive = false;
    };
  }, [id]);

  // Ignore a result that belongs to a session that is no longer selected
  const current = result && result.id === id ? result : null;

  return {
    samples: current?.samples ?? null,
    loading: id !== null && current === null,
    error: current?.error ?? null,
  };
}