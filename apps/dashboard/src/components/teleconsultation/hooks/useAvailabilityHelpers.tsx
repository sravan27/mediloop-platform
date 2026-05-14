
import { format } from "date-fns";
import type { Teleconsultation } from "@/types/clinical";
import type {
  BankHoliday,
  DoctorAvailability,
  AppointmentType,
} from "@/types/domain";

export const useAvailabilityHelpers = (
  doctorAvailability: DoctorAvailability[],
  teleconsultations: Teleconsultation[],
  bankHolidays: BankHoliday[],
  appointmentType: AppointmentType | string = 'teleconsultation'
) => {
  const parseTimeToMinutes = (time: string | undefined) => {
    if (!time) return null;
    const [hhRaw, mmRaw = "0"] = time.split(":");
    const hh = Number.parseInt(hhRaw ?? "", 10);
    const mm = Number.parseInt(mmRaw ?? "0", 10);
    if (!Number.isFinite(hh) || !Number.isFinite(mm)) return null;
    return hh * 60 + mm;
  };

  const slotAllowsCellStart = (
    slot: { startTime: string; endTime: string },
    hour: number,
    minute = 0,
  ) => {
    const startMinutes = parseTimeToMinutes(slot.startTime);
    const endMinutes = parseTimeToMinutes(slot.endTime);
    if (startMinutes == null || endMinutes == null || endMinutes <= startMinutes) {
      return false;
    }
    const cellStartMinutes = hour * 60 + minute;
    return startMinutes <= cellStartMinutes && cellStartMinutes < endMinutes;
  };

  // Get the availability for a specific day
  const getDayAvailability = (dayOfWeek: number) => {
    return doctorAvailability.find(day => {
      const isDayMatching = day.day_of_week === dayOfWeek && day.is_available;

      if (appointmentType === "both") {
        return isDayMatching &&
          (!day.appointment_type ||
            day.appointment_type === "both" ||
            day.appointment_type === "in-person" ||
            day.appointment_type === "teleconsultation");
      }
      if (appointmentType === "teleconsultation") {
        return isDayMatching &&
          (!day.appointment_type ||
            day.appointment_type === "teleconsultation" ||
            day.appointment_type === "both");
      }
      if (appointmentType === "in-person") {
        return isDayMatching &&
          (!day.appointment_type ||
            day.appointment_type === "in-person" ||
            day.appointment_type === "both");
      }

      return isDayMatching;
    });
  };
  
  // Check if a date is a bank holiday
  const isBankHoliday = (date: Date): BankHoliday | undefined => {
    const formattedDate = format(date, 'yyyy-MM-dd');
    return bankHolidays.find(holiday => {
      const holidayDate = format(new Date(holiday.holiday_date), 'yyyy-MM-dd');
      return holidayDate === formattedDate;
    });
  };
  
  // Check if a 15-minute cell start is inside availability for a specific day
  const isTimeSlotAvailable = (day: Date, hour: number, minute = 0) => {
    const dayOfWeek = day.getDay();

    if (appointmentType === "both") {
      const candidates = doctorAvailability.filter(
        (d) =>
          d.day_of_week === dayOfWeek &&
          d.is_available &&
          d.time_slots &&
          d.time_slots.length > 0 &&
          (!d.appointment_type ||
            d.appointment_type === "both" ||
            d.appointment_type === "in-person" ||
            d.appointment_type === "teleconsultation"),
      );
      if (candidates.length === 0) return false;
      return candidates.some((av) =>
        av.time_slots!.some((slot) => slotAllowsCellStart(slot, hour, minute))
      );
    }

    const availability = getDayAvailability(dayOfWeek);

    if (
      !availability ||
      !availability.is_available ||
      !availability.time_slots ||
      availability.time_slots.length === 0
    ) {
      return false;
    }

    return availability.time_slots.some((slot) => slotAllowsCellStart(slot, hour, minute));
  };

  // Check if a 15-minute cell overlaps a teleconsultation
  const getTeleconsultationAtTime = (day: Date, hour: number, minute = 0) => {
    const dayStr = format(day, 'yyyy-MM-dd');
    
    return teleconsultations.find(consultation => {
      const consultationDate = format(new Date(consultation.start_time), 'yyyy-MM-dd');
      if (consultationDate !== dayStr) return false;
      
      const start = new Date(consultation.start_time);
      const end = new Date(consultation.end_time);
      const consultationStart = start.getHours() * 60 + start.getMinutes();
      const endSameDay = format(end, "yyyy-MM-dd") === dayStr;
      const consultationEnd = endSameDay
        ? end.getHours() * 60 + end.getMinutes()
        : 24 * 60;
      const cellStart = hour * 60 + minute;
      const cellEnd = cellStart + 15;

      return consultationStart < cellEnd && consultationEnd > cellStart;
    });
  };

  return {
    getDayAvailability,
    isBankHoliday,
    isTimeSlotAvailable,
    getTeleconsultationAtTime
  };
};
