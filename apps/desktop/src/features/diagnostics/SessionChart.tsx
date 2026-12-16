// apps/desktop/src/features/diagnostics/SessionChart.tsx

import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { Card, CardContent } from "@/components/ui/card";

import type { MetricSeries } from "./chartData";

export default function SessionChart({ series }: { series: MetricSeries }) {
  const { def, points, stats } = series;
  const fmt = (value: number) => `${value.toFixed(def.digits)} ${def.unit}`;

  return (
    <Card>
      <CardContent className="space-y-2 p-4">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="text-sm font-semibold">{def.label}</h3>
          {stats && (
            <p className="text-xs text-muted-foreground">
              avg {fmt(stats.avg)} · max {fmt(stats.max)}
            </p>
          )}
        </div>

        {!stats ? (
          <p className="flex h-40 items-center justify-center text-sm text-muted-foreground">
            Not available on this PC
          </p>
        ) : (
          <div className="h-40 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={points} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis
                  dataKey="t"
                  type="number"
                  domain={["dataMin", "dataMax"]}
                  tickFormatter={(v: number) => `${Math.round(v)}s`}
                  tick={{ fontSize: 11 }}
                />
                <YAxis
                  width={40}
                  tick={{ fontSize: 11 }}
                  domain={
                    def.axis === "percent"
                      ? [0, (dataMax: number) => Math.max(100, Math.ceil(dataMax))]
                      : [0, "auto"]
                  }
                />
                <Tooltip
                  formatter={(value) => (typeof value === "number" ? fmt(value) : "—")}
                  labelFormatter={(label) => `${Number(label).toFixed(0)} s`}
                  contentStyle={{
                    background: "var(--popover)",
                    color: "var(--popover-foreground)",
                    border: "1px solid var(--border)",
                    borderRadius: 8,
                    fontSize: 12,
                  }}
                />
                <Line
                  name={def.label}
                  dataKey="value"
                  type="linear"
                  stroke={def.color}
                  strokeWidth={2}
                  dot={false}
                  connectNulls={false}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </CardContent>
    </Card>
  );
}