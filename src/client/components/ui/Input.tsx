import { forwardRef, type InputHTMLAttributes, type ReactNode } from "react";
import { cn } from "@/lib/cn";

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  hint?: string;
  error?: string;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { className, label, hint, error, leftIcon, rightIcon, id, ...rest },
  ref,
) {
  const inputId = id ?? `i-${Math.random().toString(36).slice(2, 8)}`;
  return (
    <div className="flex flex-col gap-1.5">
      {label && (
        <label htmlFor={inputId} className="text-sm font-semibold text-ink">
          {label}
        </label>
      )}
      <div className="relative">
        {leftIcon && (
          <span className="absolute inset-y-0 left-3 flex items-center text-ink/40">
            {leftIcon}
          </span>
        )}
        <input
          ref={ref}
          id={inputId}
          className={cn(
            "w-full h-11 rounded-xl border border-ink/10 bg-white px-3.5 text-sm",
            "placeholder:text-ink/30 text-ink",
            "focus:outline-none focus:border-lotus/60 focus:ring-2 focus:ring-lotus/15 focus:bg-white",
            "transition-all",
            leftIcon && "pl-10",
            rightIcon && "pr-10",
            error && "border-marigold focus:border-marigold focus:ring-marigold/20",
            className,
          )}
          {...rest}
        />
        {rightIcon && (
          <span className="absolute inset-y-0 right-3 flex items-center text-ink/40">
            {rightIcon}
          </span>
        )}
      </div>
      {(hint || error) && (
        <p className={cn("text-xs", error ? "text-marigold" : "text-ink/50")}>
          {error || hint}
        </p>
      )}
    </div>
  );
});
