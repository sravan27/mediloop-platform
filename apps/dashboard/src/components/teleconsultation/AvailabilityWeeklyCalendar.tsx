
import React, { useState, useEffect, useCallback, useMemo } from "react";
import {
  DndContext,
  DragOverlay,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  addMinutes,
  differenceInMinutes,
  parse,
  setHours,
  setMinutes,
} from "date-fns";
import { Loader2, Plus } from "lucide-react";
import type { Teleconsultation } from "@/types/clinical";
import { postTeleconsultationRescheduleRequestApi } from "@/services/clinicalApi";
import { SupportedCountry, AppointmentType } from "@/types/domain";
import { useAuth } from "@/hooks/auth/useAuth";
import { toast } from "@/components/ui/use-toast";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import TeleconsultationBookingDialog from "./TeleconsultationBookingDialog";
import { useDoctorPatients } from "@/hooks/teleconsultation/useDoctorPatients";
import { useAvailabilityCalendar } from "./hooks/useAvailabilityCalendar";
import WeekNavigation from "./calendar/WeekNavigation";
import TimeSlotGrid, { type BusyCellLabels } from "./calendar/TimeSlotGrid";
import { useWeeklyCalendarDndSensors } from "./calendar/useWeeklyCalendarDndSensors";
import CalendarLegend from "./calendar/CalendarLegend";
import DoctorSelector from "./calendar/DoctorSelector";
import { buildVisibleCalendarSlots } from "./calendar/visibleHours";
import {
  RESCHEDULE_DRAG_ID,
  RescheduleDragHandle,
  buildCalendarRescheduleDragId,
  parseRescheduleSlotId,
} from "./rescheduleDndShared";
import {
  canRequesterRescheduleAtTime,
  teleconsultationStatusAllowsDoctorCalendarReschedule,
} from "./rescheduleEligibility";
import {
  dispatchTeleconsultationScheduleChanged,
  TELECONSULTATION_SCHEDULE_CHANGED_EVENT,
} from "@/lib/teleconsultationScheduleRefresh";

interface AvailabilityWeeklyCalendarProps {
  doctorId?: string;
  doctorName?: string;
  isManagementMode?: boolean;
  showBankHolidays?: boolean;
  appointmentType?: AppointmentType;
  /** Patient booking a connected doctor: uses anonymous busy-slot API and allows self-service requests. */
  patientBookingMode?: boolean;
  calendarTitle?: string;
  calendarDescription?: string;
  /** On patient calendar, red cells show Teleconsultation vs In-person (no names). */
  showPatientBusyKind?: boolean;
  /** After a patient self-booking request is submitted successfully (includes created row when available). */
  onPatientBookingSuccess?: (consultation?: Teleconsultation) => void;
  /** Patient picks tele vs in-person inside the booking dialog (unified calendar). */
  allowPatientChooseAppointmentType?: boolean;
  /** Patient self-booking guard when they already have an upcoming consultation. */
  patientSelfBookingDisabled?: boolean;
  patientSelfBookingDisabledMessage?: string;
  /** Opens the video workspace from a booked teleconsultation block. */
  onJoinTeleconsultation?: (consultation: Teleconsultation) => void;
}

