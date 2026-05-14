/**
 * Frontend PR 1 — generic full-section "Loading…" placeholder reused by
 * the prescriptions list and detail pages.
 *
 * Three states share this layout (loading / empty / error) so they look
 * cohesive when one resolves into another. The visual treatment is
 * intentionally minimal — no skeleton shimmers — because PR 1 is
 * read-only and the data fetches are cheap.
 */

import * as React from "react";
import { Loader2 } from "lucide-react";

export interface LoadingPanelProps {
  /** Optional override; defaults to "Loading…". */
  label?: string;
  className?: string;
}

export function LoadingPanel({
  label = "Loading…",
  className,
}: LoadingPanelProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={
        "flex items-center justify-center gap-2 rounded-md border " +
        "border-dashed border-muted-foreground/30 bg-muted/30 py-8 " +
        "text-sm text-muted-foreground " +
        (className ?? "")
      }
    >
      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}
