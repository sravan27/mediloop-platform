import { useState } from "react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/use-toast";
import {
  postTeleconsultationRescheduleApproveApi,
  postTeleconsultationRescheduleDenyApi,
} from "@/services/clinicalApi";

interface RescheduleNotificationActionsProps {
  notificationId: string;
  teleconsultationId: string;
  rescheduleRequestId: string;
  onMarkRead: (id: string) => void | Promise<void>;
  onComplete: () => void;
  compact?: boolean;
}

export function RescheduleNotificationActions({
  notificationId,
  teleconsultationId,
  rescheduleRequestId,
  onMarkRead,
  onComplete,
  compact,
}: RescheduleNotificationActionsProps) {
  const [busy, setBusy] = useState(false);
  const [completed, setCompleted] = useState(false);

  const run = async (kind: "approve" | "deny") => {
    if (busy) return;
    setBusy(true);
    try {
      if (kind === "approve") {
        await postTeleconsultationRescheduleApproveApi(
          teleconsultationId,
          rescheduleRequestId,
        );
        toast({ title: "Reschedule approved" });
      } else {
        await postTeleconsultationRescheduleDenyApi(
          teleconsultationId,
          rescheduleRequestId,
        );
        toast({ title: "Reschedule declined" });
      }
      await onMarkRead(notificationId);
      setCompleted(true);
      onComplete();
    } catch (e) {
      toast({
        variant: "destructive",
        title: "Could not update reschedule",
        description: e instanceof Error ? e.message : "Try again.",
      });
    } finally {
      setBusy(false);
    }
  };

  if (completed) {
    return (
      <p className={compact ? "mt-2 text-xs text-muted-foreground" : "mt-3 text-sm text-muted-foreground"}>
        Reschedule response recorded.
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
        onClick={() => void run("deny")}
      >
        Decline
      </Button>
      <Button
        type="button"
        size="sm"
        disabled={busy}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => void run("approve")}
      >
        Approve
      </Button>
    </div>
  );
}
