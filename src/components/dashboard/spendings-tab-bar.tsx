"use client";

import { useEffect, useRef, useState } from "react";
import { animate } from "framer-motion";
import { useRouter, useSearchParams } from "next/navigation";
import { cn } from "@/lib/utils";

const TABS = ["Overview", "Breakdown", "Recurring", "Transactions"] as const;
export type SpendingsTab = (typeof TABS)[number];

export function SpendingsTabBar({ active }: { active: SpendingsTab }) {
  const router = useRouter();
  const params = useSearchParams();

  const navRef = useRef<HTMLElement>(null);
  const [hoverX, setHoverX] = useState<number | null>(null);
  const spotlightX = useRef(0);
  const ambienceX = useRef(0);
  const activeIndex = TABS.indexOf(active);

  // Spotlight follows mouse; on leave springs back to active item
  useEffect(() => {
    const nav = navRef.current;
    if (!nav) return;

    const handleMouseMove = (e: MouseEvent) => {
      const rect = nav.getBoundingClientRect();
      const x = e.clientX - rect.left;
      setHoverX(x);
      spotlightX.current = x;
      nav.style.setProperty("--spotlight-x", `${x}px`);
    };

    const handleMouseLeave = () => {
      setHoverX(null);
      const activeItem = nav.querySelector(`[data-index="${activeIndex}"]`);
      if (!activeItem) return;
      const navRect = nav.getBoundingClientRect();
      const itemRect = activeItem.getBoundingClientRect();
      const targetX = itemRect.left - navRect.left + itemRect.width / 2;
      animate(spotlightX.current, targetX, {
        type: "spring",
        stiffness: 200,
        damping: 20,
        onUpdate: (v) => {
          spotlightX.current = v;
          nav.style.setProperty("--spotlight-x", `${v}px`);
        },
      });
    };

    nav.addEventListener("mousemove", handleMouseMove);
    nav.addEventListener("mouseleave", handleMouseLeave);
    return () => {
      nav.removeEventListener("mousemove", handleMouseMove);
      nav.removeEventListener("mouseleave", handleMouseLeave);
    };
  }, [activeIndex]);

  // Ambience line springs to active item whenever active changes
  useEffect(() => {
    const nav = navRef.current;
    if (!nav) return;
    const activeItem = nav.querySelector(`[data-index="${activeIndex}"]`);
    if (!activeItem) return;
    const navRect = nav.getBoundingClientRect();
    const itemRect = activeItem.getBoundingClientRect();
    const targetX = itemRect.left - navRect.left + itemRect.width / 2;
    animate(ambienceX.current, targetX, {
      type: "spring",
      stiffness: 200,
      damping: 20,
      onUpdate: (v) => {
        ambienceX.current = v;
        nav.style.setProperty("--ambience-x", `${v}px`);
      },
    });
  }, [activeIndex]);

  function go(tab: SpendingsTab) {
    const p = new URLSearchParams(params.toString());
    if (tab === "Overview") p.delete("tab");
    else p.set("tab", tab.toLowerCase());
    router.push(`?${p.toString()}`);
  }

  return (
    <nav
      ref={navRef}
      className="relative inline-flex h-11 items-center overflow-hidden rounded-full border border-border bg-white shadow-sm"
    >
      {/* Tab labels */}
      <ul className="relative z-10 flex h-full items-center px-2">
        {TABS.map((tab, idx) => (
          <li key={tab} className="flex h-full items-center">
            <button
              data-index={idx}
              onClick={() => go(tab)}
              className={cn(
                "rounded-full px-4 py-2 font-jakarta text-[13px] font-medium transition-colors duration-200 focus-visible:outline-none",
                activeIndex === idx
                  ? "text-foreground"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {tab}
            </button>
          </li>
        ))}
      </ul>

      {/* Spotlight — follows mouse */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 z-[1] transition-opacity duration-300"
        style={{
          opacity: hoverX !== null ? 1 : 0,
          background:
            "radial-gradient(120px circle at var(--spotlight-x) 100%, rgba(0,0,0,0.08) 0%, transparent 50%)",
        }}
      />

      {/* Ambience — springs to active tab */}
      <div
        aria-hidden
        className="pointer-events-none absolute bottom-0 left-0 z-[2] h-[2px] w-full"
        style={{
          background:
            "radial-gradient(60px circle at var(--ambience-x) 0%, #FE4800 0%, transparent 100%)",
        }}
      />
    </nav>
  );
}
