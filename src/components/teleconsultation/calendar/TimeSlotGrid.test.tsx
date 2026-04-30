/* @vitest-environment jsdom */
import React from "react";
import { DndContext } from "@dnd-kit/core";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import TimeSlotGrid, { type BusyCellLabels } from "./TimeSlotGrid";
import type { CalendarSlot } from "./visibleHours";
import type { Teleconsultation } from "@/types/clinical";

const day = new Date("2035-01-01T00:00:00");

const defaultSlots: CalendarSlot[] = [
  { hour: 0, minute: 15, totalMinutes: 15, label: "00:15" },
  { hour: 0, minute: 30, totalMinutes: 30, label: "00:30" },
];

function renderGrid({
  onTimeSlotClick = vi.fn(),
  slots = defaultSlots,
  getTeleconsultationAtTime = () => undefined,
  busyCellLabels,
  rescheduleDnd,
  onJoinTeleconsultation,
}: {
  onTimeSlotClick?: ReturnType<typeof vi.fn>;
  slots?: CalendarSlot[];
  getTeleconsultationAtTime?: (
    day: Date,
    hour: number,
    minute?: number,
  ) => Teleconsultation | undefined;
  busyCellLabels?: BusyCellLabels;
  rescheduleDnd?: {
    buildSlotId: (day: Date, hour: number, minute: number) => string;
    isDroppableSlot: (day: Date, hour: number, minute: number) => boolean;
    buildDragId?: (teleconsultation: Teleconsultation) => string;
    isBusyDraggable?: (teleconsultation: Teleconsultation) => boolean;
  };
  onJoinTeleconsultation?: (teleconsultation: Teleconsultation) => void;
} = {}) {
  const grid = (
    <TimeSlotGrid
      weekDays={[day]}
      slots={slots}
      getDayAvailability={() => undefined}
      isTimeSlotAvailable={() => true}
      getTeleconsultationAtTime={getTeleconsultationAtTime}
      isBankHoliday={() => undefined}
      onTimeSlotClick={onTimeSlotClick}
      showBookingControls
      enforceMinimumBookingLead
      busyCellLabels={busyCellLabels}
      rescheduleDnd={rescheduleDnd}
      onJoinTeleconsultation={onJoinTeleconsultation}
    />
  );

  render(rescheduleDnd ? <DndContext>{grid}</DndContext> : grid);

  return onTimeSlotClick;
}

