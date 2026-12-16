// apps/desktop/src/features/diagnostics/CompareChart.tsx

import { useMemo } from "react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { Card, CardContent } from "@/components/ui/card";
import type { Sample } from "@/types/diagnostics";

import { buildMetric, type MetricDef } from "./chartData";
import { overlaySeries } from "./sessionStats";

interface Props {
  def: MetricDef;
  a: Sample[];
  b: Sample[];
  labelA: string;
  labelB: string;
}

export default function CompareChart({ def, a, b, labelA, labelB }: Props) {
  // A high point limit keeps both series unaveraged, so their times line up
  const data = useMemo(
    () => overlaySeries(buildMetric(a, def, 2000).points, buildMetric(b, def, 2000).points),
    [a, b, def]
  );
  const fmt = (v: number) => `${v.toFixed(def.digits)} ${def.unit}`;

  return (
    <Card>
      <CardContent className="space-y-2 p-4">
        <h3 className="text-sm font-semibold">{def.label}</h3>
        <div className="h-44 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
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
              <Legend wrapperStyle={{ fontSize: 12 }} />
              {/* connectNulls: the two sessions rarely share exact sample times */}
              <Line name={labelA} dataKey="a" type="linear" stroke="#64748b" strokeWidth={2} dot={false} connectNulls isAnimationActive={false} />
              <Line name={labelB} dataKey="b" type="linear" stroke={def.color} strokeWidth={2} dot={false} connectNulls isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  );
}