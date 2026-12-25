"use client";

import { AlertTriangle, X } from "lucide-react";

import { cn } from "@/lib/utils";

export function AlertBanner({
  title,
  message,
  onDismiss,
  className,
}: {
  title: string;
  message: string;
  onDismiss?: () => void;
  className?: string;
}) {
  return (
    <div
      role="alert"
      className={cn(
        "flex items-start justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-rose-900",
        className,
      )}
    >
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
        <div>
          <p className="text-sm font-semibold">{title}</p>
          <p className="mt-0.5 text-xs text-rose-800">{message}</p>
        </div>
      </div>
      {onDismiss ? (
        <button
          type="button"
          onClick={onDismiss}
          className="rounded-md p-1 text-rose-600 hover:bg-rose-100"
          aria-label="Tutup peringatan"
        >
          <X className="h-4 w-4" />
        </button>
      ) : null}
    </div>
  );
}
