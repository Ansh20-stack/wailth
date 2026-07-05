"use client";

import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  ResponsiveContainer,
} from "recharts";

export interface ChartPoint {
  day: number;
  current: number;
  previous: number;
}

interface Props {
  data: ChartPoint[];
  budget: number;
  currentLabel: string;
  previousLabel: string;
}

const ORANGE = "#FE4800";
const GRAY = "oklch(0.65 0 0)";
const BORDER = "oklch(0.922 0 0)";

function fmtY(n: number) {
  if (n >= 100000) return `₹${(n / 100000).toFixed(1)}L`;
  if (n >= 1000) return `₹${(n / 1000).toFixed(0)}K`;
  return `₹${n}`;
}

function CustomTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div
      style={{
        background: "#fff",
        border: "1px solid oklch(0.922 0 0)",
        borderRadius: 10,
        padding: "8px 12px",
        boxShadow: "0 2px 12px rgba(0,0,0,0.08)",
        fontFamily: "var(--font-sans)",
      }}
    >
      <p style={{ fontSize: 11, color: "oklch(0.556 0 0)", marginBottom: 6 }}>
        Day {label}
      </p>
      {[...payload].reverse().map((p: any) => (
        <div
          key={p.dataKey}
          style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 3 }}
        >
          <span
            style={{
              width: 8,
              height: 8,
              borderRadius: "50%",
              background: p.color,
              flexShrink: 0,
            }}
          />
          <span style={{ fontSize: 12, color: "oklch(0.556 0 0)" }}>{p.name}:</span>
          <span style={{ fontSize: 12, fontWeight: 600, fontVariantNumeric: "tabular-nums" }}>
            ₹{Number(p.value).toLocaleString("en-IN")}
          </span>
        </div>
      ))}
    </div>
  );
}

export function CumulativeSpendingChart({
  data,
  budget,
  currentLabel,
  previousLabel,
}: Props) {
  const ticks = [1, 8, 15, 22, 29].filter((d) => d <= (data.at(-1)?.day ?? 30));

  return (
    <ResponsiveContainer width="100%" height={200}>
      <AreaChart data={data} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
        <defs>
          <linearGradient id="spendGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={ORANGE} stopOpacity={0.13} />
            <stop offset="100%" stopColor={ORANGE} stopOpacity={0} />
          </linearGradient>
        </defs>

        <CartesianGrid strokeDasharray="3 3" stroke={BORDER} vertical={false} />

        <XAxis
          dataKey="day"
          ticks={ticks}
          tickFormatter={(d) => String(d).padStart(2, "0")}
          tick={{ fontSize: 11, fill: GRAY, fontFamily: "var(--font-sans)" }}
          axisLine={false}
          tickLine={false}
          dy={6}
        />
        <YAxis
          tickFormatter={fmtY}
          tick={{ fontSize: 11, fill: GRAY, fontFamily: "var(--font-sans)" }}
          axisLine={false}
          tickLine={false}
          width={46}
        />

        <ReferenceLine
          y={budget}
          stroke={GRAY}
          strokeDasharray="5 4"
          strokeOpacity={0.45}
          label={{
            value: `₹${(budget / 1000).toFixed(0)}K Budget`,
            position: "insideTopRight",
            fontSize: 10,
            fill: GRAY,
            dy: -4,
          }}
        />

        <Tooltip content={<CustomTooltip />} />

        {/* Previous month — gray dashed, no fill */}
        <Area
          type="monotone"
          dataKey="previous"
          name={previousLabel}
          stroke={GRAY}
          strokeWidth={1.5}
          strokeDasharray="4 3"
          fill="none"
          dot={false}
          activeDot={{ r: 3, fill: GRAY, strokeWidth: 0 }}
        />

        {/* Current month — orange, gradient fill */}
        <Area
          type="monotone"
          dataKey="current"
          name={currentLabel}
          stroke={ORANGE}
          strokeWidth={2}
          fill="url(#spendGrad)"
          dot={false}
          activeDot={{ r: 4, fill: ORANGE, strokeWidth: 0 }}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}
