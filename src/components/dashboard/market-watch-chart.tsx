"use client";

import { Line, LineChart, ResponsiveContainer, Tooltip } from "recharts";

const DATA = [
  24250, 24180, 24320, 24150, 24420, 24380, 24510, 24460, 24620, 24580,
  24720, 24690, 24810, 24750, 24880, 24820, 24950, 24890, 25020, 24980,
  25100, 25050, 25180, 25130, 25220, 25180, 25310, 25260, 25350, 25290,
].map((value, i) => ({ day: i + 1, value }));

export function MarketWatchChart() {
  return (
    <ResponsiveContainer width="100%" height={88}>
      <LineChart data={DATA} margin={{ top: 8, right: 0, left: 0, bottom: 0 }}>
        <Tooltip
          formatter={(v) => [`${Number(v).toLocaleString("en-IN")}`, "Nifty 50"]}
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
          stroke="#FE4800"
          strokeWidth={1.5}
          dot={false}
          activeDot={{ r: 3, fill: "#FE4800", strokeWidth: 0 }}
        />
      </LineChart>
    </ResponsiveContainer>
  );
}
