"use client";

import { Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Minimal markdown renderer for advisor prose: headings, tables, bullet and
 * numbered lists, fenced code blocks, **bold**, `code`. Line-stream based so
 * mixed content (heading + table + prose without blank lines between them —
 * common in open-weight model output) still renders correctly.
 */

function renderInline(text: string, keyPrefix: string) {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return <strong key={`${keyPrefix}-${i}`}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code key={`${keyPrefix}-${i}`} className="rounded bg-muted px-1 py-0.5 text-[0.85em]">
          {part.slice(1, -1)}
        </code>
      );
    }
    return part;
  });
}

function splitRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((c) => c.trim());
}

function isTableLine(line: string): boolean {
  const t = line.trim();
  return t.startsWith("|") && t.includes("|", 1);
}

function isSeparatorRow(line: string): boolean {
  return /^\|?[\s:|-]+\|?$/.test(line.trim()) && line.includes("-");
}

function MarkdownTable({ lines, keyPrefix }: { lines: string[]; keyPrefix: string }) {
  const hasSeparator = lines.length >= 2 && isSeparatorRow(lines[1]);
  const header = splitRow(lines[0]);
  const cols = Math.max(header.length, 1);
  const dataLines = (hasSeparator ? lines.slice(2) : lines.slice(1)).filter(
    (l) => !isSeparatorRow(l),
  );
  const perLine = dataLines.map(splitRow);
  // Jam recovery: if any "row" carries more cells than the header has columns,
  // the model glued multiple rows onto one line (renders as one giant
  // horizontally-scrolling row). Flatten all cells and re-chunk by column
  // count. Well-formed tables (even with ragged short rows) keep per-line rows.
  const jammed = perLine.some((r) => r.length > cols + 1);
  let rows: string[][];
  if (jammed) {
    const cells = perLine.flat().filter((c) => !/^:?-{2,}:?$/.test(c));
    rows = [];
    for (let i = 0; i < cells.length; i += cols) {
      const row = cells.slice(i, i + cols);
      if (row.some((c) => c !== "")) rows.push(row);
    }
  } else {
    rows = perLine;
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-[13px]">
        <thead>
          <tr className="border-b border-border">
            {header.map((h, i) => (
              <th key={i} className="px-2.5 py-1.5 text-left font-semibold">
                {renderInline(h, `${keyPrefix}-th-${i}`)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((cells, ri) => (
            <tr key={ri} className="border-b border-border/50 last:border-0">
              {cells.map((c, ci) => (
                <td key={ci} className="px-2.5 py-1.5 align-top">
                  {renderInline(c, `${keyPrefix}-${ri}-${ci}`)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

type Segment =
  | { type: "heading"; level: number; text: string }
  | { type: "table"; lines: string[] }
  | { type: "list"; items: string[]; ordered: boolean }
  | { type: "code"; lines: string[] }
  | { type: "para"; lines: string[] };

/**
 * Repair the common "missing newline" jams open-weight models produce:
 * headings glued mid-line, and table header/separator/row boundaries
 * collapsed onto one line.
 */
function repairJams(text: string): string {
  return (
    text
      // "… (Age 30) ### 1. Where …" → heading onto its own block
      .replace(/(\S)[ \t]+(#{2,6}\s)/g, "$1\n\n$2")
      // "| col | | ---- |" → break before a separator row
      .replace(/\|[ \t]+(?=\|[ \t]*:?-{2,})/g, "|\n")
      // "---- | | Housing |" → break after a separator row
      .replace(/(-{2,}[ \t]*\|)[ \t]+(?=\|)/g, "$1\n")
  );
}

/**
 * A prose line with a table glued onto it ("**Trend** | Month | Income | …")
 * splits into a prose line + a table line. Only fires with ≥4 pipes so
 * ordinary prose containing a stray "|" is untouched.
 */
function explodeLine(line: string): string[] {
  const trimmed = line.trim();
  if (trimmed.startsWith("|")) return [line];
  if ((trimmed.match(/\|/g)?.length ?? 0) < 4) return [line];
  const idx = trimmed.indexOf("|");
  if (idx <= 0) return [line];
  return [trimmed.slice(0, idx).trim(), trimmed.slice(idx)];
}

/** Line-stream parser: classifies each line, grouping consecutive same-type runs. Exported for tests. */
export function parseSegments(text: string): Segment[] {
  const lines = repairJams(text).split("\n").flatMap(explodeLine);
  const segments: Segment[] = [];
  let i = 0;

  const last = () => segments[segments.length - 1];

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (trimmed === "") {
      // Blank line terminates any open run.
      segments.push({ type: "para", lines: [] }); // sentinel; filtered later
      i++;
      continue;
    }

    // Dash-only lines: horizontal rules or debris from jammed table
    // separators — never worth rendering as text.
    if (/^-{2,}[-\s]*$/.test(trimmed)) {
      i++;
      continue;
    }

    // Fenced code block
    if (trimmed.startsWith("```")) {
      const code: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
        code.push(lines[i]);
        i++;
      }
      i++; // consume closing fence (or EOF)
      if (code.length > 0) segments.push({ type: "code", lines: code });
      continue;
    }

    // Heading
    const heading = trimmed.match(/^(#{1,6})\s+(.*)$/);
    if (heading) {
      segments.push({ type: "heading", level: heading[1].length, text: heading[2] });
      i++;
      continue;
    }

    // Table row
    if (isTableLine(trimmed)) {
      const prev = last();
      if (prev?.type === "table") prev.lines.push(trimmed);
      else segments.push({ type: "table", lines: [trimmed] });
      i++;
      continue;
    }

    // Bullet / numbered list item
    const bullet = trimmed.match(/^[-*•]\s+(.*)$/);
    const numbered = trimmed.match(/^\d+[.)]\s+(.*)$/);
    if (bullet || numbered) {
      const item = (bullet ?? numbered)![1];
      const ordered = Boolean(numbered);
      const prev = last();
      if (prev?.type === "list" && prev.ordered === ordered) prev.items.push(item);
      else segments.push({ type: "list", items: [item], ordered });
      i++;
      continue;
    }

    // Plain text — continue an open list item (indented continuation) or paragraph.
    const prev = last();
    if (prev?.type === "list" && /^\s{2,}/.test(line)) {
      prev.items[prev.items.length - 1] += ` ${trimmed}`;
    } else if (prev?.type === "para") {
      prev.lines.push(trimmed);
    } else {
      segments.push({ type: "para", lines: [trimmed] });
    }
    i++;
  }

  return segments.filter((s) => !(s.type === "para" && s.lines.length === 0));
}

const HEADING_CLASSES: Record<number, string> = {
  1: "pt-1.5 text-[15px] font-semibold",
  2: "pt-1.5 text-[14px] font-semibold",
  3: "pt-1 text-[13px] font-semibold tracking-wide",
};

function MarkdownLite({ text }: { text: string }) {
  const segments = parseSegments(text);
  return (
    <div className="space-y-2.5">
      {segments.map((seg, si) => {
        switch (seg.type) {
          case "heading":
            return (
              <p key={si} className={HEADING_CLASSES[Math.min(seg.level, 3)]}>
                {renderInline(seg.text, `${si}-h`)}
              </p>
            );
          case "table":
            return <MarkdownTable key={si} lines={seg.lines} keyPrefix={`${si}-tbl`} />;
          case "list":
            return seg.ordered ? (
              <ol key={si} className="list-decimal space-y-1 pl-5">
                {seg.items.map((item, li) => (
                  <li key={li}>{renderInline(item, `${si}-${li}`)}</li>
                ))}
              </ol>
            ) : (
              <ul key={si} className="list-disc space-y-1 pl-5">
                {seg.items.map((item, li) => (
                  <li key={li}>{renderInline(item, `${si}-${li}`)}</li>
                ))}
              </ul>
            );
          case "code":
            return (
              <pre key={si} className="overflow-x-auto rounded-lg bg-muted px-3 py-2 text-[12px] leading-relaxed">
                {seg.lines.join("\n")}
              </pre>
            );
          case "para":
            return (
              <p key={si} className="whitespace-pre-wrap leading-relaxed">
                {seg.lines.map((l, li) => (
                  <span key={li}>
                    {li > 0 && <br />}
                    {renderInline(l, `${si}-${li}`)}
                  </span>
                ))}
              </p>
            );
        }
      })}
    </div>
  );
}

export function ChatMessage({
  role,
  content,
  streaming,
}: {
  role: "user" | "assistant";
  content: string;
  streaming?: boolean;
}) {
  if (role === "user") {
    return (
      <div className="flex justify-end">
        <div className="max-w-[80%] rounded-2xl rounded-br-md bg-primary px-4 py-2.5 text-sm text-primary-foreground">
          <p className="whitespace-pre-wrap">{content}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex gap-3">
      <div className="mt-1 flex size-7 shrink-0 items-center justify-center rounded-full bg-primary/15">
        <Sparkles className="size-3.5 text-primary" />
      </div>
      <div
        className={cn(
          "min-w-0 max-w-[85%] text-sm text-foreground",
          streaming && "after:ml-0.5 after:inline-block after:h-4 after:w-[2px] after:animate-pulse after:bg-primary after:align-text-bottom after:content-['']",
        )}
      >
        <MarkdownLite text={content} />
      </div>
    </div>
  );
}
