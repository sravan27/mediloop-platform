/**
 * Frontend PR 3 — accessible horizontal score bar.
 *
 * Renders a 0-100 score with a coloured fill keyed off the value:
 *   ≥ 80   → success
 *   ≥ 60   → warning
 *   else  → destructive
 *
 * Wraps the bar in a `role="progressbar"` element with `aria-valuenow`
 * so screen readers can announce the value. Caller supplies the
 * label + the value; everything else is purely presentational.
 *
 * `null` / `undefined` values render a muted "—" placeholder so the
 * caller doesn't need to branch.
 */

import * as React from "react";

import { cn } from "@/lib/utils";

export interface ScoreBarProps {
  label: string;
  value: number | null | undefined;
  /** Optional secondary hint (e.g. classification or hint copy). */
  hint?: string;
  className?: string;
}

function tone(value: number): string {
  if (value >= 80) return "bg-success";
  if (value >= 60) return "bg-amber-500";
  return "bg-destructive";
}

export function ScoreBar({ label, value, hint, className }: ScoreBarProps) {
  const isNum = typeof value === "number" && Number.isFinite(value);
  const clamped = isNum ? Math.max(0, Math.min(100, value)) : 0;
  return (
    <div className={cn("space-y-1", className)} data-score-label={label}>
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-sm font-medium">{label}</span>
        <span
          className="font-mono text-xs text-muted-foreground"
          data-score-value={isNum ? clamped : "null"}
        >
          {isNum ? `${clamped.toFixed(0)} / 100` : "—"}
        </span>
      </div>
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={isNum ? clamped : undefined}
        aria-label={label}
        className="h-2 w-full overflow-hidden rounded-full bg-muted"
      >
        {isNum ? (
          <div
            className={cn("h-full rounded-full", tone(clamped))}
            style={{ width: `${clamped}%` }}
          />
        ) : null}
      </div>
      {hint ? (
        <p className="text-xs text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}
