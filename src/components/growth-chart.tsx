"use client"

import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import { formatMetricValue, monthLabel } from "@/lib/format"

export function GrowthChart({
  title,
  unit,
  points,
}: {
  title: string
  unit: string
  points: { period: string; value: number }[]
}) {
  const data = points.map((point) => ({
    ...point,
    label: point.period.length === 10 ? point.period.slice(5) : monthLabel(point.period),
  }))

  return (
    <section className="rounded-xl bg-card p-4 ring-1 ring-foreground/10">
      <h3 className="text-sm font-medium">{title}</h3>
      <div className="mt-3 h-56">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid stroke="#e0d8cb" vertical={false} />
            <XAxis
              dataKey="label"
              tick={{ fontSize: 11, fill: "#6b645c" }}
              tickLine={false}
              axisLine={false}
              interval="preserveStartEnd"
            />
            <YAxis tick={{ fontSize: 11, fill: "#6b645c" }} tickLine={false} axisLine={false} width={44} />
            <Tooltip
              formatter={(value) => formatMetricValue(unit, Number(value ?? 0))}
              contentStyle={{
                background: "#fffcf7",
                border: "1px solid #e0d8cb",
                borderRadius: 8,
                fontSize: 12,
              }}
            />
            <Area type="monotone" dataKey="value" stroke="#0e6b4f" fill="#0e6b4f" fillOpacity={0.16} strokeWidth={2} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </section>
  )
}
