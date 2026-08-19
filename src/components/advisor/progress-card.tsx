"use client";

import { useEffect, useState } from "react";
import { Check, ChevronDown, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Screenshot-style analysis checklist: steps appear as the pipeline streams
 * stage/tool events, each getting a ✓ as the next one starts. Collapsible;
 * auto-collapses once the answer begins streaming. A static variant renders
 * a "what ran" summary for historical messages (reconstructed from toolCalls).
 */

export interface ProgressStep {
  id: string;
  title: string;
  subtitle?: string;
  status: "done" | "active" | "pending";
}

const STAGE_STEPS: Record<string, { title: string; subtitle: string }> = {
  router: {
    title: "Understanding your question",
    subtitle: "Breaking down the question and routing it to the right specialist.",
  },
  grounding: {
    title: "Checking live market data",
    subtitle: "Searching current rates, prices and news relevant to you.",
  },
  rag: {
    title: "Reading tax & regulatory rules",
    subtitle: "Retrieving the Indian tax provisions that apply here.",
  },
  context: {
    title: "Assembling your financial context",
    subtitle: "Combining your accounts, history and what we know about you.",
  },
  synthesis: {
    title: "Analyzing your numbers",
    subtitle: "Working through the data to build your answer.",
  },
};

const TOOL_STEP_LABELS: Record<string, string> = {
  get_net_worth: "Reviewing your net worth",
  get_accounts: "Reviewing your accounts",
  get_transaction_summary: "Summarizing the month's cash flow",
  get_spending_by_category: "Breaking down spending by category",
  get_transactions: "Scanning transactions",
  get_monthly_history: "Reading your income & expense trends",
  get_market_brief: "Fetching live market data",
  calc_80c_utilization: "Calculating 80C utilization",
  compare_tax_regimes: "Comparing old vs new tax regimes",
  calc_capital_gains_tax: "Computing capital-gains tax",
  project_goal: "Running goal projections",
  search_tax_rules: "Searching the tax knowledge base",
};

export function stageStep(stage: string, agentName?: string): ProgressStep | null {
  const def = STAGE_STEPS[stage];
  if (!def) return null;
  return {
    id: `stage-${stage}`,
    title: stage === "synthesis" && agentName ? `Analyzing with the ${agentName}` : def.title,
    subtitle: def.subtitle,
    status: "active",
  };
}

export function toolStep(name: string): ProgressStep {
  return {
    id: `tool-${name}-${Date.now()}`,
    title: TOOL_STEP_LABELS[name] ?? name.replace(/_/g, " "),
    status: "active",
  };
}

function StepIcon({ status }: { status: ProgressStep["status"] }) {
  if (status === "done") {
    return (
      <span className="flex size-4 shrink-0 items-center justify-center rounded-full bg-primary/12 text-primary">
        <Check className="size-2.5" strokeWidth={3} />
      </span>
    );
  }
  if (status === "active") {
    return <Loader2 className="size-4 shrink-0 animate-spin text-primary" />;
  }
  return <span className="size-4 shrink-0 rounded-full border border-border" />;
}

export function ProgressCard({
  steps,
  finished,
}: {
  steps: ProgressStep[];
  /** true once the answer has started streaming — collapses the card. */
  finished: boolean;
}) {
  const [open, setOpen] = useState(true);
  const [userToggled, setUserToggled] = useState(false);
  const [elapsed, setElapsed] = useState(0);

  // Turns run 60-180s on the free tier. Without a visible clock a long one is
  // indistinguishable from a hang, which matters most when nobody is there to
  // explain it.
  useEffect(() => {
    if (finished) return;
    const started = Date.now();
    const id = setInterval(() => setElapsed(Math.floor((Date.now() - started) / 1000)), 1000);
    return () => clearInterval(id);
  }, [finished]);

  // Auto-collapse when the answer starts, unless the user pinned it open.
  useEffect(() => {
    if (finished && !userToggled) setOpen(false);
  }, [finished, userToggled]);

  if (steps.length === 0) return null;
  const doneCount = steps.filter((s) => s.status === "done").length;
  const active = steps.find((s) => s.status === "active");

  return (
    <div className="rounded-xl border border-border/70 bg-card">
      <button
        type="button"
        onClick={() => {
          setOpen((o) => !o);
          setUserToggled(true);
        }}
        className="flex w-full items-center gap-2.5 px-4 py-3 text-left"
      >
        {finished ? (
          <StepIcon status="done" />
        ) : (
          <Loader2 className="size-4 shrink-0 animate-spin text-primary" />
        )}
        <span className="min-w-0 flex-1 truncate text-[13px] font-medium">
          {finished
            ? `Analysis complete — ${doneCount} step${doneCount === 1 ? "" : "s"}`
            : (active?.title ?? "Working…")}
        </span>
        {!finished && elapsed > 2 && (
          <span className="shrink-0 tabular-nums text-[12px] text-muted-foreground">
            {elapsed < 60 ? `${elapsed}s` : `${Math.floor(elapsed / 60)}m ${elapsed % 60}s`}
          </span>
        )}
        <ChevronDown
          className={cn("size-4 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")}
        />
      </button>

      {open && (
        <div className="space-y-2.5 border-t border-border/60 px-4 py-3">
          {steps.map((step) => (
            <div key={step.id} className="flex gap-2.5">
              <div className="pt-0.5">
                <StepIcon status={step.status} />
              </div>
              <div className="min-w-0">
                <p
                  className={cn(
                    "text-[13px] leading-tight",
                    step.status === "pending" ? "text-muted-foreground/60" : "text-foreground",
                    step.status === "done" && "text-muted-foreground",
                  )}
                >
                  {step.title}
                </p>
                {step.subtitle && step.status !== "done" && (
                  <p className="mt-0.5 text-[12px] leading-snug text-muted-foreground">
                    {step.subtitle}
                  </p>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** Collapsed static variant for historical messages — rebuilt from toolCalls. */
export function HistoryAnalysisCard({ toolNames }: { toolNames: string[] }) {
  const [open, setOpen] = useState(false);
  if (toolNames.length === 0) return null;

  return (
    <div className="rounded-xl border border-border/70 bg-card">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center gap-2.5 px-4 py-2.5 text-left"
      >
        <StepIcon status="done" />
        <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-muted-foreground">
          Analysis — {toolNames.length} data source{toolNames.length === 1 ? "" : "s"} used
        </span>
        <ChevronDown
          className={cn("size-4 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")}
        />
      </button>
      {open && (
        <div className="space-y-2 border-t border-border/60 px-4 py-2.5">
          {toolNames.map((name) => (
            <div key={name} className="flex items-center gap-2.5">
              <StepIcon status="done" />
              <span className="text-[13px] text-muted-foreground">
                {TOOL_STEP_LABELS[name] ?? name.replace(/_/g, " ")}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
