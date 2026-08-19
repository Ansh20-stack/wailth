"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { AlertCircle, ArrowUp, ChevronRight, Loader2, MessageSquarePlus, MoreHorizontal, Pencil, Pin, PinOff, RotateCw, Sparkles, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  deleteConversationAction,
  renameConversationAction,
  setConversationPinnedAction,
} from "@/lib/actions/conversations";
import { cn } from "@/lib/utils";
import type { VizPayload } from "@/lib/ai/types";
import { ChatMessage } from "./message";
import { VizCard } from "./viz-card";
import {
  HistoryAnalysisCard,
  ProgressCard,
  stageStep,
  toolStep,
  type ProgressStep,
} from "./progress-card";

interface UiMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  viz?: VizPayload[];
  toolNames?: string[];
  /**
   * A turn that failed. Roughly one in eight fails on the free NIM tier, and a
   * toast disappears — leaving an unattended reader with a dead chat and no
   * explanation. The question is kept so it can be retried in place.
   */
  error?: { detail: string; question: string };
}

interface ConversationSummary {
  id: string;
  title: string;
  agentKey: string | null;
  pinned: boolean;
}

const AGENT_LABELS: Record<string, string> = {
  forecasting: "Forecasting Agent",
  investment: "Investment Agent",
  spending: "Spending Agent",
  general: "General Advisor",
};

/** Parse SSE frames out of a streamed body. */
function parseSseChunk(buffer: string): { frames: { event: string; data: string }[]; rest: string } {
  const frames: { event: string; data: string }[] = [];
  const parts = buffer.split("\n\n");
  const rest = parts.pop() ?? "";
  for (const part of parts) {
    let event = "message";
    let data = "";
    for (const line of part.split("\n")) {
      if (line.startsWith("event: ")) event = line.slice(7).trim();
      else if (line.startsWith("data: ")) data += line.slice(6);
    }
    if (data) frames.push({ event, data });
  }
  return { frames, rest };
}

const SUGGESTIONS = [
  "How much of my 80C limit have I used this year?",
  "Where did most of my money go last month?",
  "Can I retire at 50 with my current savings rate?",
  "Should I increase my Nifty SIP right now?",
];

