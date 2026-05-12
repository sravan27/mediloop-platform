import { useState } from "react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/use-toast";
import {
  fetchTeleconsultationByIdApi,
  postTeleconsultationRescheduleApproveApi,
  postTeleconsultationRescheduleDenyApi,
} from "@/services/clinicalApi";
import { dispatchTeleconsultationScheduleChanged } from "@/lib/teleconsultationScheduleRefresh";
import TeleconsultationRescheduleDialog, {
  type TeleconsultationRescheduleRequesterRole,
} from "@/components/teleconsultation/TeleconsultationRescheduleDialog";
import type { Teleconsultation } from "@/types/clinical";

interface RescheduleNotificationActionsProps {
  notificationId: string;
  teleconsultationId: string;
  rescheduleRequestId: string;
  /** Who is viewing: their counter-proposal uses this role in `TeleconsultationRescheduleDialog`. */
  counterProposalRequesterRole: TeleconsultationRescheduleRequesterRole;
  onMarkRead: (id: string) => void | Promise<void>;
  onComplete: () => void;
  compact?: boolean;
  onRequestCloseSurroundingUi?: () => void;
}

/**
 * Patient or doctor responds to a pending reschedule proposal (approve / decline), plus optional
 * counter-proposal: patient can open the same calendar flow to request a different slot instead.
 */
export function RescheduleNotificationActions({
  notificationId,
  teleconsultationId,
  rescheduleRequestId,
  counterProposalRequesterRole,
  onMarkRead,
  onComplete,
  compact,
  onRequestCloseSurroundingUi,
}: RescheduleNotificationActionsProps) {
  const [busy, setBusy] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [completionNote, setCompletionNote] = useState<string | null>(null);
  const [proposeOpen, setProposeOpen] = useState(false);
  const [proposalConsultation, setProposalConsultation] = useState<Teleconsultation | null>(null);

  const run = async (kind: "approve" | "deny") => {
    if (busy || completed) return;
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
      setCompletionNote(null);
      dispatchTeleconsultationScheduleChanged(teleconsultationId);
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
        counterProposalRequesterRole === "patient"
          ? "You proposed a new time. Your doctor will be notified to approve or decline it."
          : "You proposed a new time. Your patient will be notified to approve or decline it.",
      );
      toast({ title: "Proposal sent" });
      dispatchTeleconsultationScheduleChanged(teleconsultationId);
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
        {completionNote ?? "Reschedule response recorded."}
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
            onClick={() => void run("deny")}
          >
            Decline
          </Button>
          <Button
            type="button"
            size="sm"
            className="shrink-0 whitespace-nowrap"
            disabled={busy}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => void run("approve")}
          >
            Approve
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
        requesterRole={counterProposalRequesterRole}
        onSuccess={() => void handleProposeSuccess()}
      />
    </>
  );
}
