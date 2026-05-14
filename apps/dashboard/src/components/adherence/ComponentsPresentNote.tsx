/**
 * Frontend PR 3 — tiny presentational wrapper around the audited
 * `describeComponentsPresent` helper.
 *
 * Why a component for one line? Two reasons:
 *   1. Tests can render it in isolation and verify it produces the
 *      expected "Score based on refill behaviour only…" sentence
 *      when `componentsPresent = ["timing", "completion"]`.
 *   2. The page stays free of inline `describeComponentsPresent(...)`
 *      calls, which would otherwise drift away from the audited copy
 *      bank one slip at a time.
 */

import * as React from "react";

import { cn } from "@/lib/utils";
import {
  describeComponentsPresent,
  type AdherenceRiskLevel,
} from "@/lib/adherence/adherenceCopy";
import type {
  AdherenceComponentKey,
  AdherenceUnscoredReason,
} from "@/services/adherenceApi";
import { ADHERENCE_UNSCORED_REASON_COPY } from "@/lib/adherence/adherenceCopy";

export interface ComponentsPresentNoteProps {
  componentsPresent: AdherenceComponentKey[];
  /** When the snapshot is `unscored`, surface the reason verbatim
   *  instead of the components list. */
  riskLevel?: AdherenceRiskLevel;
  unscoredReason?: AdherenceUnscoredReason;
  className?: string;
}

export function ComponentsPresentNote({
  componentsPresent,
  riskLevel,
  unscoredReason,
  className,
}: ComponentsPresentNoteProps) {
  if (riskLevel === "unscored") {
    const msg = unscoredReason
      ? ADHERENCE_UNSCORED_REASON_COPY[unscoredReason]
      : "Not enough refill history yet to produce an estimate.";
    return (
      <p
        className={cn("text-xs text-muted-foreground", className)}
        data-components-present="unscored"
      >
        {msg}
      </p>
    );
  }
  const note = describeComponentsPresent(componentsPresent);
  return (
    <p
      className={cn("text-xs text-muted-foreground", className)}
      data-components-present={componentsPresent.join(",")}
    >
      {note}
    </p>
  );
}
