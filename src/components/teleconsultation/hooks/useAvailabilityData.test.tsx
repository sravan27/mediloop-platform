/* @vitest-environment jsdom */
import { describe, expect, it, vi, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import type { DoctorAvailability } from "@/types/domain";
import type { Teleconsultation } from "@/types/clinical";
import { useAvailabilityData } from "./useAvailabilityData";

vi.mock("./useAvailabilityDataUtils", () => ({
  fetchDoctorAvailability: vi.fn(),
  fetchTeleconsultations: vi.fn(),
  fetchBankHolidays: vi.fn(),
}));

import {
  fetchDoctorAvailability,
  fetchTeleconsultations,
} from "./useAvailabilityDataUtils";

describe("useAvailabilityData", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(fetchDoctorAvailability).mockResolvedValue([] as DoctorAvailability[]);
    vi.mocked(fetchTeleconsultations).mockResolvedValue([] as Teleconsultation[]);
  });

  it("loadCalendarData sets isLoading false and clears rows when no doctor is selected", async () => {
    const { result } = renderHook(() => useAvailabilityData(undefined));

    expect(result.current.isLoading).toBe(true);

    await act(async () => {
      await result.current.loadCalendarData();
    });

    expect(result.current.isLoading).toBe(false);
    expect(result.current.doctorAvailability).toEqual([]);
    expect(result.current.teleconsultations).toEqual([]);
    expect(fetchDoctorAvailability).not.toHaveBeenCalled();
    expect(fetchTeleconsultations).not.toHaveBeenCalled();
  });

  it("loadCalendarData loads availability and teleconsultations together", async () => {
    const av = [{ id: "av1" }] as unknown as DoctorAvailability[];
    const tc = [{ id: "t1" }] as unknown as Teleconsultation[];
    vi.mocked(fetchDoctorAvailability).mockResolvedValue(av);
    vi.mocked(fetchTeleconsultations).mockResolvedValue(tc);

    const { result } = renderHook(() => useAvailabilityData("doc-1"));

    await act(async () => {
      await result.current.loadCalendarData();
    });

    expect(fetchDoctorAvailability).toHaveBeenCalledWith("doc-1", "teleconsultation");
    expect(fetchTeleconsultations).toHaveBeenCalledWith(
      "doc-1",
      "teleconsultation",
      false,
      undefined,
    );
    expect(result.current.doctorAvailability).toEqual(av);
    expect(result.current.teleconsultations).toEqual(tc);
    expect(result.current.isLoading).toBe(false);
  });

  it("refreshTeleconsultationsOnly updates teleconsultations without touching availability", async () => {
    const tc = [{ id: "fresh" }] as unknown as Teleconsultation[];
    vi.mocked(fetchTeleconsultations).mockResolvedValue(tc);

    const { result } = renderHook(() => useAvailabilityData("doc-1"));

    await act(async () => {
      await result.current.refreshTeleconsultationsOnly();
    });

    expect(fetchTeleconsultations).toHaveBeenCalledTimes(1);
    expect(result.current.teleconsultations).toEqual(tc);
    expect(fetchDoctorAvailability).not.toHaveBeenCalled();
  });
});
