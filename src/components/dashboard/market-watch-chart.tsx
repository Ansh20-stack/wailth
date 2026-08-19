"use client";

import { Line, LineChart, ResponsiveContainer, Tooltip } from "recharts";

interface Props {
  /** Real daily closes from getMarketBrief(), oldest first. */
  data: { day: number; value: number }[];
  indexName: string;
}

export function MarketWatchChart({ data, indexName }: Props) {
  if (data.length < 2) {
    return (
      <p className="px-4 pb-3 pt-2 text-[11px] leading-relaxed text-muted-foreground">
        Market history unavailable right now.
      </p>
    );
  }

  // Direction over the window, so the line agrees with the index tile above it.
  const up = data[data.length - 1].value >= data[0].value;
  const stroke = up ? "#047857" : "#e11d48";

  return (
    <ResponsiveContainer width="100%" height={88}>
      <LineChart data={data} margin={{ top: 8, right: 0, left: 0, bottom: 0 }}>
        <Tooltip
          formatter={(v) => [`${Number(v).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`, indexName]}
          labelFormatter={() => ""}
          contentStyle={{
            border: "1px solid oklch(0.922 0 0)",
            borderRadius: 8,
            fontSize: 11,
            padding: "4px 8px",
            boxShadow: "0 2px 8px rgba(0,0,0,0.07)",
          }}
        />
        <Line
          type="monotone"
          dataKey="value"
          stroke={stroke}
          strokeWidth={1.5}
          dot={false}
          activeDot={{ r: 3, fill: stroke, strokeWidth: 0 }}
        />
      </LineChart>
    </ResponsiveContainer>
  );
}