export function AdvisorChat({
  conversations,
  initialConversationId,
  initialMessages,
  firstName,
  initialInput,
}: {
  conversations: ConversationSummary[];
  initialConversationId: string | null;
  initialMessages: UiMessage[];
  firstName: string;
  /** Question seeded from ?q= — lets other pages hand a question over. */
  initialInput?: string;
}) {
  const router = useRouter();
  const [conversationId, setConversationId] = useState<string | null>(initialConversationId);
  const [messages, setMessages] = useState<UiMessage[]>(initialMessages);
  const [input, setInput] = useState(initialInput ?? "");
  const [busy, setBusy] = useState(false);
  const [agent, setAgent] = useState<string | null>(null);
  const [steps, setSteps] = useState<ProgressStep[]>([]);
  const [liveViz, setLiveViz] = useState<VizPayload[]>([]);
  const [streamText, setStreamText] = useState("");
  const [recentsOpen, setRecentsOpen] = useState(true);
  const [renameTarget, setRenameTarget] = useState<{ id: string; title: string } | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, streamText, steps, liveViz]);

  useEffect(() => () => abortRef.current?.abort(), []);

  const send = useCallback(
    async (text: string) => {
      const message = text.trim();
      if (!message || busy) return;

      setBusy(true);
      setInput("");
      setAgent(null);
      setSteps([]);
      setLiveViz([]);
      setStreamText("");
      setMessages((prev) => [...prev, { id: `u-${Date.now()}`, role: "user", content: message }]);

      const controller = new AbortController();
      abortRef.current = controller;
      let acc = "";
      const vizAcc: VizPayload[] = [];
      const usedTools: string[] = [];
      let currentAgent: string | null = null;

      /** Append a step, completing every step that was still active. */
      const pushStep = (step: ProgressStep) =>
        setSteps((prev) => [
          ...prev.map((s): ProgressStep => (s.status === "active" ? { ...s, status: "done" } : s)),
          step,
        ]);

      try {
        const res = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ conversationId: conversationId ?? undefined, message }),
          signal: controller.signal,
        });

        if (!res.ok || !res.body) {
          const err = await res.json().catch(() => null);
          throw new Error(err?.error ?? `Request failed (${res.status})`);
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const { frames, rest } = parseSseChunk(buffer);
          buffer = rest;

          for (const frame of frames) {
            const payload = JSON.parse(frame.data);
            switch (frame.event) {
              case "stage": {
                const step = stageStep(
                  payload.stage,
                  currentAgent ? AGENT_LABELS[currentAgent] : undefined,
                );
                if (step) pushStep(step);
                break;
              }
              case "route":
                currentAgent = payload.agent;
                setAgent(payload.agent);
                break;
              case "tool":
                if (payload.phase === "start") {
                  usedTools.includes(payload.name) || usedTools.push(payload.name);
                  pushStep(toolStep(payload.name));
                } else {
                  setSteps((prev) => {
                    const idx = prev.findLastIndex(
                      (s) => s.id.startsWith(`tool-${payload.name}-`) && s.status === "active",
                    );
                    if (idx === -1) return prev;
                    const next = [...prev];
                    next[idx] = { ...next[idx], status: "done" };
                    return next;
                  });
                }
                break;
              case "viz": {
                const viz = payload.viz as VizPayload;
                const at = vizAcc.findIndex((v) => v.kind === viz.kind);
                if (at >= 0) vizAcc[at] = viz;
                else vizAcc.push(viz);
                setLiveViz([...vizAcc]);
                break;
              }
              case "revise":
                // Draft failed the quality gate — discard it; a rewrite follows.
                acc = "";
                setStreamText("");
                pushStep({
                  id: `revise-${Date.now()}`,
                  title: "Refining the answer",
                  subtitle: "Running a final quality pass before presenting it.",
                  status: "active",
                });
                break;
              case "text":
                if (!acc) {
                  // Answer starting — everything in the checklist is complete.
                  setSteps((prev) =>
                    prev.map((s): ProgressStep => (s.status === "done" ? s : { ...s, status: "done" })),
                  );
                }
                acc += payload.delta;
                setStreamText(acc);
                break;
              case "done":
                if (!conversationId) {
                  setConversationId(payload.conversationId);
                  // Put the conversation id in the URL so the page's key
                  // changes on the next "New conversation" click (otherwise
                  // /advisor → /advisor is a no-op and state never resets).
                  // The remount reloads this answer from the DB, now persisted.
                  router.replace(`/advisor?c=${payload.conversationId}`);
                }
                break;
              case "error":
                throw new Error(payload.message);
            }
          }
        }

        if (acc) {
          setMessages((prev) => [
            ...prev,
            {
              id: `a-${Date.now()}`,
              role: "assistant",
              content: acc,
              viz: vizAcc.slice(0, 3),
              toolNames: usedTools,
            },
          ]);
        }
      } catch (err) {
        if (!(err instanceof DOMException && err.name === "AbortError")) {
          const detail = err instanceof Error ? err.message : "Something went wrong.";
          setMessages((prev) => [
            ...prev,
            // Keep whatever streamed before the failure — a partial answer is
            // still worth reading.
            ...(acc
              ? [
                  {
                    id: `a-${Date.now()}`,
                    role: "assistant" as const,
                    content: acc,
                    viz: vizAcc.slice(0, 3),
                  },
                ]
              : []),
            {
              id: `e-${Date.now()}`,
              role: "assistant" as const,
              content: "",
              error: { detail, question: message },
            },
          ]);
        }
      } finally {
        setBusy(false);
        setSteps([]);
        setLiveViz([]);
        setStreamText("");
        abortRef.current = null;
      }
    },
    [busy, conversationId, router],
  );

  const openConversation = (id: string | null) => {
    if (busy) abortRef.current?.abort();
    router.push(id ? `/advisor?c=${id}` : "/advisor");
  };

  const handleDelete = async (id: string) => {
    const res = await deleteConversationAction(id);
    if (res?.error) {
      toast.error(res.error);
      return;
    }
    toast.success("Conversation deleted");
    // If the open conversation was deleted, reset to a fresh chat; otherwise
    // just refresh the server-provided list.
    if (id === conversationId) router.push("/advisor");
    else router.refresh();
  };

  const startRename = (id: string, current: string) => {
    setRenameValue(current);
    setRenameTarget({ id, title: current });
  };

  const commitRename = async () => {
    const target = renameTarget;
    const value = renameValue.trim();
    setRenameTarget(null);
    if (!target || !value || value === target.title) return;
    const res = await renameConversationAction(target.id, value);
    if (res?.error) toast.error(res.error);
    else router.refresh();
  };

  const handleTogglePin = async (id: string, pinned: boolean) => {
    const res = await setConversationPinnedAction(id, !pinned);
    if (res?.error) toast.error(res.error);
    else router.refresh();
  };

  return (
    <div className="flex min-h-0 w-full flex-1">
      {/* Conversation rail */}
      <aside className="hidden w-60 shrink-0 flex-col border-r border-border/60 bg-background/60 backdrop-blur-sm md:flex">
        <div className="p-3">
          <Button
            variant="outline"
            size="sm"
            className="w-full justify-start gap-2"
            onClick={() => openConversation(null)}
          >
            <MessageSquarePlus className="size-4" />
            New conversation
          </Button>
        </div>

        {/* Recents — collapsible */}
        <button
          type="button"
          onClick={() => setRecentsOpen((open) => !open)}
          className="flex items-center justify-between px-4 py-1.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground transition-colors hover:text-foreground"
        >
          <span>Recents</span>
          <ChevronRight
            className={cn(
              "size-3.5 transition-transform duration-200",
              recentsOpen && "rotate-90",
            )}
          />
        </button>

        {recentsOpen && (
          <div className="min-h-0 flex-1 space-y-0.5 overflow-y-auto px-2 pb-3">
            {conversations.map((conv) => (
              <div
                key={conv.id}
                className={cn(
                  "group/conv relative rounded-md transition-colors hover:bg-muted",
                  conv.id === conversationId && "bg-muted",
                )}
              >
                <button
                  onClick={() => openConversation(conv.id)}
                  className={cn(
                    "w-full rounded-md px-2.5 py-2 pr-8 text-left text-[13px]",
                    conv.id === conversationId && "font-medium",
                  )}
                >
                  <span className="flex items-center gap-1.5">
                    {conv.pinned && (
                      <Pin className="size-3 shrink-0 fill-current text-muted-foreground" />
                    )}
                    <span className="line-clamp-1">{conv.title}</span>
                  </span>
                  {conv.agentKey && (
                    <span className="text-[11px] text-muted-foreground">
                      {AGENT_LABELS[conv.agentKey] ?? conv.agentKey}
                    </span>
                  )}
                </button>

                {/* Hover actions */}
                <DropdownMenu>
                  <DropdownMenuTrigger
                    aria-label="Conversation options"
                    className="absolute top-1.5 right-1 flex size-6 items-center justify-center rounded-md text-muted-foreground opacity-0 transition-opacity hover:bg-background/70 hover:text-foreground focus-visible:opacity-100 group-hover/conv:opacity-100 data-[popup-open]:opacity-100"
                  >
                    <MoreHorizontal className="size-4" />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" side="right">
                    <DropdownMenuItem onClick={() => startRename(conv.id, conv.title)}>
                      <Pencil className="size-4" />
                      Rename
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => handleTogglePin(conv.id, conv.pinned)}>
                      {conv.pinned ? (
                        <>
                          <PinOff className="size-4" />
                          Unpin
                        </>
                      ) : (
                        <>
                          <Pin className="size-4" />
                          Pin chat
                        </>
                      )}
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      variant="destructive"
                      onClick={() => handleDelete(conv.id)}
                    >
                      <Trash2 className="size-4" />
                      Delete
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            ))}
            {conversations.length === 0 && (
              <p className="px-2.5 py-2 text-[12px] text-muted-foreground">No conversations yet.</p>
            )}
          </div>
        )}
      </aside>

      {/* Rename dialog — reliable focus handling vs. inline edit from a menu */}
      <Dialog
        open={renameTarget !== null}
        onOpenChange={(open) => {
          if (!open) setRenameTarget(null);
        }}
      >
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Rename conversation</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              commitRename();
            }}
          >
            <input
              autoFocus
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
              placeholder="Conversation name"
              className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm outline-none transition-colors focus:border-primary/50"
            />
            <DialogFooter className="mt-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => setRenameTarget(null)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={!renameValue.trim()}>
                Save
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Chat surface */}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col bg-background/70 backdrop-blur-sm">
        <header className="flex items-center justify-between border-b border-border/60 px-5 py-3">
          <div>
            <h1 className="text-sm font-semibold tracking-wide">AI Advisor</h1>
            <p className="text-[12px] text-muted-foreground">
              {agent ? AGENT_LABELS[agent] ?? agent : "Multi-agent financial guidance"}
            </p>
          </div>
        </header>

        <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto px-5 py-6">
          <div className="mx-auto flex max-w-2xl flex-col gap-5">
            {messages.length === 0 && !busy && (
              <div className="py-10 text-center">
                <div className="mx-auto mb-3 flex size-12 items-center justify-center rounded-full bg-primary/15">
                  <Sparkles className="size-5 text-primary" />
                </div>
                <h2 className="text-lg font-semibold">Hi {firstName}, ask me anything about your money.</h2>
                <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
                  I can see your accounts, spending, and investments — and I know Indian tax rules.
                </p>
                <div className="mx-auto mt-6 grid max-w-lg gap-2 sm:grid-cols-2">
                  {SUGGESTIONS.map((s) => (
                    <button
                      key={s}
                      onClick={() => send(s)}
                      className="rounded-lg border border-border/70 bg-background/60 px-3 py-2.5 text-left text-[13px] transition-colors hover:border-primary/40 hover:bg-muted"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((m) =>
              m.role === "user" ? (
                <ChatMessage key={m.id} role="user" content={m.content} />
              ) : m.error ? (
                <div
                  key={m.id}
                  role="alert"
                  className="rounded-2xl border border-border bg-muted/60 px-4 py-3.5"
                >
                  <p className="flex items-center gap-1.5 text-[13px] font-medium text-foreground">
                    <AlertCircle className="size-3.5" aria-hidden />
                    That answer didn&apos;t finish
                  </p>
                  <p className="mt-1 text-[12px] leading-relaxed text-muted-foreground">
                    {m.error.detail}
                  </p>
                  <button
                    onClick={() => send(m.error!.question)}
                    disabled={busy}
                    className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-border bg-white px-3 py-1.5 text-[12px] font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    <RotateCw className="size-3.5" aria-hidden />
                    Ask again
                  </button>
                </div>
              ) : (
                <div key={m.id} className="space-y-3">
                  {m.toolNames && m.toolNames.length > 0 && (
                    <HistoryAnalysisCard toolNames={m.toolNames} />
                  )}
                  {m.viz?.map((v, i) => <VizCard key={`${m.id}-viz-${i}`} viz={v} />)}
                  <ChatMessage role="assistant" content={m.content} />
                </div>
              ),
            )}

            {/* Live turn: checklist → chart cards → streaming answer */}
            {busy && steps.length > 0 && (
              <ProgressCard steps={steps} finished={streamText.length > 0} />
            )}
            {busy && liveViz.map((v, i) => <VizCard key={`live-viz-${i}`} viz={v} />)}
            {streamText && <ChatMessage role="assistant" content={streamText} streaming />}
          </div>
        </div>

        <div className="border-t border-border/60 px-5 py-4">
          <form
            className="mx-auto flex max-w-2xl items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              send(input);
            }}
          >
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  send(input);
                }
              }}
              rows={1}
              placeholder="Ask about your spending, investments, taxes, or goals…"
              className="max-h-40 min-h-[44px] flex-1 resize-none rounded-xl border border-border bg-background/80 px-4 py-2.5 text-sm shadow-sm outline-none backdrop-blur-sm transition-colors placeholder:text-muted-foreground focus:border-primary/50"
              disabled={busy}
            />
            <Button type="submit" size="icon" className="size-[44px] shrink-0 rounded-xl" disabled={busy || !input.trim()}>
              {busy ? <Loader2 className="size-4 animate-spin" /> : <ArrowUp className="size-4" />}
            </Button>
          </form>
          <p className="mx-auto mt-2 max-w-2xl text-center text-[11px] text-muted-foreground">
            {/* Set the expectation before the first wait, not during it. */}
            Answers take a minute or two — every figure is computed from your
            accounts before the model writes. Educational guidance, not
            SEBI-registered investment advice.
          </p>
        </div>
      </div>
    </div>
  );
}
