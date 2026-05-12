import { useState, useEffect, useMemo } from "react";
import { setMinutes, setHours, addMinutes } from "date-fns";
import { toast } from "@/components/ui/use-toast";
import {
  createPatientConsultationBookingApi,
  createTeleconsultationApi,
} from "@/services/clinicalApi";
import { useAuth } from "@/hooks/auth/useAuth";
import type { Teleconsultation } from "@/types/clinical";
import { isBookingCellStillOpen } from "../calendar/bookingCellWindow";

export const REMINDER_OPTIONS = [
  { value: "none", label: "Don't remind me" },
  { value: "at_time", label: "At time of event" },
  { value: "5min", label: "5 minutes before" },
  { value: "15min", label: "15 minutes before" },
  { value: "30min", label: "30 minutes before" },
  { value: "1hour", label: "1 hour before" },
  { value: "2hours", label: "2 hours before" },
  { value: "12hours", label: "12 hours before" },
  { value: "1day", label: "1 day before" },
  { value: "1week", label: "1 week before" },
];

export const generateTimeOptions = () => {
  const times = [];
  for (let hour = 0; hour < 24; hour++) {
    for (let minute = 0; minute < 60; minute += 15) {
      const formattedHour = hour.toString().padStart(2, "0");
      const formattedMinute = minute.toString().padStart(2, "0");
      times.push(`${formattedHour}:${formattedMinute}`);
    }
  }
  return times;
};

export const TIME_OPTIONS = generateTimeOptions();

interface UseBookingDialogProps {
  isOpen: boolean;
  onClose: () => void;
  selectedDate?: Date;
  selectedTime?: string;
  doctorId: string;
  /** Shown in the success toast when the patient sends a booking request. */
  doctorDisplayName?: string;
  patients?: Array<{ id: string; name: string; email?: string }>;
  /** Receives the created consultation for patient self-booking when available. */
  onBookingCreated?: (consultation?: Teleconsultation) => void;
  appointmentType?: "teleconsultation" | "in-person";
  isPatientSelfBooking?: boolean;
  allowPatientChooseAppointmentType?: boolean;
}

