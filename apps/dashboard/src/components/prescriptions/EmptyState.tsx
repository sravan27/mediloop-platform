/**
 * Frontend PR 1 — shared empty-state panel.
 *
 * Used when a list endpoint returns zero items or a single-record fetch
 * returns null. We intentionally do NOT render a generic 404 image
 * here; instead the caller passes a short, contextual title + body.
 */

import * as React from "react";

export interface EmptyStateProps {
  title: string;
  description?: React.ReactNode;
  /** Optional action (e.g. "Create prescription"). */
  action?: React.ReactNode;
  className?: string;
}

export function EmptyState({
  title,
  description,
  action,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={
        "flex flex-col items-center justify-center gap-2 rounded-md " +
        "border border-dashed border-muted-foreground/30 bg-muted/30 " +
        "px-6 py-12 text-center " +
        (className ?? "")
      }
    >
      <p className="text-base font-medium">{title}</p>
      {description ? (
        <p className="max-w-md text-sm text-muted-foreground">
          {description}
        </p>
      ) : null}
      {action ? <div className="mt-3">{action}</div> : null}
    </div>
  );
}
