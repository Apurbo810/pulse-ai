// apps/desktop/src/features/diagnostics/DiagnosticsPage.tsx

import { useEffect, useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { CrashHistory, Sample, SessionMeta } from "@/types/diagnostics";

import { summarizeProcesses } from "./processHistory";
import { useDiagnostics } from "./useDiagnostics";

const DURATIONS = [
  { label: "30 seconds", ms: 30_000 },
  { label: "1 minute", ms: 60_000 },
  { label: "5 minutes", ms: 300_000 },
];

const KIND_LABEL: Record<string, string> = {
  "unexpected-shutdown": "Unexpected shutdowns",
  bluescreen: "Blue screens",
  "hardware-error": "Hardware errors",
  "app-crash": "App crashes",
};

const fmt = (v: number | null | undefined, digits = 1, unit = "") =>
  v === null || v === undefined || !Number.isFinite(v) ? "—" : `${v.toFixed(digits)}${unit}`;

const time = (ms: number) => new Date(ms).toLocaleString();
const secs = (ms: number) => `${Math.round(ms / 1000)} s`;

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4 border-b py-1 text-sm last:border-0">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-medium">{value}</span>
    </div>
  );
}

function LastSample({ sample }: { sample: Sample }) {
  const s = sample;
  return (
    <div className="grid gap-x-8 md:grid-cols-2">
      <div>
        <Row label="CPU usage" value={fmt(s.cpu.usage, 0, " %")} />
        <Row label="CPU cores reported" value={String(s.cpu.perCore.length)} />
        <Row label="CPU clock (% of base)" value={fmt(s.cpu.performancePercent, 0, " %")} />
        <Row label="Memory used" value={fmt(s.memory.usedPercent, 1, " %")} />
        <Row label="Page file used" value={fmt(s.memory.pageFileUsedPercent, 1, " %")} />
        <Row label="Disk active" value={fmt(s.disk.activePercent, 1, " %")} />
        <Row label="Disk queue" value={fmt(s.disk.queueLength, 2)} />
      </div>
      <div>
        <Row label="GPU usage" value={fmt(s.gpu.usage, 0, " %")} />
        <Row label="GPU temperature" value={fmt(s.gpu.temperatureC, 1, " °C")} />
        <Row label="GPU power" value={fmt(s.gpu.powerW, 1, " W")} />
        <Row label="GPU clock" value={fmt(s.gpu.coreClockMHz, 0, " MHz")} />
        <Row label="GPU throttle flags" value={s.gpu.throttleReasons === null ? "—" : `0x${s.gpu.throttleReasons.toString(16)}`} />
        <Row label="Network adapter" value={s.network.adapter ?? "—"} />
        <Row
          label="Network down / up"
          value={`${fmt(s.network.downBytesPerSec === null ? null : s.network.downBytesPerSec / 1024, 0)} / ${fmt(s.network.upBytesPerSec === null ? null : s.network.upBytesPerSec / 1024, 0)} KB/s`}
        />
      </div>
    </div>
  );
}

