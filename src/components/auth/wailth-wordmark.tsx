import Image from "next/image";
import { cn } from "@/lib/utils";

export function WailthWordmark({
  className,
  dark = false,
  logoEm = 4,
  textGap = 0,
}: {
  className?: string;
  dark?: boolean;
  logoEm?: number;
  textGap?: number;
}) {
  const baseColor = dark ? "text-white" : "text-[#0A0A0A]";
  // Keep text offset proportional to logo size (baseline: -60px at 4em)
  // textGap (px) reduces the overlap to create breathing room
  const textOffset = Math.max(0, Math.round((logoEm / 4) * 60) - textGap);

  return (
    <span
      className={cn(
        "inline-flex items-center justify-center gap-2 font-sans font-extrabold text-[26px]",
        baseColor,
        className
      )}
    >
      <Image
        src="/logo.png"
        alt="WaiLTH logo"
        width={32}
        height={32}
        style={{ width: "auto", height: `${logoEm}em` }}
        unoptimized
      />
      <span
        className="tracking-[-0.04em]"
        style={{ position: "relative", left: `-${textOffset}px` }}
      >
        <span className="text-primary">W</span><span className="text-primary">ai</span><span className="text-primary">LTH</span>
      </span>
    </span>
  );
}
