
import { useCallback, useState } from "react";
import type { Teleconsultation } from "@/types/clinical";
import type {
  BankHoliday,
  DoctorAvailability,
  SupportedCountry,
  AppointmentType,
} from "@/types/domain";
import {
  fetchDoctorAvailability,
  fetchTeleconsultations,
  fetchBankHolidays,
  type CalendarBusySlotMergeOptions,
} from "./useAvailabilityDataUtils";

export type { CalendarBusySlotMergeOptions };

export const useAvailabilityData = (
  selectedDoctorId?: string,
  selectedCountry: SupportedCountry = "Luxembourg",
  showBankHolidays: boolean = true,
  appointmentType: AppointmentType = "teleconsultation",
  patientCalendarForDoctor = false,
  calendarBusySlotMerge?: CalendarBusySlotMergeOptions,
) => {
  const [isLoading, setIsLoading] = useState(true);
  const [doctorAvailability, setDoctorAvailability] = useState<DoctorAvailability[]>([]);
  const [teleconsultations, setTeleconsultations] = useState<Teleconsultation[]>([]);
  const [bankHolidays, setBankHolidays] = useState<BankHoliday[]>([]);

  const loadCalendarData = useCallback(async () => {
    if (!selectedDoctorId) {
      setDoctorAvailability([]);
      setTeleconsultations([]);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    try {
      const [availabilityData, teleconsultationsData] = await Promise.all([
        fetchDoctorAvailability(selectedDoctorId, appointmentType),
        fetchTeleconsultations(
          selectedDoctorId,
          appointmentType,
          patientCalendarForDoctor,
          calendarBusySlotMerge,
        ).catch((error) => {
          console.error("Error fetching teleconsultations:", error);
          return [] as Teleconsultation[];
        }),
      ]);
      setDoctorAvailability(availabilityData);
      setTeleconsultations(teleconsultationsData);
    } finally {
      setIsLoading(false);
    }
  }, [
    selectedDoctorId,
    appointmentType,
    patientCalendarForDoctor,
    calendarBusySlotMerge?.patientMergeUserId,
    calendarBusySlotMerge?.enrichMaskedConsultation?.id,
  ]);

  const refreshTeleconsultationsOnly = useCallback(async () => {
    if (!selectedDoctorId) {
      setTeleconsultations([]);
      return;
    }
    try {
      const teleconsultationsData = await fetchTeleconsultations(
        selectedDoctorId,
        appointmentType,
        patientCalendarForDoctor,
        calendarBusySlotMerge,
      );
      setTeleconsultations(teleconsultationsData);
    } catch (error) {
      console.error("Error in refreshTeleconsultationsOnly:", error);
      setTeleconsultations([]);
    }
  }, [
    selectedDoctorId,
    appointmentType,
    patientCalendarForDoctor,
    calendarBusySlotMerge?.patientMergeUserId,
    calendarBusySlotMerge?.enrichMaskedConsultation?.id,
  ]);

  const handleFetchBankHolidays = async () => {
    try {
      const bankHolidaysData = await fetchBankHolidays(selectedCountry, showBankHolidays);
      setBankHolidays(bankHolidaysData);
    } catch (error) {
      console.error("Error in handleFetchBankHolidays:", error);
      setBankHolidays([]);
    }
  };

  return {
    isLoading,
    doctorAvailability,
    teleconsultations,
    bankHolidays,
    loadCalendarData,
    refreshTeleconsultationsOnly,
    fetchBankHolidays: handleFetchBankHolidays,
  };
};