function SessionDetails({ session }: { session: SessionMeta }) {
  const [samples, setSamples] = useState<Sample[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    setSamples(null);
    setError(null);
    window.diagnostics
      .getSamples(session.id)
      .then((list) => alive && setSamples(list))
      .catch((e) => alive && setError(String(e)));
    return () => {
      alive = false;
    };
  }, [session.id]);

  const history = useMemo(() => (samples ? summarizeProcesses(samples, 10) : null), [samples]);
  const sensors = Object.entries(session.sensors ?? {});
  const timing = Object.entries(session.sensorTiming ?? {});

  return (
    <div className="space-y-4">
      <div className="grid gap-x-8 md:grid-cols-2">
        <div>
          <Row label="State" value={session.state ?? "unknown"} />
          <Row label="Started" value={time(session.startedAt)} />
          <Row label="Length" value={session.endedAt ? secs(session.endedAt - session.startedAt) : "—"} />
          <Row label="Samples (metadata / loaded)" value={`${session.sampleCount} / ${samples?.length ?? "…"}`} />
        </div>
        <div>
          <Row label="Skipped slots" value={String(session.skippedSlots ?? "—")} />
          <Row label="Max tick lag" value={fmt(session.maxLagMs, 0, " ms")} />
          <Row label="Administrator" value={session.isAdmin ? "yes" : "no"} />
          <Row label="Hardware" value={`${session.hardware.cpuName}, ${session.hardware.gpuName ?? "no GPU name"}`} />
        </div>
      </div>

      <div>
        <p className="mb-1 text-sm font-semibold">Sensors that reported data</p>
        <div className="flex flex-wrap gap-2 text-xs">
          {sensors.map(([key, ok]) => (
            <span key={key} className={`rounded-full border px-2 py-0.5 ${ok ? "" : "text-muted-foreground line-through"}`}>
              {key}
            </span>
          ))}
        </div>
      </div>

      {timing.length > 0 && (
        <div>
          <p className="mb-1 text-sm font-semibold">Sensor read times</p>
          <table className="w-full text-sm">
            <thead className="text-left text-muted-foreground">
              <tr><th>Sensor</th><th>Runs</th><th>Average</th><th>Max</th><th>Failures</th></tr>
            </thead>
            <tbody>
              {timing.map(([key, t]) => (
                <tr key={key} className="border-t">
                  <td>{key}</td><td>{t.runs}</td><td>{t.avgMs} ms</td><td>{t.maxMs} ms</td><td>{t.failures}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div>
        <p className="mb-1 text-sm font-semibold">
          Heaviest processes
          {history && <span className="font-normal text-muted-foreground"> (from {history.totalSnapshots} process snapshots)</span>}
        </p>
        {error && <p className="text-sm text-destructive">{error}</p>}
        {history && history.processes.length === 0 && (
          <p className="text-sm text-muted-foreground">No process data in this session.</p>
        )}
        {history && history.processes.length > 0 && (
          <table className="w-full text-sm">
            <thead className="text-left text-muted-foreground">
              <tr>
                <th>Process</th><th>Seen</th><th>CPU avg / max</th><th>Memory avg</th><th>GPU max</th><th>Disk max</th>
              </tr>
            </thead>
            <tbody>
              {history.processes.map((p) => (
                <tr key={p.name} className="border-t">
                  <td>{p.name}{p.maxInstances > 1 ? ` (×${p.maxInstances})` : ""}</td>
                  <td>{Math.round(p.appearedShare * 100)} %</td>
                  <td>{p.avgCpu} / {p.maxCpu} %</td>
                  <td>{p.avgMemoryMB} MB</td>
                  <td>{p.maxGpu} %</td>
                  <td>{p.maxDiskMBps} MB/s</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

function CrashPanel() {
  const [history, setHistory] = useState<CrashHistory | null>(null);
  const [loading, setLoading] = useState(false);

  async function load() {
    setLoading(true);
    try {
      setHistory(await window.diagnostics.crashes(30));
    } catch (e) {
      setHistory({
        generatedAt: Date.now(), days: 30, available: false, error: String(e),
        events: [],
        counts: { "unexpected-shutdown": 0, bluescreen: 0, "hardware-error": 0, "app-crash": 0 },
      });
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle>Crash history (last 30 days)</CardTitle>
        <Button size="sm" variant="outline" disabled={loading} onClick={() => void load()}>
          {loading ? "Reading event log…" : history ? "Reload" : "Load"}
        </Button>
      </CardHeader>
      <CardContent className="space-y-3">
        {!history && <p className="text-sm text-muted-foreground">Reading the Windows event log takes a few seconds.</p>}
        {history && !history.available && (
          <p className="text-sm text-destructive">Could not read the event log: {history.error ?? "unknown error"}</p>
        )}
        {history?.available && (
          <>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              {Object.entries(history.counts).map(([kind, count]) => (
                <div key={kind} className="rounded-md border p-3">
                  <p className="text-2xl font-bold">{count}</p>
                  <p className="text-xs text-muted-foreground">{KIND_LABEL[kind]}</p>
                </div>
              ))}
            </div>
            {history.events.length === 0 ? (
              <p className="text-sm text-muted-foreground">No crashes found.</p>
            ) : (
              <ul className="max-h-72 space-y-1 overflow-y-auto text-sm">
                {history.events.slice(0, 40).map((e, i) => (
                  <li key={i} className="border-b py-1 last:border-0">
                    <span className="text-muted-foreground">{time(e.t)}</span> · <span className="font-medium">{e.title}</span>
                    <p className="text-xs text-muted-foreground">{e.detail}</p>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}

export default function DiagnosticsPage() {
  const { status, sessions, error, start, stop, remove } = useDiagnostics();
  const [duration, setDuration] = useState(60_000);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const selected = sessions.find((s) => s.id === selectedId) ?? null;

  return (
    <div className="space-y-6 p-6">
      <div>
        <h1 className="text-3xl font-bold">Diagnostics</h1>
        <p className="text-muted-foreground">Temporary test screen for the session recorder.</p>
      </div>

      {error && <p className="rounded-md border border-destructive/40 p-3 text-sm text-destructive">{error}</p>}

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>
            {status.recording
              ? `Recording… ${secs(status.elapsedMs)} · ${status.sampleCount} samples`
              : "Recorder idle"}
          </CardTitle>
          <div className="flex items-center gap-2">
            <select
              className="rounded-md border bg-background px-3 py-2 text-sm"
              value={duration}
              disabled={status.recording}
              onChange={(e) => setDuration(Number(e.target.value))}
            >
              {DURATIONS.map((d) => <option key={d.ms} value={d.ms}>{d.label}</option>)}
            </select>
            {status.recording ? (
              <Button variant="destructive" onClick={() => void stop()}>Stop</Button>
            ) : (
              <Button onClick={() => void start(duration)}>Start recording</Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          {status.lastSample ? (
            <LastSample sample={status.lastSample} />
          ) : (
            <p className="text-sm text-muted-foreground">
              {status.recording ? "Waiting for the first sample…" : "Start a recording to see live readings here."}
            </p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Saved sessions</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          {sessions.length === 0 ? (
            <p className="text-sm text-muted-foreground">No sessions yet.</p>
          ) : (
            <ul className="space-y-1">
              {sessions.map((s) => (
                <li key={s.id} className="flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setSelectedId(s.id === selectedId ? null : s.id)}
                    className={`flex-1 rounded-md border px-3 py-2 text-left text-sm transition hover:border-primary/40 ${s.id === selectedId ? "border-primary" : ""}`}
                  >
                    {time(s.startedAt)} · {s.sampleCount} samples · {s.state ?? "unknown"}
                  </button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={status.session?.id === s.id}
                    onClick={() => {
                      if (s.id === selectedId) setSelectedId(null);
                      void remove(s.id);
                    }}
                  >
                    Delete
                  </Button>
                </li>
              ))}
            </ul>
          )}
          {selected && <SessionDetails key={selected.id} session={selected} />}
        </CardContent>
      </Card>

      <CrashPanel />
    </div>
  );
}