const AvailabilityWeeklyCalendar = ({
  doctorId,
  doctorName = "your",
  isManagementMode = false,
  showBankHolidays = true,
  appointmentType = "teleconsultation",
  patientBookingMode = false,
  calendarTitle,
  calendarDescription,
  showPatientBusyKind = false,
  onPatientBookingSuccess,
  allowPatientChooseAppointmentType = false,
  patientSelfBookingDisabled = false,
  patientSelfBookingDisabledMessage =
    "You already have an upcoming consultation. Open My Consultations to cancel it, or wait until it has finished before requesting another.",
  onJoinTeleconsultation,
}: AvailabilityWeeklyCalendarProps) => {
  const { profile, userRole } = useAuth();
  /** Prefer profile role; fall back to Recoil userRole (some sessions populate one but not the other). */
  const accountRole = (profile?.role || userRole || "").toLowerCase();
  const [selectedCountry] = useState<SupportedCountry>("Luxembourg");

  const [isBookingDialogOpen, setIsBookingDialogOpen] = useState(false);
  const [selectedDate, setSelectedDate] = useState<Date | undefined>();
  const [selectedTime, setSelectedTime] = useState<string | undefined>();
  /** After a successful patient booking, offer drag-to-reschedule on this calendar. */
  const [calendarRescheduleTarget, setCalendarRescheduleTarget] =
    useState<Teleconsultation | null>(null);
  const [rescheduleSubmitting, setRescheduleSubmitting] = useState(false);
  const [pendingRescheduleIds, setPendingRescheduleIds] = useState<string[]>([]);
  /** Follows pointer above scroll containers (nested ScrollArea clips transformed drag nodes). */
  const [scheduleDragOverlay, setScheduleDragOverlay] = useState<
    | { kind: "consultation"; consultation: Teleconsultation }
    | { kind: "reschedule-handle" }
    | null
  >(null);

  const calendarBusySlotMerge = useMemo(
    () =>
      patientBookingMode && profile?.id
        ? { patientMergeUserId: profile.id }
        : undefined,
    [patientBookingMode, profile?.id],
  );

  const {
    currentWeek,
    isLoading,
    weekDays,
    doctorAvailability,
    selectedDoctorId,
    doctors,
    setSelectedDoctorId,
    previousWeek,
    nextWeek,
    resetToCurrentWeek,
    getDayAvailability,
    isBankHoliday,
    isTimeSlotAvailable,
    getTeleconsultationAtTime,
    fetchDoctors,
    refreshTeleconsultations,
  } = useAvailabilityCalendar(
    doctorId,
    selectedCountry,
    showBankHolidays,
    appointmentType,
    patientBookingMode,
    calendarBusySlotMerge,
  );

  const visibleSlots = useMemo(
    () => buildVisibleCalendarSlots(doctorAvailability),
    [doctorAvailability],
  );

  const busyCellLabels = useMemo<BusyCellLabels | undefined>(() => {
    if (patientBookingMode && profile?.id) {
      const name =
        doctors.find((d) => d.id === (selectedDoctorId || doctorId))?.name ??
        (doctorName && doctorName !== "your" ? doctorName : undefined);
      return {
        role: "patient",
        viewerPatientId: profile.id,
        doctorNameFallback: name,
      };
    }
    if (!patientBookingMode && (accountRole === "doctor" || accountRole === "pharmacist")) {
      return { role: "doctor" };
    }
    return undefined;
  }, [
    patientBookingMode,
    profile?.id,
    accountRole,
    doctors,
    selectedDoctorId,
    doctorId,
    doctorName,
  ]);

  const { patients } = useDoctorPatients(
    patientBookingMode ? undefined : selectedDoctorId,
  );

  useEffect(() => {
    if (!isManagementMode) return;
    fetchDoctors();
  }, [isManagementMode]);

  useEffect(() => {
    const onScheduleChanged = (ev: Event) => {
      const ce = ev as CustomEvent<{ teleconsultationId?: string }>;
      const id = typeof ce.detail?.teleconsultationId === "string"
        ? ce.detail.teleconsultationId.trim()
        : "";
      if (id) {
        setPendingRescheduleIds((prev) => prev.filter((x) => x !== id));
      } else {
        setPendingRescheduleIds([]);
      }
      void refreshTeleconsultations();
      window.setTimeout(() => void refreshTeleconsultations(), 700);
    };
    window.addEventListener(TELECONSULTATION_SCHEDULE_CHANGED_EVENT, onScheduleChanged);
    return () =>
      window.removeEventListener(TELECONSULTATION_SCHEDULE_CHANGED_EVENT, onScheduleChanged);
  }, [refreshTeleconsultations]);

  useEffect(() => {
    const did = selectedDoctorId || doctorId;
    if (!calendarRescheduleTarget || !did) return;
    if (calendarRescheduleTarget.doctor_id !== did) {
      setCalendarRescheduleTarget(null);
    }
  }, [calendarRescheduleTarget, selectedDoctorId, doctorId]);

  const handleTimeSlotClick = (day: Date, hour: number, minute: number) => {
    if (patientBookingMode && patientSelfBookingDisabled) {
      toast({
        variant: "destructive",
        title: "Another consultation is already scheduled",
        description: patientSelfBookingDisabledMessage,
      });
      return;
    }
    if (
      isTimeSlotAvailable(day, hour, minute) &&
      !getTeleconsultationAtTime(day, hour, minute)
    ) {
      setSelectedDate(day);
      setSelectedTime(
        `${hour.toString().padStart(2, "0")}:${minute.toString().padStart(2, "0")}`,
      );
      setIsBookingDialogOpen(true);
    }
  };

  const selectedDoctorDisplayName = patientBookingMode
    ? doctors.find((d) => d.id === (selectedDoctorId || doctorId))?.name ??
      (doctorName && doctorName !== "your" ? doctorName : undefined)
    : undefined;

  const handleNewAppointment = () => {
    setSelectedDate(undefined);
    setSelectedTime(undefined);
    setIsBookingDialogOpen(true);
  };

  const handleBookingCreated = (consultation?: Teleconsultation) => {
    dispatchTeleconsultationScheduleChanged(consultation?.id);
    void refreshTeleconsultations();
    setTimeout(() => {
      void refreshTeleconsultations();
    }, 800);
    if (patientBookingMode && consultation) {
      setCalendarRescheduleTarget(consultation);
    }
    onPatientBookingSuccess?.(consultation);
  };

  const patientRescheduleSensors = useWeeklyCalendarDndSensors();
  const doctorRescheduleSensors = useWeeklyCalendarDndSensors();

  /** Doctor + pharmacist both use the staff weekly calendar with draggable busy blocks. */
  const isDoctorCalendarRescheduleEnabled =
    !patientBookingMode &&
    (accountRole === "doctor" || accountRole === "pharmacist");

  const rescheduleCutoffOk = useMemo(() => {
    if (!calendarRescheduleTarget) return false;
    return canRequesterRescheduleAtTime({
      requesterRole: "patient",
      startsAt: new Date(calendarRescheduleTarget.start_time),
      endsAt: new Date(calendarRescheduleTarget.end_time),
    });
  }, [calendarRescheduleTarget]);

  const buildRescheduleSlotId = useCallback((day: Date, hour: number, minute: number) => {
    const y = day.getFullYear();
    const mo = String(day.getMonth() + 1).padStart(2, "0");
    const da = String(day.getDate()).padStart(2, "0");
    return `reschedule-slot-${y}-${mo}-${da}-${hour}-${minute}`;
  }, []);

  const isRescheduleDroppableSlot = useCallback(
    (day: Date, hour: number, minute: number) => {
      if (!calendarRescheduleTarget && !isDoctorCalendarRescheduleEnabled) return false;
      const holiday = isBankHoliday(day);
      const available = isTimeSlotAvailable(day, hour, minute);
      const occ = getTeleconsultationAtTime(day, hour, minute);
      const busyOther =
        occ && (!calendarRescheduleTarget || occ.id !== calendarRescheduleTarget.id);
      const cellHourStart = setMinutes(setHours(new Date(day), hour), minute);
      const notFuture = cellHourStart.getTime() <= Date.now();
      return available && !holiday && !busyOther && !notFuture;
    },
    [
      calendarRescheduleTarget,
      getTeleconsultationAtTime,
      isBankHoliday,
      isDoctorCalendarRescheduleEnabled,
      isTimeSlotAvailable,
    ],
  );

  const isCalendarBusyDraggable = useCallback(
    (consultation: Teleconsultation) => {
      if (!isDoctorCalendarRescheduleEnabled) return false;
      if (String(consultation.attribution_status ?? "attributed") !== "attributed") return false;
      if (
        !teleconsultationStatusAllowsDoctorCalendarReschedule(
          consultation.status,
          new Date(consultation.end_time),
        )
      ) {
        return false;
      }
      return canRequesterRescheduleAtTime({
        requesterRole: "doctor",
        startsAt: new Date(consultation.start_time),
        endsAt: new Date(consultation.end_time),
      });
    },
    [isDoctorCalendarRescheduleEnabled],
  );

  const doctorCalendarRescheduleDnd = useMemo(
    () =>
      isDoctorCalendarRescheduleEnabled
        ? {
            buildSlotId: buildRescheduleSlotId,
            isDroppableSlot: isRescheduleDroppableSlot,
            buildDragId: (consultation: Teleconsultation) =>
              buildCalendarRescheduleDragId(consultation.id),
            isBusyDraggable: isCalendarBusyDraggable,
          }
        : undefined,
    [
      buildRescheduleSlotId,
      isCalendarBusyDraggable,
      isDoctorCalendarRescheduleEnabled,
      isRescheduleDroppableSlot,
    ],
  );

  const handleRescheduleDragEnd = async (event: DragEndEvent) => {
    const draggedConsultation =
      event.active.data.current?.teleconsultation as Teleconsultation | undefined;
    const c = draggedConsultation ?? calendarRescheduleTarget;
    if (!c || rescheduleSubmitting) return;
    const { active, over } = event;
    if (!draggedConsultation && active.id !== RESCHEDULE_DRAG_ID) return;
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
      new Date(c.end_time),
      new Date(c.start_time),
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
    if (newStart.getTime() === new Date(c.start_time).getTime()) {
      toast({
        title: "Same time",
        description: "Choose a different hour to request a change.",
      });
      return;
    }

    setRescheduleSubmitting(true);
    try {
      await postTeleconsultationRescheduleRequestApi(c.id, {
        requested_start_time: newStart.toISOString(),
        requested_end_time: newEnd.toISOString(),
      });
      setPendingRescheduleIds((prev) => (prev.includes(c.id) ? prev : [...prev, c.id]));
      toast({
        title: "Request sent",
        description:
          draggedConsultation
            ? "Your patient will be notified to approve or decline the new time. The booking stays at the current slot until approved."
            : "Your doctor will be notified to approve or decline the new time. The booking stays at the current slot until approved.",
      });
      await refreshTeleconsultations();
      setTimeout(() => {
        void refreshTeleconsultations();
      }, 800);
      if (!draggedConsultation) {
        setCalendarRescheduleTarget(null);
      }
    } catch (e) {
      toast({
        variant: "destructive",
        title: "Could not request reschedule",
        description: e instanceof Error ? e.message : "Try again.",
      });
    } finally {
      setRescheduleSubmitting(false);
    }
  };

  const onScheduleDragStart = (event: DragStartEvent) => {
    const tc = event.active.data.current?.teleconsultation as Teleconsultation | undefined;
    if (tc) {
      setScheduleDragOverlay({ kind: "consultation", consultation: tc });
      return;
    }
    if (event.active.id === RESCHEDULE_DRAG_ID) {
      setScheduleDragOverlay({ kind: "reschedule-handle" });
      return;
    }
    setScheduleDragOverlay(null);
  };

  const onScheduleDragEnd = (event: DragEndEvent) => {
    void handleRescheduleDragEnd(event).finally(() => {
      setScheduleDragOverlay(null);
    });
  };

  const onScheduleDragCancel = () => {
    setScheduleDragOverlay(null);
  };

  const scheduleDragOverlayNode =
    scheduleDragOverlay?.kind === "consultation" ? (
      <div className="pointer-events-none max-w-[240px] rounded-md border bg-red-200/95 p-2 text-xs text-foreground shadow-lg">
        <div className="font-semibold">Moving visit</div>
        <div className="truncate text-muted-foreground">
          {scheduleDragOverlay.consultation.patient?.full_name?.trim() || "Patient"}
        </div>
      </div>
    ) : scheduleDragOverlay?.kind === "reschedule-handle" && calendarRescheduleTarget ? (
      <div className="pointer-events-none max-w-[280px] rounded-md border border-dashed border-primary bg-primary/10 p-3 text-left text-sm text-foreground shadow-lg">
        Drop on a free green slot to propose a new time.
      </div>
    ) : scheduleDragOverlay?.kind === "reschedule-handle" ? (
      <div className="pointer-events-none rounded-md border border-dashed border-primary bg-primary/10 px-3 py-2 text-sm shadow-lg">
        Reschedule
      </div>
    ) : null;

  const showBookingControls =
    profile?.role === "doctor" ||
    profile?.role === "pharmacist" ||
    isManagementMode ||
    patientBookingMode;

  const getNewButtonText = () => {
    return appointmentType === "teleconsultation"
      ? "New Teleconsultation"
      : "New In-Person Appointment";
  };

  const getBookingAppointmentType = (): "teleconsultation" | "in-person" => {
    if (allowPatientChooseAppointmentType) return "teleconsultation";
    return appointmentType === "both"
      ? "teleconsultation"
      : appointmentType === "teleconsultation" || appointmentType === "in-person"
        ? appointmentType
        : "teleconsultation";
  };

  const defaultTitle = "Weekly Availability Calendar";
  const defaultDescription = `View ${doctorName} schedule including available time slots and booked ${
    appointmentType === "teleconsultation"
      ? "teleconsultations"
      : appointmentType === "in-person"
        ? "appointments"
        : "consultations"
  }`;

  return (
    <Card className="shadow-md">
      <CardHeader>
        <div className="flex justify-between items-center">
          <div>
            <CardTitle>{calendarTitle ?? defaultTitle}</CardTitle>
            <CardDescription className="mb-8">
              {calendarDescription ?? defaultDescription}
            </CardDescription>
            {patientBookingMode && patientSelfBookingDisabled && (
              <Alert variant="destructive" className="mb-4 text-left">
                <AlertTitle>Already active with this doctor</AlertTitle>
                <AlertDescription>{patientSelfBookingDisabledMessage}</AlertDescription>
              </Alert>
            )}
          </div>
        </div>

        <div className="flex flex-wrap justify-between gap-3 mt-4">
          <div className="flex flex-wrap gap-3">
            <WeekNavigation
              currentWeek={currentWeek}
              onPreviousWeek={previousWeek}
              onNextWeek={nextWeek}
              onCurrentWeek={resetToCurrentWeek}
            />

            {isManagementMode && (
              <DoctorSelector
                doctors={doctors}
                selectedDoctorId={selectedDoctorId}
                onDoctorChange={setSelectedDoctorId}
              />
            )}
          </div>

          {showBookingControls && patientBookingMode && (
            <Button
              onClick={handleNewAppointment}
              className="flex items-center gap-1"
              type="button"
              disabled={patientSelfBookingDisabled}
              title={
                patientSelfBookingDisabled
                  ? patientSelfBookingDisabledMessage
                  : undefined
              }
            >
              <Plus className="h-4 w-4" /> Request consultation
            </Button>
          )}

          {showBookingControls && !patientBookingMode && (
            <Button onClick={handleNewAppointment} className="flex items-center gap-1" type="button">
              <Plus className="h-4 w-4" /> {getNewButtonText()}
            </Button>
          )}
        </div>

        <CalendarLegend />
      </CardHeader>

      <CardContent>
        {patientBookingMode && calendarRescheduleTarget && (
          <Alert className="mb-4 border-primary/40 bg-primary/5 text-left">
            <AlertTitle className="text-foreground">Change the time you just requested</AlertTitle>
            <AlertDescription className="flex flex-col gap-3 text-muted-foreground">
              <span>
                Drag the block below onto another free hour. Same visit length; your doctor must
                approve the new slot.
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-fit"
                onClick={() => setCalendarRescheduleTarget(null)}
              >
                Dismiss
              </Button>
            </AlertDescription>
          </Alert>
        )}
        {isLoading ? (
          <div className="flex justify-center items-center p-10">
            <Loader2 className="h-10 w-10 animate-spin text-primary" />
            <span className="ml-2">Loading calendar data...</span>
          </div>
        ) : patientBookingMode && calendarRescheduleTarget ? (
          <DndContext
            sensors={patientRescheduleSensors}
            onDragStart={onScheduleDragStart}
            onDragEnd={onScheduleDragEnd}
            onDragCancel={onScheduleDragCancel}
          >
            <div className="space-y-3">
              {!rescheduleCutoffOk && (
                <Alert variant="destructive">
                  <AlertTitle>Too soon to reschedule online</AlertTitle>
                  <AlertDescription>
                    Requests must be at least 60 minutes before the current start time.
                  </AlertDescription>
                </Alert>
              )}
              <RescheduleDragHandle
                disabled={!rescheduleCutoffOk || rescheduleSubmitting}
                requesterRole="patient"
              />
              {rescheduleSubmitting && (
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                  Sending reschedule request…
                </div>
              )}
              <TimeSlotGrid
                weekDays={weekDays}
                slots={visibleSlots}
                getDayAvailability={getDayAvailability}
                isTimeSlotAvailable={isTimeSlotAvailable}
                getTeleconsultationAtTime={getTeleconsultationAtTime}
                isBankHoliday={isBankHoliday}
                onTimeSlotClick={handleTimeSlotClick}
                showBookingControls={showBookingControls}
                busyCellLabels={busyCellLabels}
                busyDisplay={showPatientBusyKind ? "patient-kind" : "default"}
                enforceMinimumBookingLead
                onJoinTeleconsultation={onJoinTeleconsultation}
                pendingRescheduleIds={new Set(pendingRescheduleIds)}
                rescheduleDnd={{
                  buildSlotId: buildRescheduleSlotId,
                  isDroppableSlot: isRescheduleDroppableSlot,
                }}
              />
            </div>
            <DragOverlay dropAnimation={null} zIndex={200}>
              {scheduleDragOverlayNode}
            </DragOverlay>
          </DndContext>
        ) : doctorCalendarRescheduleDnd ? (
          <DndContext
            sensors={doctorRescheduleSensors}
            onDragStart={onScheduleDragStart}
            onDragEnd={onScheduleDragEnd}
            onDragCancel={onScheduleDragCancel}
          >
            <TimeSlotGrid
              weekDays={weekDays}
              slots={visibleSlots}
              getDayAvailability={getDayAvailability}
              isTimeSlotAvailable={isTimeSlotAvailable}
              getTeleconsultationAtTime={getTeleconsultationAtTime}
              isBankHoliday={isBankHoliday}
              onTimeSlotClick={handleTimeSlotClick}
              showBookingControls={showBookingControls}
              busyCellLabels={busyCellLabels}
              busyDisplay={showPatientBusyKind ? "patient-kind" : "default"}
              enforceMinimumBookingLead
              onJoinTeleconsultation={onJoinTeleconsultation}
              pendingRescheduleIds={new Set(pendingRescheduleIds)}
              rescheduleDnd={doctorCalendarRescheduleDnd}
            />
            <DragOverlay dropAnimation={null} zIndex={200}>
              {scheduleDragOverlayNode}
            </DragOverlay>
          </DndContext>
        ) : (
          <TimeSlotGrid
            weekDays={weekDays}
            slots={visibleSlots}
            getDayAvailability={getDayAvailability}
            isTimeSlotAvailable={isTimeSlotAvailable}
            getTeleconsultationAtTime={getTeleconsultationAtTime}
            isBankHoliday={isBankHoliday}
            onTimeSlotClick={handleTimeSlotClick}
            showBookingControls={showBookingControls}
            busyCellLabels={busyCellLabels}
            busyDisplay={showPatientBusyKind ? "patient-kind" : "default"}
            enforceMinimumBookingLead
            onJoinTeleconsultation={onJoinTeleconsultation}
            pendingRescheduleIds={new Set(pendingRescheduleIds)}
          />
        )}
      </CardContent>

      {isBookingDialogOpen && (
        <TeleconsultationBookingDialog
          isOpen={isBookingDialogOpen}
          onClose={() => setIsBookingDialogOpen(false)}
          selectedDate={selectedDate}
          selectedTime={selectedTime}
          doctorId={selectedDoctorId || profile?.id || ""}
          doctorDisplayName={selectedDoctorDisplayName}
          patients={patients}
          onBookingCreated={handleBookingCreated}
          appointmentType={getBookingAppointmentType()}
          isPatientSelfBooking={patientBookingMode}
          allowPatientChooseAppointmentType={allowPatientChooseAppointmentType}
        />
      )}
    </Card>
  );
};

export default AvailabilityWeeklyCalendar;
