import { cn } from "@/lib/cn";

interface LogoProps {
  className?: string;
  showWordmark?: boolean;
  variant?: "color" | "ink";
}

// Brand mark — five-petal flower (color or ink monoline) from the brand kit,
// rendered as inline SVG so it scales crisp and recolours via CSS.
export function Logo({ className, showWordmark = true, variant = "color" }: LogoProps) {
  return (
    <div className={cn("flex items-center gap-2 select-none", className)}>
      <FlowerMark variant={variant} />
      {showWordmark && (
        <div className="flex items-baseline gap-1">
          <span
            className={cn(
              "text-xl tracking-tight font-bold",
              variant === "ink" ? "text-ink" : "text-ink",
            )}
            style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}
          >
            in<span className="text-marigold">.</span>culcate
          </span>
          <span className="ml-0.5 inline-flex h-5 items-center rounded-md bg-ink px-1.5 text-[10px] font-bold tracking-wider text-cream">
            KIDS
          </span>
        </div>
      )}
    </div>
  );
}

function FlowerMark({ variant = "color" }: { variant?: "color" | "ink" }) {
  if (variant === "ink") {
    return (
      <svg
        viewBox="0 0 64 64"
        className="h-8 w-8"
        fill="none"
        stroke="#232045"
        strokeWidth="3.5"
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        <Petals />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 64 64" className="h-8 w-8" fill="none" strokeWidth="3.5" strokeLinejoin="round" strokeLinecap="round">
      <g>
        <path d="M32 6 L43 24 L32 32 L21 24 Z" stroke="#D4DF2A" />
        <path d="M21 24 L6 32 L20 46 L32 32 Z" stroke="#FB7539" />
        <path d="M43 24 L58 32 L44 46 L32 32 Z" stroke="#26AEF5" />
        <path d="M20 46 L32 32 L44 46 L32 58 Z" stroke="#BB5CFF" />
        <path d="M32 32 L23 47 L32 58 L42 47 Z" stroke="#FFB517" />
      </g>
    </svg>
  );
}

function Petals() {
  return (
    <g>
      <path d="M32 6 L43 24 L32 32 L21 24 Z" />
      <path d="M21 24 L6 32 L20 46 L32 32 Z" />
      <path d="M43 24 L58 32 L44 46 L32 32 Z" />
      <path d="M20 46 L32 32 L44 46 L32 58 Z" />
    </g>
  );
}
