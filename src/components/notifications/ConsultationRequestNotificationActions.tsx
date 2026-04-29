import { useState } from "react";
import { Button } from "@/components/ui/button";
import { patchTeleconsultationApi } from "@/services/clinicalApi";
import { toast } from "@/components/ui/use-toast";

interface ConsultationRequestNotificationActionsProps {
  notificationId: string;
  teleconsultationId: string;
  onMarkRead: (id: string) => void | Promise<void>;
  onComplete: () => void;
  /** Tighter spacing in the bell popover. */
  compact?: boolean;
}

/**
 * Accept / decline a pending consultation request (doctor notification).
 */
export function ConsultationRequestNotificationActions({
  notificationId,
  teleconsultationId,
  onMarkRead,
  onComplete,
  compact,
}: ConsultationRequestNotificationActionsProps) {
  const [busy, setBusy] = useState(false);
  const [completed, setCompleted] = useState(false);

  const run = async (status: "confirmed" | "cancelled") => {
    if (busy || completed) return;
    setBusy(true);
    try {
      await patchTeleconsultationApi(teleconsultationId, { status });
      await onMarkRead(notificationId);
      setCompleted(true);
      toast({
        title: status === "confirmed" ? "Consultation accepted" : "Consultation declined",
      });
      onComplete();
    } catch (e) {
      toast({
        variant: "destructive",
        title: "Could not update consultation",
        description: e instanceof Error ? e.message : "Try again from Pending consultations.",
      });
    } finally {
      setBusy(false);
    }
  };

  if (completed) {
    return (
      <p className={compact ? "mt-2 text-xs text-muted-foreground" : "mt-3 text-sm text-muted-foreground"}>
        Consultation response recorded.
      </p>
    );
  }

  return (
    <div
      className={compact ? "mt-2 flex flex-wrap gap-2" : "mt-3 flex flex-wrap gap-2"}
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={busy}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => void run("cancelled")}
      >
        Decline
      </Button>
      <Button
        type="button"
        size="sm"
        disabled={busy}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => void run("confirmed")}
      >
        Accept
      </Button>
    </div>
  );
}
