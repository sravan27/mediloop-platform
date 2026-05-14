import { toast } from "@/components/ui/use-toast";
import {
  fetchBankHolidaysApi,
  fetchDoctorAvailabilityApi,
  fetchPatientDoctorBusySlotsApi,
  fetchTeleconsultationsApi,
} from "@/services/clinicalApi";
import { appointmentKindFromReason } from "@/components/teleconsultation/consultationReasonDisplay";
import type { Teleconsultation } from "@/types/clinical";
import type {
  BankHoliday,
  DoctorAvailability,
  TimeSlot,
  SupportedCountry,
  AppointmentType,
} from "@/types/domain";
import { isTimeSlot } from "@/types/domain";

/** Optional merge when loading patient-safe busy slots (anonymous) + own row details / doctor reschedule enrichment. */
export type CalendarBusySlotMergeOptions = {
  patientMergeUserId?: string;
  enrichMaskedConsultation?: Teleconsultation;
};

function teleconsultationMatchesAppointmentType(
  t: Teleconsultation,
  appointmentType: AppointmentType,
): boolean {
  if (appointmentType === "both") return true;
  const reason = (t.reason ?? "").trim();
  const m = reason.match(/^\[appointment:(teleconsultation|in-person)\]\s*/i);
  if (m) {
    const tag = m[1]?.toLowerCase();
    if (appointmentType === "teleconsultation") return tag === "teleconsultation";
    if (appointmentType === "in-person") return tag === "in-person";
  }
  if (appointmentType === "teleconsultation") return true;
  return /in.person|in-person/i.test(reason);
}

/**
 * Processes time slots from a doctor availability item
 */
const processTimeSlots = (item: any): TimeSlot[] => {
  let timeSlots: TimeSlot[] = [];
  
  // Set default time slot from start_time and end_time
  if (item.start_time && item.end_time) {
    timeSlots.push({
      startTime: item.start_time,
      endTime: item.end_time
    });
  }
  
  // Process additional time slots if they exist
  if (item.additional_time_slots) {
    try {
      const additionalSlots = typeof item.additional_time_slots === 'string'
        ? JSON.parse(item.additional_time_slots)
        : item.additional_time_slots;
        
      if (Array.isArray(additionalSlots)) {
        additionalSlots.forEach(slot => {
          if (isTimeSlot(slot)) {
            timeSlots.push({
              startTime: slot.startTime,
              endTime: slot.endTime
            });
          }
        });
      }
    } catch (e) {
      console.error('Error parsing additional time slots:', e);
    }
  }
  
  return timeSlots;
};

/**
 * Safely extracts patient or doctor data from a teleconsultation record
 */
const extractEntityData = (entity: any, defaultName: string) => {
  if (!entity) return { id: undefined, full_name: defaultName, email: null };
  
  const entityObj = entity as Record<string, any>;
  
  return {
    id: typeof entityObj === 'object' && 'id' in entityObj ? entityObj.id : undefined,
    full_name: typeof entityObj === 'object' && 
              'full_name' in entityObj &&
              entityObj.full_name !== null
      ? entityObj.full_name 
      : defaultName,
    email: typeof entityObj === 'object' && 
          'email' in entityObj
      ? entityObj.email
      : null
  };
};

/**
 * Fetches doctor availability from the Deno API (Neon).
 */
export const fetchDoctorAvailability = async (
  doctorId: string | undefined,
  appointmentType: AppointmentType = 'teleconsultation'
): Promise<DoctorAvailability[]> => {
  if (!doctorId) {
    return [];
  }
  
  try {
    const data = await fetchDoctorAvailabilityApi(doctorId, appointmentType);

    const processedData = data.map(item => {
      const timeSlots = processTimeSlots(item);
      
      // Create proper DoctorAvailability object to fix type issues
      const availabilityItem: DoctorAvailability = {
        ...item,
        additional_time_slots: typeof item.additional_time_slots === 'object' 
          ? JSON.stringify(item.additional_time_slots) 
          : item.additional_time_slots === null 
            ? null 
            : String(item.additional_time_slots),
        time_slots: timeSlots,
        appointment_type: (item.appointment_type as AppointmentType) || 'both'
      };
      
      return availabilityItem;
    });
    
    return processedData;
  } catch (error) {
    console.error('Error fetching doctor availability:', error);
    toast({
      variant: "destructive",
      title: "Failed to load availability",
      description: "There was an error loading the doctor's availability data."
    });
    return [];
  }
};

/**
 * Fetches teleconsultations for a doctor from the Mediloop API (Neon-backed).
 * Uses the authenticated user's session; rows are limited to what the API returns for that role
 * (doctor: own consultations). `doctorId` must match the signed-in doctor when using the calendar as that doctor.
 */
