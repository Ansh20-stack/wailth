import Image from "next/image";
import { cn } from "@/lib/utils";

export function WailthWordmark({
  className,
  dark = false,
}: {
  className?: string;
  dark?: boolean;
}) {
  const baseColor = dark ? "text-white" : "text-[#0A0A0A]";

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
        style={{ width: "auto", height: "4em" }}
        unoptimized
      />
      <span
        className="tracking-[-0.04em]"
        style={{ position: "relative", left: "-60px" }}
      >
        <span className="text-primary">W</span><span className="text-primary">ai</span><span className="text-primary">LTH</span>
      </span>
    </span>
  );
}
