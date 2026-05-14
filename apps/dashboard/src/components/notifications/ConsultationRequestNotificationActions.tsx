import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  fetchTeleconsultationByIdApi,
  patchTeleconsultationApi,
} from "@/services/clinicalApi";
import { toast } from "@/components/ui/use-toast";
import TeleconsultationRescheduleDialog from "@/components/teleconsultation/TeleconsultationRescheduleDialog";
import type { Teleconsultation } from "@/types/clinical";

interface ConsultationRequestNotificationActionsProps {
  notificationId: string;
  teleconsultationId: string;
  onMarkRead: (id: string) => void | Promise<void>;
  onComplete: () => void;
  /** Tighter spacing in the bell popover. */
  compact?: boolean;
  /** Called before opening the propose dialog (e.g. close bell popover). */
  onRequestCloseSurroundingUi?: () => void;
}

/**
 * Accept / decline a pending consultation request (doctor notification), plus optional
 * “Propose a New Time” via the same reschedule flow used elsewhere (patient approves).
 */
export function ConsultationRequestNotificationActions({
  notificationId,
  teleconsultationId,
  onMarkRead,
  onComplete,
  compact,
  onRequestCloseSurroundingUi,
}: ConsultationRequestNotificationActionsProps) {
  const [busy, setBusy] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [completionNote, setCompletionNote] = useState<string | null>(null);
  const [proposeOpen, setProposeOpen] = useState(false);
  const [proposalConsultation, setProposalConsultation] = useState<Teleconsultation | null>(null);

  const run = async (status: "confirmed" | "cancelled") => {
    if (busy || completed) return;
    setBusy(true);
    try {
      await patchTeleconsultationApi(teleconsultationId, { status });
      await onMarkRead(notificationId);
      setCompleted(true);
      setCompletionNote(null);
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

  const openProposeDialog = async () => {
    if (busy || completed) return;
    onRequestCloseSurroundingUi?.();
    setBusy(true);
    try {
      const c = await fetchTeleconsultationByIdApi(teleconsultationId);
      setProposalConsultation(c);
      setProposeOpen(true);
    } catch (e) {
      toast({
        variant: "destructive",
        title: "Could not load consultation",
        description: e instanceof Error ? e.message : "Try again later.",
      });
    } finally {
      setBusy(false);
    }
  };

  const handleProposeSuccess = async () => {
    setProposeOpen(false);
    setProposalConsultation(null);
    try {
      await onMarkRead(notificationId);
      setCompleted(true);
      setCompletionNote(
        "You proposed a new time. Your patient will be notified to approve or decline it.",
      );
      toast({ title: "Proposal sent" });
      onComplete();
    } catch (e) {
      toast({
        variant: "destructive",
        title: "Could not update notification",
        description: e instanceof Error ? e.message : undefined,
      });
    }
  };

  if (completed) {
    return (
      <p className={compact ? "mt-2 text-xs text-muted-foreground" : "mt-3 text-sm text-muted-foreground"}>
        {completionNote ?? "Consultation response recorded."}
      </p>
    );
  }

  const gap = compact ? "mt-2 flex flex-col gap-2" : "mt-3 flex flex-col gap-2";

  return (
    <>
      <div
        className={gap}
        onClick={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div className="flex flex-row flex-nowrap items-center gap-2 overflow-x-auto overscroll-x-contain [-ms-overflow-style:auto] [scrollbar-width:thin]">
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="shrink-0 whitespace-nowrap"
            disabled={busy}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => void run("cancelled")}
          >
            Decline
          </Button>
          <Button
            type="button"
            size="sm"
            className="shrink-0 whitespace-nowrap"
            disabled={busy}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => void run("confirmed")}
          >
            Accept
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="shrink-0 whitespace-nowrap"
            disabled={busy}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => void openProposeDialog()}
          >
            Propose a New Time
          </Button>
        </div>
      </div>

      <TeleconsultationRescheduleDialog
        open={proposeOpen}
        onOpenChange={(open) => {
          setProposeOpen(open);
          if (!open) setProposalConsultation(null);
        }}
        consultation={proposalConsultation}
        requesterRole="doctor"
        onSuccess={() => void handleProposeSuccess()}
      />
    </>
  );
}