export const fetchTeleconsultations = async (
  doctorId: string | undefined,
  appointmentType: AppointmentType = "teleconsultation",
  patientCalendarForDoctor = false,
  merge?: CalendarBusySlotMergeOptions,
): Promise<Teleconsultation[]> => {
  if (!doctorId) {
    return [];
  }

  try {
    if (patientCalendarForDoctor) {
      const apt: "teleconsultation" | "in-person" | "both" = appointmentType === "in-person"
        ? "in-person"
        : appointmentType === "both"
        ? "both"
        : "teleconsultation";
      try {
        const busy = await fetchPatientDoctorBusySlotsApi(doctorId, apt);
        const now = new Date().toISOString();
        let masked: Teleconsultation[] = busy.map((slot) => ({
          id: slot.id,
          doctor_id: doctorId,
          patient_id: "",
          start_time: slot.start_time,
          end_time: slot.end_time,
          status: "confirmed" as const,
          reason: "Booked",
          room_id: undefined,
          created_at: now,
          updated_at: now,
          patient: { full_name: "", email: null },
          doctor: { full_name: "", email: null },
          meta: {
            patientCalendarMask: true,
            calendarKind: slot.appointment_kind ?? "teleconsultation",
          },
        }));

        if (merge?.patientMergeUserId) {
          try {
            const mine = await fetchTeleconsultationsApi();
            const mineForDoctor = mine.filter(
              (t) =>
                t.doctor_id === doctorId &&
                (t.status === "pending" ||
                  t.status === "confirmed" ||
                  t.status === "completed") &&
                teleconsultationMatchesAppointmentType(t, appointmentType),
            );
            const byId = new Map(mineForDoctor.map((t) => [t.id, t]));
            masked = masked.map((m) => {
              const full = byId.get(m.id);
              if (full && full.patient_id === merge.patientMergeUserId) {
                const patientData = extractEntityData(full.patient, "Unknown Patient");
                const doctorData = extractEntityData(full.doctor, "Unknown Doctor");
                const slotKind = (m.meta as Record<string, unknown> | undefined)?.calendarKind;
                return {
                  ...full,
                  patient: patientData,
                  doctor: doctorData,
                  meta: {
                    ...(full.meta && typeof full.meta === "object" ? full.meta : {}),
                    calendarKind: slotKind ?? appointmentKindFromReason(full.reason),
                  },
                };
              }
              return m;
            });
          } catch (e) {
            console.warn("[fetchTeleconsultations] patient merge failed", e);
          }
        }

        if (merge?.enrichMaskedConsultation) {
          const c = merge.enrichMaskedConsultation;
          const patientData = extractEntityData(c.patient, "Unknown Patient");
          const doctorData = extractEntityData(c.doctor, "Unknown Doctor");
          masked = masked.map((m) => {
            if (m.id !== c.id) return m;
            const slotKind = (m.meta as Record<string, unknown> | undefined)?.calendarKind;
            return {
              ...c,
              patient: patientData,
              doctor: doctorData,
              meta: {
                ...(c.meta && typeof c.meta === "object" ? c.meta : {}),
                calendarKind: slotKind ?? appointmentKindFromReason(c.reason),
              },
            };
          });
        }

        return masked;
      } catch (error) {
        console.error("Error loading anonymous busy slots:", error);
        toast({
          variant: "destructive",
          title: "Could not load booked slots",
          description:
            "You may need an accepted connection with this doctor in the same practice workspace.",
        });
        return [];
      }
    }

    const data = await fetchTeleconsultationsApi(doctorId);
    // Include pending so incoming requests appear on the weekly grid (same as planning copy: pending + confirmed).
    let rows = data.filter(
      (t) =>
        t.doctor_id === doctorId &&
        (t.status === "pending" ||
          t.status === "confirmed" ||
          t.status === "completed"),
    );

    rows = rows.filter((t) =>
      teleconsultationMatchesAppointmentType(t, appointmentType),
    );

    return rows.map((item) => {
      const patientData = extractEntityData(item.patient, "Unknown Patient");
      const doctorData = extractEntityData(item.doctor, "Unknown Doctor");
      const metaData = item.meta || {};
      return {
        ...item,
        patient: patientData,
        doctor: doctorData,
        meta: metaData,
      };
    });
  } catch (error) {
    console.error("Error fetching teleconsultations:", error);
    return [];
  }
};

/**
 * Fetches bank holidays from the Deno API (Neon `public.bank_holidays`).
 */
export const fetchBankHolidays = async (
  selectedCountry: SupportedCountry = "Luxembourg",
  showBankHolidays: boolean = true
): Promise<BankHoliday[]> => {
  if (!showBankHolidays) {
    return [];
  }
  
  try {
    const rows = await fetchBankHolidaysApi(selectedCountry);
    return rows.map((r) => ({
      id: r.id,
      country: r.country as SupportedCountry,
      holiday_name: r.holiday_name,
      holiday_date: r.holiday_date,
      created_at: r.created_at ?? "",
      updated_at: r.updated_at ?? "",
    }));
  } catch (error) {
    console.error('Error fetching bank holidays:', error);
    toast({
      variant: "destructive",
      title: "Failed to load bank holidays",
      description: "There was an error loading bank holidays."
    });
    return [];
  }
};
