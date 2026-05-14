import React, { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Video, Clock, Calendar, User, MapPin, Info } from "lucide-react";
import { format, isPast, isSameDay } from "date-fns";
import { useTickingNow } from "@/hooks/useTickingNow";
import type { Teleconsultation } from "@/types/clinical";
import StatusBadge from "./StatusBadge";
import { patchTeleconsultationApi } from "@/services/clinicalApi";
import { toast } from "@/components/ui/use-toast";
import {
  appointmentKindFromReason,
  appointmentKindLabel,
  parseConsultationReason,
} from "./consultationReasonDisplay";
import InPersonPatientDirections from "./InPersonPatientDirections";
import { canRequesterRescheduleAtTime } from "./rescheduleEligibility";

function formatDurationSec(total: number): string {
  if (!Number.isFinite(total) || total < 0) return "—";
  const s = Math.floor(total);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${sec}s`;
  return `${sec}s`;
}

interface ConsultationCardProps {
  consultation: Teleconsultation;
  userRole?: string;
  onJoinMeeting: (consultation: Teleconsultation) => void;
  /** Opens the persistent workspace route (Jitsi shell); optional second entry beside legacy join. */
  onOpenWorkspace?: (consultation: Teleconsultation) => void;
  onConsultationsChanged?: () => void;
  /** After doctor declines a pending request, offer to book another slot for the same patient. */
  onRequestAlternativeSlot?: (consultation: Teleconsultation) => void;
  /** Patient: open drag-to-slot reschedule flow (same duration; doctor approves). */
  onPatientRequestReschedule?: (consultation: Teleconsultation) => void;
  /** Doctor: propose a new slot (same duration; patient approves). */
  onDoctorRequestReschedule?: (consultation: Teleconsultation) => void;
}

const ConsultationCard: React.FC<ConsultationCardProps> = ({
  consultation,
  userRole,
  onJoinMeeting,
  onOpenWorkspace,
  onConsultationsChanged,
  onRequestAlternativeSlot,
  onPatientRequestReschedule,
  onDoctorRequestReschedule,
}) => {
  const isDoctor = userRole === "doctor";
  const [busy, setBusy] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [rebookAfterDeclineOpen, setRebookAfterDeclineOpen] = useState(false);
  const [declinedForRebook, setDeclinedForRebook] = useState<Teleconsultation | null>(
    null,
  );

  const parsedReason = useMemo(
    () => parseConsultationReason(consultation.reason),
    [consultation.reason],
  );

  /** Prefer structured prefix; otherwise same fallback as list/booking (so in-person maps show). */
  const appointmentKind = useMemo(
    () => parsedReason.kind ?? appointmentKindFromReason(consultation.reason),
    [parsedReason.kind, consultation.reason],
  );

  const now = useTickingNow();
  const startTime = new Date(consultation.start_time);
  const endTime = new Date(consultation.end_time);
  const isPastConsultation = endTime.getTime() <= now.getTime();
  const isTodayConsultation = isSameDay(startTime, now);
  /** Video visits only; in-person requests do not use Jitsi from this card. */
  const isTeleconsultation = appointmentKind !== "in-person";
  const inScheduledWindow =
    now.getTime() >= startTime.getTime() && now.getTime() < endTime.getTime();
  const statusLower = String(consultation.status ?? "").toLowerCase();

  const canJoin =
    isTodayConsultation &&
    !isPastConsultation &&
    isTeleconsultation &&
    (statusLower === "confirmed" ||
      (statusLower === "pending" && inScheduledWindow));

  const formattedDate = format(startTime, "EEEE, MMMM d, yyyy");
  const formattedStartTime = format(startTime, "h:mm a");
  const formattedEndTime = format(endTime, "h:mm a");

  const consultationWithName = isDoctor
    ? (consultation.patient &&
        typeof consultation.patient === "object"
        ? consultation.patient.full_name
        : null) || "Patient"
    : (consultation.doctor &&
        typeof consultation.doctor === "object"
        ? consultation.doctor.full_name
        : null) || "Doctor";

  const refresh = () => onConsultationsChanged?.();

  const handleStatus = async (
    status: Teleconsultation["status"],
  ) => {
    if (busy) return;
    if (
      status === "cancelled" &&
      isDoctor &&
      consultation.status === "pending"
    ) {
      setBusy(true);
      try {
        await patchTeleconsultationApi(consultation.id, { status });
        toast({
          title: "Request declined",
          description: "The consultation request was cancelled.",
        });
        refresh();
        setDeclinedForRebook(consultation);
        setRebookAfterDeclineOpen(true);
      } catch (e) {
        console.error(e);
        toast({
          variant: "destructive",
          title: "Could not update",
          description: e instanceof Error ? e.message : "Try again",
        });
      } finally {
        setBusy(false);
      }
      return;
    }

    setBusy(true);
    try {
      await patchTeleconsultationApi(consultation.id, { status });
      toast({
        title:
          status === "cancelled"
            ? "Cancelled"
            : status === "confirmed"
            ? "Consultation confirmed"
            : "Updated",
      });
      refresh();
    } catch (e) {
      console.error(e);
      toast({
        variant: "destructive",
        title: "Could not update",
        description: e instanceof Error ? e.message : "Try again",
      });
    } finally {
      setBusy(false);
    }
  };

  const patientCanCancel =
    !isDoctor &&
    (consultation.status === "pending" || consultation.status === "confirmed") &&
    !isPast(endTime);

  const patientCanRequestReschedule =
    !isDoctor &&
    onPatientRequestReschedule &&
    (consultation.status === "pending" || consultation.status === "confirmed") &&
    !isPast(endTime);

  const patientRescheduleCutoffOk =
    canRequesterRescheduleAtTime({
      requesterRole: "patient",
      startsAt: startTime,
      endsAt: endTime,
    });

  const doctorCanProposeReschedule =
    isDoctor &&
    onDoctorRequestReschedule &&
    String(consultation.attribution_status ?? "") === "attributed" &&
    (consultation.status === "pending" || consultation.status === "confirmed") &&
    !isPast(endTime);

  const doctorRescheduleCutoffOk =
    canRequesterRescheduleAtTime({
      requesterRole: "doctor",
      startsAt: startTime,
      endsAt: endTime,
    });

  const doctorCanCancelConfirmed =
    isDoctor &&
    consultation.status === "confirmed" &&
    !isPast(endTime);

  const outcomeLines = useMemo(() => {
    const st = consultation.status;
    const lines: string[] = [];
    if (isTeleconsultation) {
      const vs = consultation.video_session_started_at ?? null;
      const ve = consultation.video_session_ended_at ?? null;
      if (st === "cancelled") {
        lines.push("This teleconsultation was cancelled.");
      } else if (vs && ve) {
        const sec = (new Date(ve).getTime() - new Date(vs).getTime()) / 1000;
        lines.push("Video session took place in Mediloop.");
        lines.push(`In-app video duration: ${formatDurationSec(sec)}.`);
      } else if (st === "completed") {
        lines.push(
          "Marked completed. No in-app video session was recorded (for example, completed outside the video room).",
        );
      } else if (isPastConsultation && st === "confirmed") {
        lines.push(
          "The scheduled time has passed and no video session was joined from the app.",
        );
      } else if (isPastConsultation && st === "pending") {
        lines.push("The scheduled time passed before this request was confirmed.");
      } else {
        return null;
      }
    } else {
      if (st === "cancelled") lines.push("This visit was cancelled.");
      else if (st === "completed") lines.push("Marked completed.");
      else if (isPastConsultation && (st === "confirmed" || st === "pending")) {
        lines.push("The scheduled visit date has passed.");
      } else {
        return null;
      }
    }
    return lines.length ? lines : null;
  }, [
    consultation.status,
    consultation.video_session_started_at,
    consultation.video_session_ended_at,
    isPastConsultation,
    isTeleconsultation,
  ]);

  const rebookPatientLabel =
    declinedForRebook?.patient &&
    typeof declinedForRebook.patient === "object" &&
    declinedForRebook.patient.full_name?.trim()
      ? declinedForRebook.patient.full_name.trim()
      : "this patient";

  const closeRebookPrompt = () => {
    setRebookAfterDeclineOpen(false);
    setDeclinedForRebook(null);
  };

  const confirmScheduleAnotherTime = () => {
    if (declinedForRebook) {
      onRequestAlternativeSlot?.(declinedForRebook);
    }
    closeRebookPrompt();
  };

  const visitTypeBadge = (
    <Badge variant="secondary" className="shrink-0 font-medium">
      {appointmentKindLabel(appointmentKind)}
    </Badge>
  );

  const TypeIcon = appointmentKind === "in-person" ? MapPin : Video;

  const detailSectionLabel = isDoctor
    ? "Message from patient"
    : "Message you shared";

  return (
    <Card className="overflow-hidden border-border/80 shadow-sm transition-shadow hover:shadow-md">
      <CardHeader className="space-y-3 border-b border-border/60 bg-gradient-to-b from-muted/40 to-card pb-4 pt-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            {visitTypeBadge}
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border bg-background text-muted-foreground">
              <TypeIcon className="h-4 w-4" aria-hidden />
            </span>
          </div>
          <StatusBadge status={consultation.status} />
        </div>
        <CardTitle className="text-xl font-semibold leading-snug tracking-tight text-foreground line-clamp-2">
          {parsedReason.title}
        </CardTitle>
        <CardDescription className="flex items-center gap-2 text-sm text-muted-foreground">
          <Calendar className="h-4 w-4 shrink-0 opacity-80" aria-hidden />
          {formattedDate}
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-3 px-5 pb-2 pt-5">
        <div className="flex gap-3 rounded-lg border border-border/70 bg-muted/25 px-3 py-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-background text-primary">
            <Clock className="h-4 w-4" aria-hidden />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Time
            </p>
            <p className="text-sm font-medium text-foreground">
              {formattedStartTime} – {formattedEndTime}
            </p>
          </div>
        </div>
        <div className="flex gap-3 rounded-lg border border-border/70 bg-muted/25 px-3 py-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-background text-primary">
            <User className="h-4 w-4" aria-hidden />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              {isDoctor ? "Patient" : "Doctor"}
            </p>
            <p className="text-sm font-medium text-foreground">{consultationWithName}</p>
          </div>
        </div>
        {!isDoctor && appointmentKind === "in-person" && (
          <InPersonPatientDirections consultation={consultation} />
        )}
        {outcomeLines && (
          <div className="flex gap-3 rounded-lg border border-border/70 bg-muted/15 px-3 py-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-background text-primary">
              <Info className="h-4 w-4" aria-hidden />
            </div>
            <div className="min-w-0 space-y-1">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Outcome
              </p>
              {outcomeLines.map((line, idx) => (
                <p key={idx} className="text-sm leading-snug text-foreground/90">
                  {line}
                </p>
              ))}
            </div>
          </div>
        )}
      </CardContent>

      <CardFooter className="flex flex-col gap-3 border-t border-border/60 bg-muted/15 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="w-full sm:w-auto"
          onClick={() => setDetailsOpen(true)}
        >
          View details
        </Button>
        <div className="flex w-full flex-wrap justify-end gap-2 sm:w-auto">
          {canJoin && (
            <Button
              type="button"
              variant="success"
              onClick={() => onJoinMeeting(consultation)}
            >
              Join meeting
            </Button>
          )}
          {canJoin && onOpenWorkspace && (
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenWorkspace(consultation)}
            >
              Workspace
            </Button>
          )}

          {consultation.status === "pending" && isDoctor && (
            <>
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() => void handleStatus("cancelled")}
              >
                Decline
              </Button>
              <Button
                type="button"
                variant="success"
                disabled={busy}
                onClick={() => void handleStatus("confirmed")}
              >
                Confirm
              </Button>
            </>
          )}

          {doctorCanCancelConfirmed && (
            <Button
              type="button"
              variant="destructive"
              disabled={busy}
              onClick={() => void handleStatus("cancelled")}
            >
              Cancel appointment
            </Button>
          )}

          {consultation.status === "pending" && !isDoctor && (
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => void handleStatus("cancelled")}
            >
              Cancel request
            </Button>
          )}

          {patientCanCancel && consultation.status === "confirmed" && (
            <Button
              type="button"
              variant="destructive"
              disabled={busy}
              onClick={() => void handleStatus("cancelled")}
            >
              Cancel
            </Button>
          )}

          {patientCanRequestReschedule && (
            <Button
              type="button"
              variant="outline"
              disabled={busy || !patientRescheduleCutoffOk}
              title={
                !patientRescheduleCutoffOk
                  ? "Reschedule requests must be at least 60 minutes before the scheduled start."
                  : undefined
              }
              onClick={() => onPatientRequestReschedule?.(consultation)}
            >
              Request new time
            </Button>
          )}

          {doctorCanProposeReschedule && (
            <Button
              type="button"
              variant="outline"
              disabled={busy || !doctorRescheduleCutoffOk}
              title={
                !doctorRescheduleCutoffOk
                  ? "Proposals must be at least 60 minutes before the current start, or during the consultation."
                  : undefined
              }
              onClick={() => onDoctorRequestReschedule?.(consultation)}
            >
              Propose new time
            </Button>
          )}
        </div>
      </CardFooter>

      <Dialog open={detailsOpen} onOpenChange={setDetailsOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="pr-6 text-left leading-snug">
              {parsedReason.title}
            </DialogTitle>
            <DialogDescription className="text-left">
              {appointmentKindLabel(appointmentKind)} · {formattedDate} ·{" "}
              {formattedStartTime} – {formattedEndTime}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 text-left text-sm">
            {parsedReason.isStructured && parsedReason.detail.trim().length > 0 && (
              <div>
                <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {detailSectionLabel}
                </p>
                <p className="whitespace-pre-wrap rounded-md border bg-muted/30 p-3 text-foreground leading-relaxed">
                  {parsedReason.detail}
                </p>
              </div>
            )}
            {parsedReason.metaLine && (
              <div>
                <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Scheduling
                </p>
                <p className="text-muted-foreground">{parsedReason.metaLine}</p>
              </div>
            )}
            {!parsedReason.isStructured && consultation.reason?.trim() && (
              <div>
                <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Details
                </p>
                <p className="whitespace-pre-wrap rounded-md border bg-muted/30 p-3 text-foreground leading-relaxed">
                  {consultation.reason}
                </p>
              </div>
            )}
            {parsedReason.isStructured && !parsedReason.detail.trim() && !parsedReason.metaLine && (
              <p className="text-muted-foreground">No additional notes for this consultation.</p>
            )}
            {outcomeLines && (
              <div className="rounded-md border border-border/70 bg-muted/15 p-3">
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Outcome
                </p>
                <ul className="list-inside list-disc space-y-1 text-muted-foreground">
                  {outcomeLines.map((line, idx) => (
                    <li key={idx}>{line}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => setDetailsOpen(false)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {isDoctor && onRequestAlternativeSlot && (
        <AlertDialog
          open={rebookAfterDeclineOpen}
          onOpenChange={(open) => {
            if (!open) closeRebookPrompt();
          }}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Propose another time?</AlertDialogTitle>
              <AlertDialogDescription>
                You declined this request from {rebookPatientLabel}. You can open
                the scheduler to offer them a new date and time, or close this
                dialog if you are done.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel onClick={closeRebookPrompt}>Not now</AlertDialogCancel>
              <AlertDialogAction onClick={confirmScheduleAnotherTime}>
                Choose a new time
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </Card>
  );
};

export default ConsultationCard;
