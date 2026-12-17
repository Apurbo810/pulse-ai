// apps/desktop/src/features/diagnostics/DiagnosisReportPanel.tsx

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import SeverityBadge from "@/features/analysis/SeverityBadge";
import type { DiagnosisReport } from "@/types/diagnostics";

const SENSOR_LABEL: Record<string, string> = {
  cpuTemperature: "CPU temperature",
  cpuVoltage: "CPU voltage",
  gpuTemperature: "GPU temperature",
  gpuPower: "GPU power",
  gpuClock: "GPU clock",
  gpuUsage: "GPU usage",
  cpuPerformance: "CPU clock speed",
  pageFile: "page file",
  diskActivity: "disk activity",
  diskQueue: "disk queue",
};

export default function DiagnosisReportPanel({
  report,
  crashesLoading,
}: {
  report: DiagnosisReport;
  crashesLoading: boolean;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Diagnosis</CardTitle>
        <p className="text-sm text-muted-foreground">{report.summary}</p>
      </CardHeader>

      <CardContent className="space-y-4">
        {report.findings.map((f) => (
          <div key={f.id} className="space-y-2 rounded-md border p-4">
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-semibold">{f.title}</h3>
              <SeverityBadge severity={f.severity} />
            </div>
            <p className="text-sm text-muted-foreground">{f.summary}</p>

            <div>
              <p className="text-xs font-semibold uppercase text-muted-foreground">
                {f.source === "event-log" ? "What Windows recorded" : "What the recording showed"}
              </p>
              <ul className="list-inside list-disc text-sm">
                {f.evidence.map((line, i) => (
                  <li key={i}>{line}</li>
                ))}
              </ul>
            </div>

            <div>
              <p className="text-xs font-semibold uppercase text-muted-foreground">What you can do</p>
              <ul className="list-inside list-disc text-sm">
                {f.actions.map((line, i) => (
                  <li key={i}>{line}</li>
                ))}
              </ul>
            </div>

            <p className="text-xs text-muted-foreground">Confidence: {f.confidence}</p>
          </div>
        ))}

        {crashesLoading && (
          <p className="text-xs text-muted-foreground">Checking the Windows crash log…</p>
        )}

        {report.unavailableSensors.length > 0 && (
          <p className="text-xs text-muted-foreground">
            Not available on this PC, so not used:{" "}
            {report.unavailableSensors.map((k) => SENSOR_LABEL[k] ?? k).join(", ")}.
          </p>
        )}
      </CardContent>
    </Card>
  );
}