export const useBookingDialog = ({
  isOpen,
  onClose,
  selectedDate,
  selectedTime,
  doctorId,
  doctorDisplayName,
  patients = [],
  onBookingCreated,
  appointmentType = "teleconsultation",
  isPatientSelfBooking = false,
  allowPatientChooseAppointmentType = false,
}: UseBookingDialogProps) => {
  const { profile } = useAuth();
  const [title, setTitle] = useState<string>("");
  const [date, setDate] = useState<Date | undefined>(selectedDate);
  const [time, setTime] = useState<string | undefined>(selectedTime);
  const [patientId, setPatientId] = useState<string>("");
  const [reason, setReason] = useState<string>("");
  const [duration, setDuration] = useState<number>(30);
  const [reminder, setReminder] = useState<string>("none");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [activeTab, setActiveTab] = useState("details");
  const [patientAppointmentKind, setPatientAppointmentKind] = useState<
    "teleconsultation" | "in-person"
  >(appointmentType === "in-person" ? "in-person" : "teleconsultation");

  useEffect(() => {
    if (!isOpen) return;
    setPatientAppointmentKind(appointmentType === "in-person" ? "in-person" : "teleconsultation");
  }, [isOpen, appointmentType]);

  useEffect(() => {
    if (selectedDate) {
      setDate(selectedDate);
    }
    if (selectedTime) {
      setTime(selectedTime);
    }
    if (isPatientSelfBooking && profile?.id) {
      setPatientId(profile.id);
    } else if (patients.length > 0 && !patientId) {
      setPatientId(patients[0].id);
    }
  }, [selectedDate, selectedTime, patients, patientId, isPatientSelfBooking, profile?.id]);

  const effectiveAppointmentType = useMemo(() => {
    if (isPatientSelfBooking && allowPatientChooseAppointmentType) {
      return patientAppointmentKind;
    }
    return appointmentType;
  }, [
    isPatientSelfBooking,
    allowPatientChooseAppointmentType,
    patientAppointmentKind,
    appointmentType,
  ]);

  const handleTabChange = (value: string) => {
    setActiveTab(value);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    try {
      if (!title || !date || !time || !reason) {
        toast({
          variant: "destructive",
          title: "Missing information",
          description: "Please fill in all required fields.",
        });
        return;
      }
      if (!isPatientSelfBooking && !patientId) {
        toast({
          variant: "destructive",
          title: "Missing information",
          description: "Please fill in all required fields.",
        });
        return;
      }

      setIsSubmitting(true);

      const [hours, minutes] = time.split(":").map(Number);
      const startDateTime = setMinutes(setHours(date, hours), minutes);
      const endDateTime = addMinutes(startDateTime, duration);
      if (!isBookingCellStillOpen(startDateTime)) {
        toast({
          variant: "destructive",
          title: "Time passed",
          description: "Choose a time cell that has not already ended.",
        });
        setIsSubmitting(false);
        return;
      }

      const reminderLabel =
        REMINDER_OPTIONS.find((o) => o.value === reminder)?.label ?? reminder;

      if (isPatientSelfBooking) {
        if (!profile?.id) {
          toast({
            variant: "destructive",
            title: "Not signed in",
            description: "Please sign in again to request a consultation.",
          });
          setIsSubmitting(false);
          return;
        }
        const booked = await createPatientConsultationBookingApi({
          doctor_id: doctorId,
          start_time: startDateTime.toISOString(),
          end_time: endDateTime.toISOString(),
          appointment_type: effectiveAppointmentType,
          title,
          reason,
          duration_minutes: duration,
          reminder,
        });
        const docLabel =
          doctorDisplayName && doctorDisplayName.trim().length > 0
            ? doctorDisplayName.trim()
            : null;
        toast({
          title: "Request sent",
          description: docLabel
            ? `Your booking request was sent to ${docLabel}. They will confirm or decline soon.`
            : "Your consultation request is pending confirmation by the practice.",
        });
        onBookingCreated?.(booked);
      } else {
        const reasonText =
          `[appointment:${appointmentType}] ${title}\n\n${reason}\n\n— ${duration} min · reminder: ${reminderLabel}`;

        const created = await createTeleconsultationApi({
          patient_id: patientId,
          start_time: startDateTime.toISOString(),
          end_time: endDateTime.toISOString(),
          status: "confirmed",
          reason: reasonText,
          room_id: null,
          ...(profile?.role === "pharmacist" && doctorId ? { doctor_id: doctorId } : {}),
        });

        toast({
          title: "Appointment created",
          description: `Your ${appointmentType} appointment has been successfully scheduled.`,
        });
        onBookingCreated?.(created);
      }

      onClose();
    } catch (error) {
      console.error("Error creating teleconsultation:", error);
      const msg = error instanceof Error ? error.message.trim() : "";
      const slotConflict =
        /no longer available|time slot|slot.*unavailable|overlap|409/i.test(
          msg,
        );
      const bookingLimit =
        /already have an upcoming|one upcoming consultation at a time/i.test(
          msg,
        );
      toast({
        variant: "destructive",
        title: bookingLimit
          ? "Another consultation is already scheduled"
          : slotConflict
            ? "That time is no longer available"
            : "Failed to create appointment",
        description:
          msg.length > 0
            ? msg
            : "There was an error scheduling your appointment. Please try again.",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const getAppointmentTypeTitle = () => {
    if (isPatientSelfBooking && allowPatientChooseAppointmentType) {
      return "Request consultation";
    }
    if (isPatientSelfBooking) {
      return effectiveAppointmentType === "teleconsultation"
        ? "Request a teleconsultation"
        : "Request an in-person visit";
    }
    return appointmentType === "teleconsultation"
      ? "Schedule Teleconsultation"
      : "Schedule In-Person Appointment";
  };

  return {
    title,
    setTitle,
    date,
    setDate,
    time,
    setTime,
    patientId,
    setPatientId,
    reason,
    setReason,
    duration,
    setDuration,
    reminder,
    setReminder,
    isSubmitting,
    activeTab,
    handleTabChange,
    handleSubmit,
    getAppointmentTypeTitle,
    patientAppointmentKind,
    setPatientAppointmentKind,
    effectiveAppointmentType,
  };
};
