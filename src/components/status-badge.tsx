import { cn } from "@/lib/utils";

type BadgeVariant = "idle" | "ideal" | "warning" | "bad";

const VARIANT_STYLES: Record<BadgeVariant, string> = {
  idle: "border-border bg-muted text-muted-foreground",
  ideal: "border-emerald-200 bg-emerald-50 text-emerald-700",
  warning: "border-amber-200 bg-amber-50 text-amber-700",
  bad: "border-rose-200 bg-rose-50 text-rose-700",
};

const DOT_STYLES: Record<BadgeVariant, string> = {
  idle: "bg-muted-foreground/50",
  ideal: "bg-emerald-500",
  warning: "bg-amber-500",
  bad: "bg-rose-500 animate-pulse",
};

export function StatusBadge({
  variant,
  label,
  className,
}: {
  variant: BadgeVariant;
  label: string;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium",
        VARIANT_STYLES[variant],
        className,
      )}
    >
      <span className={cn("h-2 w-2 rounded-full", DOT_STYLES[variant])} />
      {label}
    </span>
  );
}
