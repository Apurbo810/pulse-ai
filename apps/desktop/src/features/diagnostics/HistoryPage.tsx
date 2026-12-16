// apps/desktop/src/features/diagnostics/HistoryPage.tsx

import { useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { SessionMeta } from "@/types/diagnostics";

import CompareChart from "./CompareChart";
import { METRICS, type SeriesStats } from "./chartData";
import SessionCharts from "./SessionCharts";
import { compareSummaries, formatChange, summarizeSession, type SessionSummary } from "./sessionStats";
import { useDiagnostics } from "./useDiagnostics";
import { useSessionSamples } from "./useSessionSamples";

const when = (ms: number) => new Date(ms).toLocaleString();
const length = (s: SessionMeta) =>
  s.endedAt ? `${Math.round((s.endedAt - s.startedAt) / 1000)} s` : "—";

function value(stats: SeriesStats | null, pick: "avg" | "max", digits: number, unit: string) {
  return stats ? `${stats[pick].toFixed(digits)} ${unit}` : "—";
}

function SummaryGrid({ summary }: { summary: SessionSummary }) {
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
      {METRICS.map((def) => {
        const stats = summary.metrics[def.key];
        return (
          <div key={def.key} className="rounded-md border p-3">
            <p className="text-xs text-muted-foreground">{def.label}</p>
            <p className="text-lg font-semibold">{value(stats, "avg", def.digits, def.unit)}</p>
            <p className="text-xs text-muted-foreground">max {value(stats, "max", def.digits, def.unit)}</p>
          </div>
        );
      })}
    </div>
  );
}

export default function HistoryPage() {
  const { sessions, error, remove } = useDiagnostics();
  const [ids, setIds] = useState<string[]>([]);

  const finished = useMemo(() => sessions.filter((s) => s.state !== "recording"), [sessions]);

  // Selected sessions that still exist, earliest first
  const picked = ids
    .map((id) => finished.find((s) => s.id === id))
    .filter((s): s is SessionMeta => s !== undefined)
    .sort((x, y) => x.startedAt - y.startedAt);

  const first = useSessionSamples(picked[0]?.id ?? null);
  const second = useSessionSamples(picked[1]?.id ?? null);
  const firstSamples = first.samples;
  const secondSamples = second.samples;

  const summaryA = useMemo(() => (firstSamples ? summarizeSession(firstSamples) : null), [firstSamples]);
  const summaryB = useMemo(() => (secondSamples ? summarizeSession(secondSamples) : null), [secondSamples]);
  const changes = useMemo(
    () => (summaryA && summaryB ? compareSummaries(summaryA, summaryB) : null),
    [summaryA, summaryB]
  );

  // Choosing a third session replaces the oldest choice
  const toggle = (id: string) =>
    setIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id].slice(-2)));

  const labelA = picked[0] ? when(picked[0].startedAt) : "";
  const labelB = picked[1] ? when(picked[1].startedAt) : "";

  return (
    <div className="space-y-6 p-6">
      <div>
        <h1 className="text-3xl font-bold">History</h1>
        <p className="text-muted-foreground">
          Tick one session to open it, or two to compare them (the later one is compared with the earlier one).
        </p>
      </div>

      {error && <p className="rounded-md border border-destructive/40 p-3 text-sm text-destructive">{error}</p>}

      <Card>
        <CardHeader>
          <CardTitle>Saved sessions</CardTitle>
        </CardHeader>
        <CardContent>
          {finished.length === 0 ? (
            <p className="text-sm text-muted-foreground">No finished sessions yet. Record one on the Diagnose page.</p>
          ) : (
            <ul className="space-y-1">
              {finished.map((s) => (
                <li key={s.id} className="flex items-center gap-3 rounded-md border px-3 py-2 text-sm">
                  <input
                    type="checkbox"
                    aria-label={`Select session from ${when(s.startedAt)}`}
                    checked={ids.includes(s.id)}
                    onChange={() => toggle(s.id)}
                  />
                  <span className="flex-1">
                    {when(s.startedAt)} · {length(s)} · {s.sampleCount} samples
                    {s.state === "interrupted" ? " · interrupted" : ""}
                  </span>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setIds((prev) => prev.filter((x) => x !== s.id));
                      void remove(s.id);
                    }}
                  >
                    Delete
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {picked.length === 1 && (
        <div className="space-y-4">
          <h2 className="text-xl font-semibold">{labelA}</h2>
          {first.error && <p className="text-sm text-destructive">{first.error}</p>}
          {first.loading && <p className="text-sm text-muted-foreground">Loading samples…</p>}
          {summaryA && <SummaryGrid summary={summaryA} />}
          {first.samples && <SessionCharts samples={first.samples} />}
        </div>
      )}

      {picked.length === 2 && (
        <div className="space-y-4">
          <h2 className="text-xl font-semibold">Comparison</h2>
          <p className="text-sm text-muted-foreground">
            Earlier: {labelA} · Later: {labelB}. Different recordings are not directly comparable unless you did
            the same thing in both. In the charts, gaps in a line are joined across missing readings.
          </p>
          {(first.error || second.error) && <p className="text-sm text-destructive">{first.error ?? second.error}</p>}
          {(first.loading || second.loading) && <p className="text-sm text-muted-foreground">Loading samples…</p>}

          {changes && (
            <Card>
              <CardContent className="overflow-x-auto p-4">
                <table className="w-full text-sm">
                  <thead className="text-left text-muted-foreground">
                    <tr>
                      <th className="pb-2">Metric</th>
                      <th>Earlier avg</th>
                      <th>Later avg</th>
                      <th>Change</th>
                      <th>Earlier max</th>
                      <th>Later max</th>
                    </tr>
                  </thead>
                  <tbody>
                    {changes.map((c) => (
                      <tr key={c.key} className="border-t">
                        <td className="py-1.5">{c.label}</td>
                        <td>{value(c.a, "avg", c.digits, c.unit)}</td>
                        <td>{value(c.b, "avg", c.digits, c.unit)}</td>
                        <td>{formatChange(c.avgDelta, c.avgPercent, c.digits, c.unit)}</td>
                        <td>{value(c.a, "max", c.digits, c.unit)}</td>
                        <td>{value(c.b, "max", c.digits, c.unit)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          )}

          {firstSamples && secondSamples && (
            <div className="grid gap-4 lg:grid-cols-2">
              {METRICS.filter((def) => {
                const has = (list: typeof firstSamples) =>
                  list.some((s) => def.pick(s) !== null);
                return has(firstSamples) || has(secondSamples);
              }).map((def) => (
                <CompareChart
                  key={def.key}
                  def={def}
                  a={firstSamples}
                  b={secondSamples}
                  labelA="Earlier"
                  labelB="Later"
                />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}