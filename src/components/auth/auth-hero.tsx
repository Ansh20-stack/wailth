"use client";

import { ArrowUp, Sparkles } from "lucide-react";

// Organic stock-style growth curve — 22 cubic bezier segments, viewBox 0 0 600 160
const CHART_LINE =
  "M 0 148 C 7 147, 15 144, 24 143 C 32 142, 37 146, 46 143 C 54 140, 60 137, 68 135 C 76 133, 81 137, 90 134 C 99 131, 106 126, 115 123 C 124 120, 129 124, 138 121 C 147 118, 154 113, 163 110 C 172 107, 177 111, 186 108 C 195 105, 202 100, 211 97 C 220 94, 225 97, 234 94 C 243 91, 250 86, 260 82 C 270 78, 277 75, 288 71 C 299 67, 305 70, 316 66 C 327 62, 335 57, 346 52 C 357 47, 365 44, 376 39 C 387 34, 397 31, 409 26 C 421 21, 433 18, 445 16 C 457 14, 469 11, 481 10 C 493 9, 505 7, 518 8 C 530 9, 542 13, 554 15 C 560 16, 564 16, 570 15";

const CHART_AREA =
  "M 0 148 C 7 147, 15 144, 24 143 C 32 142, 37 146, 46 143 C 54 140, 60 137, 68 135 C 76 133, 81 137, 90 134 C 99 131, 106 126, 115 123 C 124 120, 129 124, 138 121 C 147 118, 154 113, 163 110 C 172 107, 177 111, 186 108 C 195 105, 202 100, 211 97 C 220 94, 225 97, 234 94 C 243 91, 250 86, 260 82 C 270 78, 277 75, 288 71 C 299 67, 305 70, 316 66 C 327 62, 335 57, 346 52 C 357 47, 365 44, 376 39 C 387 34, 397 31, 409 26 C 421 21, 433 18, 445 16 C 457 14, 469 11, 481 10 C 493 9, 505 7, 518 8 C 530 9, 542 13, 554 15 C 560 16, 564 16, 570 15 L 570 160 L 0 160 Z";

const DATE_LABELS = ["APR 27", "MAY 04", "MAY 11", "MAY 18", "MAY 25"] as const;

interface StarItem {
  top: string;
  left?: string;
  right?: string;
  size: number;
  color: string;
  opacity: number;
}

const STARS: StarItem[] = [
  // top band
  { top: "3%",  right: "28%", size: 12, color: "#ffffff", opacity: 0.70 },
  { top: "5%",  right: "22%", size: 18, color: "#ffffff", opacity: 0.85 },
  { top: "7%",  left: "38%",  size: 7,  color: "#ffffff", opacity: 0.45 },
  { top: "11%", left: "65%",  size: 10, color: "#ffffff", opacity: 0.60 },
  { top: "13%", left: "20%",  size: 6,  color: "#FE4800", opacity: 0.50 },
  { top: "17%", right: "10%", size: 14, color: "#FE4800", opacity: 0.80 },
  // upper-middle
  { top: "21%", right: "18%", size: 10, color: "#ffffff", opacity: 0.55 },
  { top: "24%", left: "50%",  size: 7,  color: "#ffffff", opacity: 0.40 },
  { top: "27%", left: "4%",   size: 8,  color: "#ffffff", opacity: 0.55 },
  { top: "31%", right: "5%",  size: 6,  color: "#FE4800", opacity: 0.45 },
  { top: "34%", left: "32%",  size: 9,  color: "#ffffff", opacity: 0.35 },
  { top: "37%", left: "80%",  size: 16, color: "#ffffff", opacity: 0.65 },
  // mid
  { top: "41%", right: "30%", size: 7,  color: "#ffffff", opacity: 0.40 },
  { top: "44%", left: "14%",  size: 10, color: "#FE4800", opacity: 0.60 },
  { top: "49%", left: "53%",  size: 8,  color: "#FE4800", opacity: 0.40 },
  { top: "52%", right: "8%",  size: 11, color: "#ffffff", opacity: 0.45 },
  { top: "54%", right: "16%", size: 12, color: "#ffffff", opacity: 0.50 },
  // lower-middle
  { top: "59%", left: "28%",  size: 7,  color: "#ffffff", opacity: 0.35 },
  { top: "63%", left: "7%",   size: 8,  color: "#FE4800", opacity: 0.45 },
  { top: "67%", right: "25%", size: 9,  color: "#ffffff", opacity: 0.38 },
  { top: "72%", left: "60%",  size: 6,  color: "#FE4800", opacity: 0.35 },
  { top: "74%", left: "70%",  size: 14, color: "#ffffff", opacity: 0.40 },
  // bottom
  { top: "79%", left: "43%",  size: 10, color: "#ffffff", opacity: 0.35 },
  { top: "83%", right: "12%", size: 8,  color: "#ffffff", opacity: 0.38 },
  { top: "87%", left: "23%",  size: 8,  color: "#FE4800", opacity: 0.35 },
  { top: "91%", right: "22%", size: 10, color: "#ffffff", opacity: 0.45 },
  { top: "94%", left: "55%",  size: 7,  color: "#ffffff", opacity: 0.30 },
];