describe("TimeSlotGrid booking lead behavior", () => {
  beforeAll(() => {
    (globalThis as unknown as { ResizeObserver?: unknown }).ResizeObserver =
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      };
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("allows booking the current 15-minute cell", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2035-01-01T00:35:00"));
    const onTimeSlotClick = renderGrid();

    fireEvent.click(screen.getByLabelText("Time slot 2035-01-01 00:30"));

    expect(onTimeSlotClick).toHaveBeenCalledWith(day, 0, 30);
  });

  it("blocks a 15-minute cell after the cell has ended", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2035-01-01T00:35:00"));
    const onTimeSlotClick = renderGrid();

    fireEvent.click(screen.getByLabelText("Time slot 2035-01-01 00:15"));

    expect(onTimeSlotClick).not.toHaveBeenCalled();
  });

  it("renders one busy block for a multi-cell consultation", () => {
    const consultation: Teleconsultation = {
      id: "tc-45",
      doctor_id: "doctor-1",
      patient_id: "patient-1",
      start_time: "2035-01-01T00:30:00",
      end_time: "2035-01-01T01:15:00",
      reason: "[appointment:teleconsultation] Follow up",
      status: "confirmed",
      created_at: "2035-01-01T00:00:00",
      updated_at: "2035-01-01T00:00:00",
      patient: { full_name: "Jane Patient", email: null },
    };
    const slots: CalendarSlot[] = [
      { hour: 0, minute: 30, totalMinutes: 30, label: "00:30" },
      { hour: 0, minute: 45, totalMinutes: 45, label: "00:45" },
      { hour: 1, minute: 0, totalMinutes: 60, label: "01:00" },
    ];

    renderGrid({
      slots,
      getTeleconsultationAtTime: () => consultation,
      busyCellLabels: { role: "doctor" },
    });

    expect(screen.getAllByTestId("busy-block-tc-45")).toHaveLength(1);
    expect(screen.getAllByText("Teleconsultation")).toHaveLength(1);
    expect(screen.getAllByText("45 min")).toHaveLength(1);
    expect(screen.getAllByText("Jane Patient")).toHaveLength(1);
  });

  it("makes an eligible busy block draggable", () => {
    const consultation: Teleconsultation = {
      id: "tc-drag",
      doctor_id: "doctor-1",
      patient_id: "patient-1",
      start_time: "2035-01-01T00:30:00",
      end_time: "2035-01-01T01:15:00",
      reason: "[appointment:teleconsultation] Follow up",
      status: "confirmed",
      created_at: "2035-01-01T00:00:00",
      updated_at: "2035-01-01T00:00:00",
      patient: { full_name: "Jane Patient", email: null },
    };

    renderGrid({
      slots: [{ hour: 0, minute: 30, totalMinutes: 30, label: "00:30" }],
      getTeleconsultationAtTime: () => consultation,
      busyCellLabels: { role: "doctor" },
      rescheduleDnd: {
        buildSlotId: (_day, hour, minute) => `slot-${hour}-${minute}`,
        isDroppableSlot: () => true,
        buildDragId: (c) => `drag-${c.id}`,
        isBusyDraggable: () => true,
      },
    });

    expect(screen.getByTestId("draggable-busy-block-tc-drag")).not.toBeNull();
  });

  it("renders a join button on an eligible booked teleconsultation", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2035-01-01T00:35:00"));
    const onJoinTeleconsultation = vi.fn();
    const onTimeSlotClick = vi.fn();
    const consultation: Teleconsultation = {
      id: "tc-join",
      doctor_id: "doctor-1",
      patient_id: "patient-1",
      start_time: "2035-01-01T00:30:00",
      end_time: "2035-01-01T01:15:00",
      reason: "[appointment:teleconsultation] Follow up",
      status: "confirmed",
      created_at: "2035-01-01T00:00:00",
      updated_at: "2035-01-01T00:00:00",
      patient: { full_name: "Jane Patient", email: null },
    };

    renderGrid({
      onTimeSlotClick,
      slots: [{ hour: 0, minute: 30, totalMinutes: 30, label: "00:30" }],
      getTeleconsultationAtTime: () => consultation,
      busyCellLabels: { role: "doctor" },
      onJoinTeleconsultation,
    });

    fireEvent.click(screen.getByRole("button", { name: "Join" }));

    expect(onJoinTeleconsultation).toHaveBeenCalledWith(consultation);
    expect(onTimeSlotClick).not.toHaveBeenCalled();
  });

  it("joins the exact teleconsultation from a draggable busy block", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2035-01-01T00:35:00"));
    const onJoinTeleconsultation = vi.fn();
    const consultation: Teleconsultation = {
      id: "tc-draggable-join",
      doctor_id: "doctor-1",
      patient_id: "patient-1",
      start_time: "2035-01-01T00:30:00",
      end_time: "2035-01-01T01:15:00",
      reason: "[appointment:teleconsultation] Follow up",
      status: "confirmed",
      created_at: "2035-01-01T00:00:00",
      updated_at: "2035-01-01T00:00:00",
      patient: { full_name: "Jane Patient", email: null },
    };

    renderGrid({
      slots: [{ hour: 0, minute: 30, totalMinutes: 30, label: "00:30" }],
      getTeleconsultationAtTime: () => consultation,
      busyCellLabels: { role: "doctor" },
      onJoinTeleconsultation,
      rescheduleDnd: {
        buildSlotId: (_day, hour, minute) => `slot-${hour}-${minute}`,
        isDroppableSlot: () => true,
        buildDragId: (c) => `drag-${c.id}`,
        isBusyDraggable: () => true,
      },
    });

    fireEvent.click(screen.getByRole("button", { name: "Join" }));

    expect(screen.getByTestId("draggable-busy-block-tc-draggable-join")).not.toBeNull();
    expect(onJoinTeleconsultation).toHaveBeenCalledTimes(1);
    expect(onJoinTeleconsultation).toHaveBeenCalledWith(consultation);
  });

  it("hides join for non-joinable busy blocks", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2035-01-01T00:35:00"));
    const consultations: Teleconsultation[] = [
      {
        id: "tc-pending",
        doctor_id: "doctor-1",
        patient_id: "patient-1",
        start_time: "2035-01-01T00:30:00",
        end_time: "2035-01-01T01:00:00",
        reason: "[appointment:teleconsultation] Pending visit",
        status: "pending",
        created_at: "2035-01-01T00:00:00",
        updated_at: "2035-01-01T00:00:00",
        patient: { full_name: "Jane Patient", email: null },
      },
      {
        id: "tc-past",
        doctor_id: "doctor-1",
        patient_id: "patient-1",
        start_time: "2035-01-01T00:00:00",
        end_time: "2035-01-01T00:30:00",
        reason: "[appointment:teleconsultation] Past visit",
        status: "confirmed",
        created_at: "2035-01-01T00:00:00",
        updated_at: "2035-01-01T00:00:00",
        patient: { full_name: "Jane Patient", email: null },
      },
      {
        id: "tc-in-person",
        doctor_id: "doctor-1",
        patient_id: "patient-1",
        start_time: "2035-01-01T01:00:00",
        end_time: "2035-01-01T01:30:00",
        reason: "[appointment:in-person] Cabinet visit",
        status: "confirmed",
        created_at: "2035-01-01T00:00:00",
        updated_at: "2035-01-01T00:00:00",
        patient: { full_name: "Jane Patient", email: null },
      },
    ];
    const slots: CalendarSlot[] = [
      { hour: 0, minute: 0, totalMinutes: 0, label: "00:00" },
      { hour: 0, minute: 30, totalMinutes: 30, label: "00:30" },
      { hour: 1, minute: 0, totalMinutes: 60, label: "01:00" },
    ];

    renderGrid({
      slots,
      getTeleconsultationAtTime: (_day, hour, minute) =>
        consultations.find(
          (c) =>
            new Date(c.start_time).getHours() === hour &&
            new Date(c.start_time).getMinutes() === minute,
        ),
      busyCellLabels: { role: "doctor" },
      onJoinTeleconsultation: vi.fn(),
    });

    expect(screen.queryByRole("button", { name: "Join" })).toBeNull();
  });

  it("renders past booked consultations with a muted style", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2035-01-01T00:35:00"));
    const consultation: Teleconsultation = {
      id: "tc-past-style",
      doctor_id: "doctor-1",
      patient_id: "patient-1",
      start_time: "2035-01-01T00:00:00",
      end_time: "2035-01-01T00:30:00",
      reason: "[appointment:teleconsultation] Completed visit",
      status: "completed",
      created_at: "2035-01-01T00:00:00",
      updated_at: "2035-01-01T00:00:00",
      patient: { full_name: "Jane Patient", email: null },
    };

    renderGrid({
      slots: [{ hour: 0, minute: 0, totalMinutes: 0, label: "00:00" }],
      getTeleconsultationAtTime: () => consultation,
      busyCellLabels: { role: "doctor" },
    });

    const busyBlock = screen.getByTestId("busy-block-tc-past-style");
    expect(busyBlock.className).toContain("bg-slate-200/95");
  });

  it("hides join on another patient's masked busy block", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2035-01-01T00:35:00"));
    const consultation: Teleconsultation = {
      id: "tc-masked",
      doctor_id: "doctor-1",
      patient_id: "other-patient",
      start_time: "2035-01-01T00:30:00",
      end_time: "2035-01-01T01:15:00",
      reason: "[appointment:teleconsultation] Private visit",
      status: "confirmed",
      created_at: "2035-01-01T00:00:00",
      updated_at: "2035-01-01T00:00:00",
      meta: { patientCalendarMask: true },
      doctor: { full_name: "Dr Smith", email: null },
    };

    renderGrid({
      slots: [{ hour: 0, minute: 30, totalMinutes: 30, label: "00:30" }],
      getTeleconsultationAtTime: () => consultation,
      busyCellLabels: { role: "patient", viewerPatientId: "patient-1" },
      onJoinTeleconsultation: vi.fn(),
    });

    expect(screen.getByText("Busy")).not.toBeNull();
    expect(screen.queryByRole("button", { name: "Join" })).toBeNull();
  });

  it("opens a details popover when clicking a busy block", () => {
    const consultation: Teleconsultation = {
      id: "tc-details-click",
      doctor_id: "doctor-1",
      patient_id: "patient-1",
      start_time: "2035-01-01T00:30:00",
      end_time: "2035-01-01T01:00:00",
      reason: "[appointment:teleconsultation] Follow up",
      status: "confirmed",
      created_at: "2035-01-01T00:00:00",
      updated_at: "2035-01-01T00:00:00",
      patient: { full_name: "Jane Patient", email: null },
    };

    renderGrid({
      slots: [{ hour: 0, minute: 30, totalMinutes: 30, label: "00:30" }],
      getTeleconsultationAtTime: () => consultation,
      busyCellLabels: { role: "doctor" },
    });

    fireEvent.click(screen.getByTestId("busy-block-tc-details-click"));
    expect(screen.getByText("My calendar")).not.toBeNull();
    expect(screen.getByText("Teleconsultation link")).not.toBeNull();
  });

  it("opens details popover on draggable incoming consultation block", () => {
    const consultation: Teleconsultation = {
      id: "tc-draggable-details",
      doctor_id: "doctor-1",
      patient_id: "patient-1",
      start_time: "2035-01-01T00:30:00",
      end_time: "2035-01-01T01:00:00",
      reason: "[appointment:teleconsultation] Follow up",
      status: "confirmed",
      created_at: "2035-01-01T00:00:00",
      updated_at: "2035-01-01T00:00:00",
      patient: { full_name: "Jane Patient", email: null },
    };

    renderGrid({
      slots: [{ hour: 0, minute: 30, totalMinutes: 30, label: "00:30" }],
      getTeleconsultationAtTime: () => consultation,
      busyCellLabels: { role: "doctor" },
      rescheduleDnd: {
        buildSlotId: (_day, hour, minute) => `slot-${hour}-${minute}`,
        isDroppableSlot: () => true,
        buildDragId: (c) => `drag-${c.id}`,
        isBusyDraggable: () => true,
      },
    });

    fireEvent.pointerDown(screen.getByTestId("draggable-busy-block-tc-draggable-details"));
    expect(screen.getByText("My calendar")).not.toBeNull();
  });
});
