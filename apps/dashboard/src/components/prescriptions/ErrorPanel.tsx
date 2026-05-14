/**
 * Frontend PR 1 — shared error panel for read-only prescription views.
 *
 * Renders a destructive-tinted card with the backend's stable error
 * `code` (when present) so support can grep prod logs against the same
 * string. Falls back to the user-readable message otherwise.
 *
 * For 403 / 404 we delegate to the caller to decide if EmptyState would
 * be friendlier — this component only handles "something went wrong".
 */

import * as React from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { PrescriptionsApiError } from "@/services/prescriptionsApi";

export interface ErrorPanelProps {
  error: unknown;
  /** Optional retry callback (e.g. TanStack Query's `refetch`). */
  onRetry?: () => void;
  className?: string;
}

function readableMessage(error: unknown): { message: string; code?: string } {
  if (error instanceof PrescriptionsApiError) {
    return { message: error.message, code: error.code };
  }
  if (error instanceof Error) return { message: error.message };
  return { message: "Something went wrong." };
}

export function ErrorPanel({ error, onRetry, className }: ErrorPanelProps) {
  const { message, code } = readableMessage(error);
  return (
    <div
      role="alert"
      className={
        "flex flex-col gap-3 rounded-md border border-destructive/40 " +
        "bg-destructive/5 px-4 py-4 text-sm " +
        (className ?? "")
      }
    >
      <div className="flex items-start gap-2 text-destructive">
        <AlertTriangle className="mt-0.5 h-4 w-4" aria-hidden="true" />
        <div className="space-y-1">
          <p className="font-medium">Couldn't load prescription data.</p>
          <p className="text-destructive/90">{message}</p>
          {code ? (
            <p className="text-xs text-destructive/70" data-testid="error-code">
              code: {code}
            </p>
          ) : null}
        </div>
      </div>
      {onRetry ? (
        <div>
          <Button size="sm" variant="outline" onClick={onRetry}>
            <RefreshCw className="mr-2 h-3 w-3" aria-hidden="true" />
            Try again
          </Button>
        </div>
      ) : null}
    </div>
  );
}
