import React, { useCallback, useMemo, useState } from "react";
import {
  DndContext,
  DragOverlay,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import {
  addMinutes,
  differenceInMinutes,
  parse,
  setHours,
  setMinutes,
} from "date-fns";
import { Loader2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/use-toast";
import type { Teleconsultation } from "@/types/clinical";
import { postTeleconsultationRescheduleRequestApi } from "@/services/clinicalApi";
import { appointmentKindFromReason } from "./consultationReasonDisplay";
import { useAvailabilityCalendar } from "./hooks/useAvailabilityCalendar";
import WeekNavigation from "./calendar/WeekNavigation";
import TimeSlotGrid, { type BusyCellLabels } from "./calendar/TimeSlotGrid";
import CalendarLegend from "./calendar/CalendarLegend";
import { buildVisibleCalendarSlots } from "./calendar/visibleHours";
import { isBookingCellStillOpen } from "./calendar/bookingCellWindow";
import { useWeeklyCalendarDndSensors } from "./calendar/useWeeklyCalendarDndSensors";

import {
  RESCHEDULE_DRAG_ID,
  RescheduleDragHandle,
  parseRescheduleSlotId,
} from "./rescheduleDndShared";
import { canRequesterRescheduleAtTime } from "./rescheduleEligibility";

export type TeleconsultationRescheduleRequesterRole = "patient" | "doctor";

export interface TeleconsultationRescheduleDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  consultation: Teleconsultation | null;
  /** Who is proposing the new slot (counterparty must approve in app). */
  requesterRole: TeleconsultationRescheduleRequesterRole;
  onSuccess?: () => void;
}

const TeleconsultationRescheduleDialog: React.FC<
  TeleconsultationRescheduleDialogProps
> = ({ open, onOpenChange, consultation, requesterRole, onSuccess }) => {
  const [submitting, setSubmitting] = useState(false);
  const [rescheduleDragActive, setRescheduleDragActive] = useState(false);
  const doctorId = consultation?.doctor_id;
  const appointmentKind = useMemo(
    () => (consultation ? appointmentKindFromReason(consultation.reason) : "teleconsultation"),
    [consultation],
  );

  const calendarBusySlotMerge = useMemo(() => {
    if (!open || !consultation) return undefined;
    return {
      patientMergeUserId:
        requesterRole === "patient" ? consultation.patient_id : undefined,
      enrichMaskedConsultation:
        requesterRole === "doctor" ? consultation : undefined,
    };
  }, [open, consultation, requesterRole]);

  const busyCellLabels = useMemo<BusyCellLabels | undefined>(() => {
    if (!consultation) return undefined;
    return requesterRole === "patient"
      ? {
          role: "patient",
          viewerPatientId: consultation.patient_id,
          doctorNameFallback: consultation.doctor?.full_name,
        }
      : { role: "doctor" };
  }, [consultation, requesterRole]);

  const {
    currentWeek,
    isLoading,
    weekDays,
    doctorAvailability,
    previousWeek,
    nextWeek,
    resetToCurrentWeek,
    getDayAvailability,
    isBankHoliday,
    isTimeSlotAvailable,
    getTeleconsultationAtTime,
    refreshTeleconsultations,
  } = useAvailabilityCalendar(
    doctorId,
    "Luxembourg",
    true,
    appointmentKind,
    true,
    calendarBusySlotMerge,
  );

  const visibleSlots = useMemo(
    () => buildVisibleCalendarSlots(doctorAvailability),
    [doctorAvailability],
  );

  const sensors = useWeeklyCalendarDndSensors();

  const cutoffOk = useMemo(() => {
    if (!consultation) return false;
    return canRequesterRescheduleAtTime({
      requesterRole,
      startsAt: new Date(consultation.start_time),
      endsAt: new Date(consultation.end_time),
    });
  }, [consultation, requesterRole]);

  const buildSlotId = useCallback((day: Date, hour: number, minute: number) => {
    const y = day.getFullYear();
    const mo = String(day.getMonth() + 1).padStart(2, "0");
    const da = String(day.getDate()).padStart(2, "0");
    return `reschedule-slot-${y}-${mo}-${da}-${hour}-${minute}`;
  }, []);

  const isDroppableSlot = useCallback(
    (day: Date, hour: number, minute: number) => {
      if (!consultation) return false;
      const holiday = isBankHoliday(day);
      const available = isTimeSlotAvailable(day, hour, minute);
      const occ = getTeleconsultationAtTime(day, hour, minute);
      const busyOther = occ && occ.id !== consultation.id;
      const cellHourStart = setMinutes(setHours(new Date(day), hour), minute);
      const tooClose = !isBookingCellStillOpen(cellHourStart);
      return available && !holiday && !busyOther && !tooClose;
    },
    [consultation, getTeleconsultationAtTime, isBankHoliday, isTimeSlotAvailable],
  );

  const handleDragEnd = async (event: DragEndEvent) => {
    if (!consultation || submitting) return;
    const { active, over } = event;
    if (active.id !== RESCHEDULE_DRAG_ID) return;
    if (!over?.id) {
      toast({
        title: "Drop on a free slot",
        description: "Drag to a green free time cell to send a reschedule request.",
      });
      return;
    }
    const parsed = parseRescheduleSlotId(String(over.id));
    if (!parsed) {
      toast({
        title: "Invalid target",
        description: "Drop on a valid calendar time slot.",
      });
      return;
    }

    const base = parse(parsed.dayYmd, "yyyy-MM-dd", new Date());
    const newStart = setMinutes(setHours(base, parsed.hour), parsed.minute);
    const durMin = differenceInMinutes(
      new Date(consultation.end_time),
      new Date(consultation.start_time),
    );
    if (!Number.isFinite(durMin) || durMin <= 0) {
      toast({
        variant: "destructive",
        title: "Invalid visit length",
        description: "Could not read this consultation’s duration.",
      });
      return;
    }
    const newEnd = addMinutes(newStart, durMin);

    if (newStart.getTime() === new Date(consultation.start_time).getTime()) {
      toast({ title: "Same time", description: "Choose a different hour to request a change." });
      return;
    }

    setSubmitting(true);
    try {
      await postTeleconsultationRescheduleRequestApi(consultation.id, {
        requested_start_time: newStart.toISOString(),
        requested_end_time: newEnd.toISOString(),
      });
      toast({
        title: "Request sent",
        description:
          requesterRole === "doctor"
            ? "Your patient will be notified to approve or decline the new time. The booking stays at the current slot until approved."
            : "Your doctor will be notified to approve or decline the new time. The booking stays at the current slot until approved.",
      });
      await refreshTeleconsultations();
      setTimeout(() => {
        void refreshTeleconsultations();
      }, 800);
      onSuccess?.();
      onOpenChange(false);
    } catch (e) {
      toast({
        variant: "destructive",
        title: "Could not request reschedule",
        description: e instanceof Error ? e.message : "Try again.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const onRescheduleDragStart = (event: DragStartEvent) => {
    setRescheduleDragActive(event.active.id === RESCHEDULE_DRAG_ID);
  };

  const onRescheduleDragEnd = (event: DragEndEvent) => {
    void handleDragEnd(event).finally(() => {
      setRescheduleDragActive(false);
    });
  };

  const onRescheduleDragCancel = () => {
    setRescheduleDragActive(false);
  };

  if (!consultation) return null;

  const counterpartLabel =
    requesterRole === "doctor"
      ? (consultation.patient && typeof consultation.patient === "object"
          ? consultation.patient.full_name?.trim() || "Patient"
          : "Patient")
      : (consultation.doctor && typeof consultation.doctor === "object"
          ? consultation.doctor.full_name?.trim() || "Your doctor"
          : "Your doctor");

  const title = requesterRole === "doctor" ? "Propose a new time" : "Request a new time";
  const kindLabel =
    appointmentKind === "in-person" ? "In-person visit" : "Teleconsultation";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-4xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            {counterpartLabel} · {kindLabel}
          </DialogDescription>
        </DialogHeader>

        {!cutoffOk && (
          <Alert variant="destructive">
            <AlertTitle>Too soon to reschedule online</AlertTitle>
            <AlertDescription>
              {requesterRole === "doctor"
                ? "Proposals must be at least 60 minutes before the current start, or during the consultation."
                : "Reschedule requests must be made at least 60 minutes before the current start time."}
            </AlertDescription>
          </Alert>
        )}

        <DndContext
          sensors={sensors}
          onDragStart={onRescheduleDragStart}
          onDragEnd={onRescheduleDragEnd}
          onDragCancel={onRescheduleDragCancel}
        >
          <div className="space-y-4">
            <RescheduleDragHandle
              disabled={!cutoffOk || submitting}
              requesterRole={requesterRole}
            />

            <div className="flex flex-wrap items-center gap-3">
              <WeekNavigation
                currentWeek={currentWeek}
                onPreviousWeek={previousWeek}
                onNextWeek={nextWeek}
                onCurrentWeek={resetToCurrentWeek}
              />
              {submitting && (
                <span className="inline-flex items-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                  Sending…
                </span>
              )}
            </div>

            <CalendarLegend />

            {isLoading ? (
              <div className="flex items-center justify-center gap-2 py-12 text-muted-foreground">
                <Loader2 className="h-8 w-8 animate-spin" aria-hidden />
                Loading calendar…
              </div>
            ) : (
              <TimeSlotGrid
                weekDays={weekDays}
                slots={visibleSlots}
                getDayAvailability={getDayAvailability}
                isTimeSlotAvailable={isTimeSlotAvailable}
                getTeleconsultationAtTime={getTeleconsultationAtTime}
                isBankHoliday={isBankHoliday}
                onTimeSlotClick={() => {}}
                showBookingControls={false}
                busyCellLabels={busyCellLabels}
                busyDisplay="patient-kind"
                enforceMinimumBookingLead
                rescheduleDnd={{
                  buildSlotId,
                  isDroppableSlot,
                }}
              />
            )}
          </div>
          <DragOverlay dropAnimation={null} zIndex={200}>
            {rescheduleDragActive ? (
              <div className="pointer-events-none max-w-[280px] rounded-md border border-dashed border-primary bg-primary/10 p-3 text-left text-sm text-foreground shadow-lg">
                {requesterRole === "doctor"
                  ? "Drop on a free green slot to propose a new time."
                  : "Drop on a free green slot to request a new time."}
              </div>
            ) : null}
          </DragOverlay>
        </DndContext>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
            Close
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default TeleconsultationRescheduleDialog;
