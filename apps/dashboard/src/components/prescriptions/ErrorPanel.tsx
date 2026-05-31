/**
 * Shared error panel for prescription and pharmacy operational views.
 */

import { AlertTriangle, RefreshCw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { PrescriptionsApiError } from "@/services/prescriptionsApi";
import { PrescriptionDocumentsApiError } from "@/services/prescriptionDocumentsApi";

export interface ErrorPanelProps {
  error?: unknown;
  message?: string;
  title?: string;
  onRetry?: () => void;
  className?: string;
}

function isNetworkFailure(msg: string): boolean {
  const m = msg.toLowerCase();
  return (
    m.includes("failed to fetch") ||
    m.includes("networkerror") ||
    m.includes("network request failed") ||
    m.includes("load failed")
  );
}

function readableMessage(
  error: unknown | undefined,
  message: string | undefined,
): { message: string; code?: string; hint?: string } {
  if (message?.trim()) {
    return { message: message.trim() };
  }
  if (error instanceof PrescriptionsApiError) {
    return { message: error.message, code: error.code };
  }
  if (error instanceof PrescriptionDocumentsApiError) {
    return { message: error.message, code: error.code };
  }
  if (error instanceof Error) {
    if (isNetworkFailure(error.message)) {
      return {
        message: error.message,
        hint:
          "The dashboard could not reach the API. Start the backend (port 8000 by default) or check VITE_API_URL.",
      };
    }
    return { message: error.message };
  }
  return { message: "Something went wrong." };
}

export function ErrorPanel({
  error,
  message,
  title = "Couldn't load data.",
  onRetry,
  className,
}: ErrorPanelProps) {
  const { message: body, code, hint } = readableMessage(error, message);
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
          <p className="font-medium">{title}</p>
          <p className="text-destructive/90">{body}</p>
          {hint ? (
            <p className="text-xs text-destructive/80">{hint}</p>
          ) : null}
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
