import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

type Tone = "neutral" | "success" | "warning" | "danger" | "info" | "brand";

const toneClasses: Record<Tone, string> = {
  neutral: "bg-ink/10 text-ink",
  success: "bg-leaf/20 text-leaf-dark",
  warning: "bg-sun/20 text-sun-dark",
  danger: "bg-marigold/15 text-marigold-dark",
  info: "bg-sky/15 text-sky-dark",
  brand: "bg-lotus/15 text-lotus-dark",
};

export function Badge({
  children,
  tone = "neutral",
  className,
}: {
  children: ReactNode;
  tone?: Tone;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider",
        toneClasses[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}
