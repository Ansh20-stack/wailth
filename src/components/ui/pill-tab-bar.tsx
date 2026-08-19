"use client";

import { useEffect, useRef, useState } from "react";
import { animate, useReducedMotion } from "framer-motion";
import { useRouter, useSearchParams } from "next/navigation";
import { cn } from "@/lib/utils";

interface PillTabBarProps {
  /** Tab labels, in order. The first is the default and carries no query param. */
  tabs: readonly string[];
  active: string;
  /** Query param the tab writes to. */
  param?: string;
}

/**
 * Pill tab bar with a cursor-following spotlight and an underline that springs
 * to the active tab. Tab state lives in the URL so server components can read
 * it without a client round-trip.
 */
export function PillTabBar({ tabs, active, param = "tab" }: PillTabBarProps) {
  const router = useRouter();
  const params = useSearchParams();

  const reduceMotion = useReducedMotion();
  const navRef = useRef<HTMLElement>(null);
  const [hoverX, setHoverX] = useState<number | null>(null);
  const spotlightX = useRef(0);
  const ambienceX = useRef(0);
  const activeIndex = Math.max(0, tabs.indexOf(active));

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
      if (reduceMotion) {
        spotlightX.current = targetX;
        nav.style.setProperty("--spotlight-x", `${targetX}px`);
        return;
      }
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
  }, [activeIndex, reduceMotion]);

  // Ambience line springs to active item whenever active changes
  useEffect(() => {
    const nav = navRef.current;
    if (!nav) return;
    const activeItem = nav.querySelector(`[data-index="${activeIndex}"]`);
    if (!activeItem) return;
    const navRect = nav.getBoundingClientRect();
    const itemRect = activeItem.getBoundingClientRect();
    const targetX = itemRect.left - navRect.left + itemRect.width / 2;
    if (reduceMotion) {
      ambienceX.current = targetX;
      nav.style.setProperty("--ambience-x", `${targetX}px`);
      return;
    }
    animate(ambienceX.current, targetX, {
      type: "spring",
      stiffness: 200,
      damping: 20,
      onUpdate: (v) => {
        ambienceX.current = v;
        nav.style.setProperty("--ambience-x", `${v}px`);
      },
    });
  }, [activeIndex, reduceMotion]);

  function go(tab: string, idx: number) {
    const p = new URLSearchParams(params.toString());
    if (idx === 0) p.delete(param);
    else p.set(param, tab.toLowerCase());
    const qs = p.toString();
    router.push(qs ? `?${qs}` : "?");
  }

  return (
    <nav
      ref={navRef}
      className="relative inline-flex h-11 items-center overflow-hidden rounded-full border border-border bg-white shadow-sm"
    >
      {/* Tab labels */}
      <ul className="relative z-10 flex h-full items-center px-2">
        {tabs.map((tab, idx) => (
          <li key={tab} className="flex h-full items-center">
            <button
              data-index={idx}
              onClick={() => go(tab, idx)}
              aria-current={activeIndex === idx ? "page" : undefined}
              className={cn(
                "rounded-full px-4 py-2 font-jakarta text-[13px] font-medium transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1",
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
