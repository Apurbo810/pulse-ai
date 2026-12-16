// apps/desktop/src/features/diagnostics/SessionCharts.tsx

import { useMemo } from "react";

import type { Sample } from "@/types/diagnostics";

import { METRICS, buildMetric } from "./chartData";
import SessionChart from "./SessionChart";

export default function SessionCharts({ samples }: { samples: Sample[] }) {
  const series = useMemo(
    () => METRICS.map((def) => buildMetric(samples, def)),
    [samples]
  );

  if (samples.length === 0) {
    return <p className="text-sm text-muted-foreground">This session has no samples.</p>;
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {series.map((s) => (
        <SessionChart key={s.def.key} series={s} />
      ))}
    </div>
  );
}