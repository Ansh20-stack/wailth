"use client";

import { useEffect, useRef, useState } from "react";
import {
  BarChart,
  Bar,
  Cell,
  XAxis,
  Tooltip,
  ResponsiveContainer,
  ReferenceArea,
  useActiveTooltipDataPoints,
  useActiveTooltipCoordinate,
  useIsTooltipActive,
} from "recharts";

export interface MonthlyPoint {
  month: string;
  label: string;
  income: number;
  expenses: number;
}

interface Props {
  data: MonthlyPoint[];
  currentMonth: string;
  onHover?: (data: MonthlyPoint | null, x?: number) => void;
}

// Syncs tooltip data to parent (for the HoverCard above the chart).
function HoverBridge({ onHover }: { onHover?: (d: MonthlyPoint | null, x?: number) => void }) {
  const active = useIsTooltipActive();
  const points = useActiveTooltipDataPoints<MonthlyPoint>();
  const coord  = useActiveTooltipCoordinate();

  const cb = useRef(onHover);
  cb.current = onHover;

  const month = active && points?.length ? points[0].month : null;
  const x     = coord?.x;
  const pointsRef = useRef(points);
  pointsRef.current = points;

  useEffect(() => {
    if (month && pointsRef.current?.length) {
      cb.current?.(pointsRef.current[0], x);
    } else {
      cb.current?.(null);
    }
  }, [month, x]);

  return null;
}

// Inactive colors: clearly visible but distinctly lighter than active
const INCOME_ACTIVE   = "#FE4800";
const INCOME_INACTIVE = "#FFAA85";
const EXPENSE_ACTIVE   = "#FF9A73";
const EXPENSE_INACTIVE = "#FFC9B3";

export function BreakdownBarChart({ data, currentMonth, onHover }: Props) {
  const currentLabel = data.find((d) => d.month === currentMonth)?.label;

  // Driven directly from BarChart.onMouseMove — one render cycle, no useEffect lag
  const [hoveredLabel, setHoveredLabel] = useState<string | null>(null);

  return (
    <ResponsiveContainer width="100%" height={270}>
      <BarChart
        data={data}
        layout="horizontal"
        barGap={4}
        barCategoryGap="20%"
        margin={{ top: 92, right: 4, left: 4, bottom: 4 }}
        onMouseMove={(state) => setHoveredLabel((state.activeLabel as string) ?? null)}
        onMouseLeave={() => setHoveredLabel(null)}
      >
        {currentLabel && (
          <ReferenceArea
            x1={currentLabel}
            x2={currentLabel}
            fill="#f5f5f2"
            stroke="oklch(0.88 0 0)"
            strokeWidth={1}
            radius={10}
          />
        )}

        <XAxis
          dataKey="label"
          tick={(props: { x?: string | number; y?: string | number; payload?: { value?: string } }) => {
            const x   = Number(props.x ?? 0);
            const y   = Number(props.y ?? 0);
            const val = props.payload?.value ?? "";
            const isCurrent = val === currentLabel;
            return (
              <text
                x={x}
                y={y + 10}
                textAnchor="middle"
                fontSize={11}
                fontWeight={isCurrent ? 600 : 400}
                fill={isCurrent ? "oklch(0.145 0 0)" : "oklch(0.6 0 0)"}
              >
                {val}
              </text>
            );
          }}
          axisLine={false}
          tickLine={false}
        />

        {/* Tooltip: enables full-column cursor highlight; renders no content */}
        <Tooltip
          cursor={{ fill: "rgba(0,0,0,0.04)", radius: 6 }}
          animationDuration={0}
          content={() => null}
        />

        <HoverBridge onHover={onHover} />

        <Bar dataKey="income" radius={[3, 3, 0, 0]} maxBarSize={160} animationDuration={450} animationEasing="ease-in-out">
          {data.map((entry) => {
            const lit = entry.label === currentLabel || entry.label === hoveredLabel;
            return <Cell key={entry.label} fill={lit ? INCOME_ACTIVE : INCOME_INACTIVE} />;
          })}
        </Bar>

        <Bar dataKey="expenses" radius={[3, 3, 0, 0]} maxBarSize={160} animationDuration={450} animationEasing="ease-in-out">
          {data.map((entry) => {
            const lit = entry.label === currentLabel || entry.label === hoveredLabel;
            return <Cell key={entry.label} fill={lit ? EXPENSE_ACTIVE : EXPENSE_INACTIVE} />;
          })}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