export function AuthHero() {
  return (
    <div className="relative flex h-full w-full flex-col items-start justify-center overflow-hidden px-12 py-8">
      {/* SVG filter for liquid glass distortion */}
      <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden>
        <defs>
          <filter id="glass-distortion" x="0%" y="0%" width="100%" height="100%">
            <feTurbulence type="fractalNoise" baseFrequency="0.02 0.02" numOctaves={2} seed={92} result="noise" />
            <feGaussianBlur in="noise" stdDeviation={2} result="blurred" />
            <feDisplacementMap in="SourceGraphic" in2="blurred" scale={110} xChannelSelector="R" yChannelSelector="G" />
          </filter>
        </defs>
      </svg>

      {/* Diamond sparkle ✦ stars */}
      {STARS.map((s, i) => (
        <span
          key={i}
          aria-hidden
          className="pointer-events-none absolute select-none"
          style={{
            top: s.top,
            left: s.left,
            right: s.right,
            fontSize: s.size,
            color: s.color,
            opacity: s.opacity,
            lineHeight: 1,
          }}
        >
          ✦
        </span>
      ))}

      {/* Orange shooting star */}
      <div className="auth-comet" aria-hidden />

      {/* Main content */}
      <div className="relative z-10 flex w-full max-w-[460px] flex-col gap-5">

        {/* 3-line hero headline */}
        <div>
          <h2
            className="font-jakarta font-medium text-[40px] leading-[1.1] tracking-[-0.02em]"
          >
            <span className="block text-white">Track spending.</span>
            <span className="block text-white">Plan for tomorrow.</span>
            <span className="block text-primary">Grow your wealth.</span>
          </h2>
          <p className="mt-2 font-jakarta font-medium text-[13px] leading-relaxed text-white/55">
            AI-powered wealth management,{" "}
            <span className="font-medium text-primary">built for your future.</span>
          </p>
        </div>

        {/* Wealth Overview card */}
        <div className="relative w-full">
          <div className="wealth-card-glow w-full">
            <div className="relative z-10 p-4">

            {/* Card header */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="flex size-6 flex-shrink-0 items-center justify-center rounded-full bg-primary">
                  <Sparkles className="size-3 text-white" />
                </div>
                <span className="font-jakarta text-[13px] font-medium text-white/80">Wealth Overview</span>
              </div>
              <span className="font-jakarta cursor-pointer rounded border border-white/10 px-2.5 py-1 text-[11px] font-medium text-white/35 transition-colors hover:border-white/20">
                View insights →
              </span>
            </div>

            {/* Net worth */}
            <p className="mt-3 text-[10px] font-medium uppercase tracking-widest text-white/40">
              Total Net Worth
            </p>
            <p className="mt-1 font-jakarta text-[32px] font-bold leading-none tracking-tight text-white">
              <span className="font-sans">₹</span>12,47,380
            </p>
            <p className="mt-1.5 flex items-center gap-1 font-jakarta text-[12px] font-medium text-primary">
              <ArrowUp className="size-3" />
              8.7%
              <span className="font-normal text-white/40">vs last 30 days</span>
            </p>

            {/* Dense SVG chart */}
            <div className="mt-3">
              <svg
                viewBox="0 0 600 160"
                preserveAspectRatio="none"
                className="h-[88px] w-full overflow-visible"
              >
                <defs>
                  <linearGradient id="chartStroke" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#8C2900" />
                    <stop offset="100%" stopColor="#FE4800" />
                  </linearGradient>
                  <linearGradient id="chartArea" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%"   stopColor="rgba(254,72,0,0.80)" />
                    <stop offset="45%"  stopColor="rgba(254,72,0,0.25)" />
                    <stop offset="100%" stopColor="rgba(254,72,0,0)" />
                  </linearGradient>
                  <filter id="chartGlow" x="-5%" y="-80%" width="110%" height="260%">
                    <feGaussianBlur in="SourceGraphic" stdDeviation="4" result="blur" />
                    <feMerge>
                      <feMergeNode in="blur" />
                      <feMergeNode in="blur" />
                      <feMergeNode in="SourceGraphic" />
                    </feMerge>
                  </filter>
                  <filter id="dotGlow" x="-200%" y="-200%" width="500%" height="500%">
                    <feGaussianBlur in="SourceGraphic" stdDeviation="4" result="blur" />
                    <feMerge>
                      <feMergeNode in="blur" />
                      <feMergeNode in="SourceGraphic" />
                    </feMerge>
                  </filter>
                </defs>

                <path d={CHART_AREA} fill="url(#chartArea)" />
                <path
                  d={CHART_LINE}
                  fill="none"
                  stroke="url(#chartStroke)"
                  strokeWidth="3"
                  strokeLinecap="round"
                  filter="url(#chartGlow)"
                />

                {/* End dot — glow → orange → white */}
                <circle cx="570" cy="15" r="7" fill="rgba(254,72,0,0.45)" filter="url(#dotGlow)" />
                <circle cx="570" cy="15" r="4" fill="#FE4800" />
                <circle cx="570" cy="15" r="2" fill="#FFFFFF" />
              </svg>

              <div className="mt-1.5 flex justify-between font-jakarta text-[10px] font-medium tracking-wider text-white/30">
                {DATE_LABELS.map((label) => (
                  <span key={label}>{label}</span>
                ))}
              </div>
            </div>
            </div>
          </div>
        </div>

      </div>


    </div>
  );
}
