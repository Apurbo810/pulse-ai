// apps/desktop/src/features/diagnostics/DiagnosePage.tsx

import { useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

import DiagnosisReportPanel from "./DiagnosisReportPanel";
import DeveloperDetails from "./DeveloperDetails";
import SessionCharts from "./SessionCharts";
import { useDiagnosisReport } from "./useDiagnosisReport";
import { useDiagnostics } from "./useDiagnostics";
import { useSessionSamples } from "./useSessionSamples";
import ExportButtons from "./ExportButtons";

const LENGTHS = [
  { label: "30 seconds", ms: 30_000 },
  { label: "1 minute", ms: 60_000 },
  { label: "5 minutes", ms: 300_000 },
];

const secs = (ms: number) => `${Math.round(ms / 1000)} s`;
const percent = (v: number | null | undefined) =>
  v === null || v === undefined ? "—" : `${Math.round(v)} %`;

export default function DiagnosePage() {
  const { status, sessions, error, start, stop, remove } = useDiagnostics();
  const [length, setLength] = useState(60_000);
  const [pickedId, setPickedId] = useState<string | null>(null);

  // A session that is still recording has no complete data yet
  const finished = useMemo(
    () => sessions.filter((s) => s.state !== "recording"),
    [sessions]
  );

  const picked = finished.find((s) => s.id === pickedId) ?? null;
  const shown = picked ?? finished[0] ?? null; // newest first
  const { samples, loading, error: loadError } = useSessionSamples(shown?.id ?? null);
  const { report, crashesLoading } = useDiagnosisReport(shown, samples);

  const total = status.maxDurationMs ?? length;
  const progress = Math.min(100, Math.round((status.elapsedMs / total) * 100));
  const sample = status.lastSample;

  return (
    <div className="space-y-6 p-6">
      <div>
        <h1 className="text-3xl font-bold">Diagnose my PC</h1>
        <p className="text-muted-foreground">
          Record what your PC is doing while the problem happens, then look at the result.
        </p>
      </div>

      {error && (
        <p className="rounded-md border border-destructive/40 p-3 text-sm text-destructive">{error}</p>
      )}

      <Card>
        <CardHeader>
          <CardTitle>{status.recording ? "Recording…" : "Start a diagnosis"}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {status.recording ? (
            <>
              <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                <div className="h-full bg-primary transition-all" style={{ width: `${progress}%` }} />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
                <p className="text-muted-foreground">
                  {secs(status.elapsedMs)} of {secs(total)} · {status.sampleCount} samples
                </p>
                <p>
                  CPU {percent(sample?.cpu.usage)} · Memory {percent(sample?.memory.usedPercent)} · GPU{" "}
                  {percent(sample?.gpu.usage)}
                </p>
                <Button variant="destructive" onClick={() => void stop()}>
                  Stop
                </Button>
              </div>
            </>
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              <select
                className="rounded-md border bg-background px-3 py-2 text-sm"
                value={length}
                onChange={(e) => setLength(Number(e.target.value))}
              >
                {LENGTHS.map((l) => (
                  <option key={l.ms} value={l.ms}>
                    {l.label}
                  </option>
                ))}
              </select>
              <Button
                onClick={() => {
                  setPickedId(null); // show the new recording when it ends
                  void start(length);
                }}
              >
                Diagnose my PC
              </Button>
              <p className="text-sm text-muted-foreground">
                Use your PC as usual, or repeat what makes it slow, while it records.
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      {shown ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <h2 className="text-xl font-semibold">Results</h2>
              <select
                className="rounded-md border bg-background px-3 py-2 text-sm"
                value={shown.id}
                onChange={(e) => setPickedId(e.target.value)}
              >
                {finished.map((s) => (
                  <option key={s.id} value={s.id}>
                    {new Date(s.startedAt).toLocaleString()}
                    {s.state === "interrupted" ? " (interrupted)" : ""}
                  </option>
                ))}
              </select>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setPickedId(null);
                void remove(shown.id);
              }}
            >
              Delete this session
            </Button>
          </div>

          <p className="text-sm text-muted-foreground">
            {shown.sampleCount} samples
            {shown.endedAt ? ` over ${secs(shown.endedAt - shown.startedAt)}` : ""}. Gaps in a line mean the
            PC did not report that value at that moment.
          </p>
          {shown.games && shown.games.length > 0 && (
            <p className="text-sm">Game during this recording: {shown.games.join(", ")}</p>
          )}

          {report && <DiagnosisReportPanel report={report} crashesLoading={crashesLoading} />}
          {report && samples && <ExportButtons session={shown} samples={samples} report={report} />}
          {loadError && <p className="text-sm text-destructive">{loadError}</p>}
          {loading && <p className="text-sm text-muted-foreground">Loading samples…</p>}
          {samples && <SessionCharts samples={samples} />}
        </div>
      ) : (
        !status.recording && (
          <p className="text-sm text-muted-foreground">No recordings yet. Press "Diagnose my PC" to make one.</p>
        )
      )}

      <DeveloperDetails status={status} sessions={sessions} />
    </div>
  );
}