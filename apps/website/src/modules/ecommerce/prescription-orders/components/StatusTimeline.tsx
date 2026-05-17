import * as React from "react";
import { Check, Circle, AlertTriangle } from "lucide-react";
import { cn } from "@/components/ui/utils";

export type TimelineStepState = "done" | "current" | "pending" | "failed";

export interface TimelineStep {
  id: string;
  label: string;
  state: TimelineStepState;
  timestamp?: string;
  description?: string;
}

export interface StatusTimelineProps {
  steps: TimelineStep[];
  className?: string;
  caption?: React.ReactNode;
}

const Box = "div" as const;

function MarkerIcon({ state }: { state: TimelineStepState }) {
  if (state === "done") {
    return <Check className="h-3 w-3" aria-hidden="true" />;
  }
  if (state === "failed") {
    return <AlertTriangle className="h-3 w-3" aria-hidden="true" />;
  }
  return <Circle className="h-2 w-2 fill-current" aria-hidden="true" />;
}

function markerStyle(state: TimelineStepState): string {
  switch (state) {
    case "done":
      return "bg-teal-600 text-white border-teal-600";
    case "current":
      return "bg-cyan-500 text-white border-cyan-500";
    case "failed":
      return "bg-red-600 text-white border-red-600";
    default:
      return "bg-gray-100 text-gray-400 border-gray-300";
  }
}

export function StatusTimeline({
  steps,
  className,
  caption,
}: StatusTimelineProps) {
  return (
    <Box className={cn("space-y-3", className)}>
      {caption ? (
        <p className="text-sm text-gray-600">{caption}</p>
      ) : null}
      <ol
        className="relative space-y-4 border-l border-gray-200 pl-6"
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
            <Box className="space-y-0.5">
              <p
                className={cn(
                  "text-sm font-medium",
                  step.state === "pending" ? "text-gray-400" : "text-gray-900",
                  step.state === "failed" ? "text-red-700" : "",
                )}
              >
                {step.label}
              </p>
              {step.timestamp ? (
                <p className="text-xs text-gray-500">{step.timestamp}</p>
              ) : null}
              {step.description ? (
                <p className="text-xs text-gray-500">{step.description}</p>
              ) : null}
            </Box>
          </li>
        ))}
      </ol>
    </Box>
  );
}
