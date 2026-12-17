// apps/desktop/src/features/diagnostics/ExportButtons.tsx

import { useState } from "react";

import { Button } from "@/components/ui/button";
import type { DiagnosisReport, ExportRequest, Sample, SessionMeta } from "@/types/diagnostics";

import { jsonExport, markdownExport } from "./exportReport";

interface Props {
  session: SessionMeta;
  samples: Sample[];
  report: DiagnosisReport;
}

export default function ExportButtons({ session, samples, report }: Props) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function run(make: () => ExportRequest) {
    setBusy(true);
    setMessage(null);
    try {
      const result = await window.diagnostics.exportFile(make());
      setMessage(result.saved ? `Saved to ${result.path}` : "Export cancelled.");
    } catch (e) {
      setMessage(
        e instanceof Error
          ? e.message.replace(/^Error invoking remote method '[^']*': (Error: )?/, "")
          : String(e)
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button variant="outline" size="sm" disabled={busy} onClick={() => void run(() => markdownExport(session, samples, report))}>
        Export report
      </Button>
      <Button variant="outline" size="sm" disabled={busy} onClick={() => void run(() => jsonExport(session, samples, report))}>
        Export data
      </Button>
      {message && <p className="text-sm text-muted-foreground">{message}</p>}
    </div>
  );
}