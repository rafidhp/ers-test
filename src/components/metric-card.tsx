import { cn } from "@/lib/utils";

export function MetricCard({
  label,
  value,
  unit,
  hint,
  tone = "neutral",
  className,
}: {
  label: string;
  value: string | number;
  unit?: string;
  hint?: string;
  tone?: "neutral" | "good" | "warning" | "bad";
  className?: string;
}) {
  const toneClass = {
    neutral: "text-foreground",
    good: "text-emerald-600",
    warning: "text-amber-600",
    bad: "text-rose-600",
  }[tone];

  return (
    <div
      className={cn(
        "border-border bg-card rounded-xl border p-4 shadow-xs",
        className,
      )}
    >
      <p className="text-muted-foreground text-xs font-medium">{label}</p>
      <div className="mt-1.5 flex items-baseline gap-1">
        <span
          className={cn("text-2xl font-semibold tracking-tight", toneClass)}
        >
          {value}
        </span>
        {unit ? (
          <span className="text-muted-foreground text-xs">{unit}</span>
        ) : null}
      </div>
      {hint ? (
        <p className="text-muted-foreground mt-1 text-[11px]">{hint}</p>
      ) : null}
    </div>
  );
}
