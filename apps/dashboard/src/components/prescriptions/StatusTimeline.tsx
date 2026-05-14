/**
 * Frontend PR 2 — generic vertical status timeline.
 *
 * Used by both the order status page (`/orders/:orderId/status`) and
 * the pharmacy package page (`/pharmacy/packages/:packageId`). Each
 * step has:
 *
 *   - `label`              — short stage name
 *   - `state`              — `done` | `current` | `pending` | `failed`
 *   - `timestamp` (opt.)   — pre-formatted display string
 *   - `description` (opt.) — single-line caption
 *
 * Layout is deliberately compact + accessibility-friendly: each step
 * is a `<li>` inside an `<ol>` with `aria-current="step"` on the
 * active stage. Visual marker is a small dot; failed states render
 * in destructive colours so they're impossible to miss.
 */

import * as React from "react";
import { Check, Circle, AlertTriangle } from "lucide-react";

import { cn } from "@/lib/utils";

export type TimelineStepState = "done" | "current" | "pending" | "failed";

export interface TimelineStep {
  /** Stable identifier — useful for tests + analytics. */
  id: string;
  label: string;
  state: TimelineStepState;
  timestamp?: string;
  description?: string;
}

export interface StatusTimelineProps {
  steps: TimelineStep[];
  className?: string;
  /** Optional caption rendered above the steps. */
  caption?: React.ReactNode;
}

function MarkerIcon({ state }: { state: TimelineStepState }) {
  if (state === "done") return <Check className="h-3 w-3" aria-hidden="true" />;
  if (state === "failed") {
    return <AlertTriangle className="h-3 w-3" aria-hidden="true" />;
  }
  return <Circle className="h-2 w-2 fill-current" aria-hidden="true" />;
}

function markerStyle(state: TimelineStepState): string {
  switch (state) {
    case "done":
      return "bg-success text-success-foreground border-success";
    case "current":
      return "bg-primary text-primary-foreground border-primary";
    case "failed":
      return "bg-destructive text-destructive-foreground border-destructive";
    case "pending":
    default:
      return "bg-muted text-muted-foreground border-muted-foreground/30";
  }
}

export function StatusTimeline({
  steps,
  className,
  caption,
}: StatusTimelineProps) {
  return (
    <div className={cn("space-y-3", className)}>
      {caption ? (
        <p className="text-sm text-muted-foreground">{caption}</p>
      ) : null}
      <ol
        className="relative space-y-4 border-l border-muted-foreground/20 pl-6"
        data-testid="status-timeline"
      >
        {steps.map((step) => (
          <li
            key={step.id}
            aria-current={step.state === "current" ? "step" : undefined}
            data-step-id={step.id}
            data-step-state={step.state}
            className="relative"
          >
            <span
              aria-hidden="true"
              className={cn(
                "absolute -left-[33px] top-0.5 flex h-5 w-5 items-center justify-center rounded-full border",
                markerStyle(step.state),
              )}
            >
              <MarkerIcon state={step.state} />
            </span>
            <div className="space-y-0.5">
              <p
                className={cn(
                  "text-sm font-medium",
                  step.state === "pending" ? "text-muted-foreground" : "",
                  step.state === "failed" ? "text-destructive" : "",
                )}
              >
                {step.label}
              </p>
              {step.timestamp ? (
                <p className="text-xs text-muted-foreground">
                  {step.timestamp}
                </p>
              ) : null}
              {step.description ? (
                <p className="text-xs text-muted-foreground">
                  {step.description}
                </p>
              ) : null}
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
