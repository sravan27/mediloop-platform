/* @vitest-environment jsdom */
import React from "react";
import { DndContext } from "@dnd-kit/core";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import TimeSlotGrid, { type BusyCellLabels } from "./TimeSlotGrid";
import { useWeeklyCalendarDndSensors } from "./useWeeklyCalendarDndSensors";
import type { CalendarSlot } from "./visibleHours";
import type { Teleconsultation } from "@/types/clinical";

const day = new Date("2035-01-01T00:00:00");

const defaultSlots: CalendarSlot[] = [
  { hour: 0, minute: 15, totalMinutes: 15, label: "00:15" },
  { hour: 0, minute: 30, totalMinutes: 30, label: "00:30" },
];

/** Matches `AvailabilityWeeklyCalendar` + `TeleconsultationRescheduleDialog` DnD sensors. */
function CalendarRescheduleDndShell({ children }: { children: React.ReactNode }) {
  const sensors = useWeeklyCalendarDndSensors();
  return (
    <DndContext sensors={sensors} onDragEnd={() => {}}>
      {children}
    </DndContext>
  );
}

const defaultRescheduleDnd = {
  buildSlotId: (_day: Date, hour: number, minute: number) => `slot-${hour}-${minute}`,
  isDroppableSlot: () => true,
  buildDragId: (c: Teleconsultation) => `drag-${c.id}`,
  isBusyDraggable: () => true,
};

function doctorDraggableConsultation(id: string): Teleconsultation {
  return {
    id,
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
}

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

  render(
    rescheduleDnd ? <CalendarRescheduleDndShell>{grid}</CalendarRescheduleDndShell> : grid,
  );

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

  it("shows join for a pending teleconsultation during its scheduled window", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2035-01-01T00:15:00"));
    const onJoinTeleconsultation = vi.fn();
    const consultation: Teleconsultation = {
      id: "tc-pending-live",
      doctor_id: "doctor-1",
      patient_id: "patient-1",
      start_time: "2035-01-01T00:00:00",
      end_time: "2035-01-01T00:30:00",
      reason: "[appointment:teleconsultation] Awaiting confirm",
      status: "pending",
      created_at: "2035-01-01T00:00:00",
      updated_at: "2035-01-01T00:00:00",
      patient: { full_name: "Jane Patient", email: null },
    };

    renderGrid({
      slots: [{ hour: 0, minute: 0, totalMinutes: 0, label: "00:00" }],
      getTeleconsultationAtTime: () => consultation,
      busyCellLabels: { role: "doctor" },
      onJoinTeleconsultation,
    });

    fireEvent.click(screen.getByRole("button", { name: "Join" }));
    expect(onJoinTeleconsultation).toHaveBeenCalledWith(consultation);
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
        /** Future pending slot — join is only offered for pending during the live window. */
        start_time: "2035-01-01T02:00:00",
        end_time: "2035-01-01T03:00:00",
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
      { hour: 2, minute: 0, totalMinutes: 120, label: "02:00" },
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
    expect(screen.getByTestId("teleconsultation-calendar-details-tc-details-click")).toBeInTheDocument();
    expect(
      within(screen.getByTestId("teleconsultation-calendar-details-tc-details-click")).getByText(
        "My calendar",
      ),
    ).toBeVisible();
    expect(screen.getByText("Teleconsultation link")).toBeVisible();
  });

  it("opens details popover on draggable incoming consultation block", () => {
    const consultation = doctorDraggableConsultation("tc-draggable-details");

    renderGrid({
      slots: [{ hour: 0, minute: 30, totalMinutes: 30, label: "00:30" }],
      getTeleconsultationAtTime: () => consultation,
      busyCellLabels: { role: "doctor" },
      rescheduleDnd: defaultRescheduleDnd,
    });

    fireEvent.click(screen.getByTestId("draggable-busy-block-tc-draggable-details"));
    expect(screen.getByTestId("teleconsultation-calendar-details-tc-draggable-details")).toBeInTheDocument();
  });
});

describe("TimeSlotGrid draggable details (production-like DnD + interaction)", () => {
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

  it("opens the details panel with userEvent.click on the draggable body (not only fireEvent)", async () => {
    const consultation = doctorDraggableConsultation("tc-ue-body");
    const user = userEvent.setup();

    renderGrid({
      slots: [{ hour: 0, minute: 30, totalMinutes: 30, label: "00:30" }],
      getTeleconsultationAtTime: () => consultation,
      busyCellLabels: { role: "doctor" },
      rescheduleDnd: defaultRescheduleDnd,
    });

    await user.click(screen.getByTestId("draggable-busy-block-tc-ue-body"));

    const panel = await screen.findByTestId("teleconsultation-calendar-details-tc-ue-body");
    expect(within(panel).getByText("My calendar")).toBeVisible();
  });

  it("opens details when the click target is a nested label (event bubbles from child text)", async () => {
    const consultation = doctorDraggableConsultation("tc-ue-nested");
    const user = userEvent.setup();

    renderGrid({
      slots: [{ hour: 0, minute: 30, totalMinutes: 30, label: "00:30" }],
      getTeleconsultationAtTime: () => consultation,
      busyCellLabels: { role: "doctor" },
      rescheduleDnd: defaultRescheduleDnd,
    });

    const body = screen.getByTestId("draggable-busy-block-tc-ue-nested");
    await user.click(within(body).getByText("Jane Patient"));

    expect(await screen.findByTestId("teleconsultation-calendar-details-tc-ue-nested")).toBeInTheDocument();
  });

  it("opens details with Space when the busy block is focused", () => {
    const consultation = doctorDraggableConsultation("tc-kbd-space");

    renderGrid({
      slots: [{ hour: 0, minute: 30, totalMinutes: 30, label: "00:30" }],
      getTeleconsultationAtTime: () => consultation,
      busyCellLabels: { role: "doctor" },
      rescheduleDnd: defaultRescheduleDnd,
    });

    const body = screen.getByTestId("draggable-busy-block-tc-kbd-space");
    body.focus();
    fireEvent.keyDown(body, { key: " " });

    expect(screen.getByTestId("teleconsultation-calendar-details-tc-kbd-space")).toBeInTheDocument();
  });

  it("past non-draggable busy opens the same details panel shape as draggable (parity under DnD shell)", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2035-01-01T14:00:00"));

    const consultation: Teleconsultation = {
      id: "tc-past-details",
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
        ...defaultRescheduleDnd,
        isBusyDraggable: () => false,
      },
    });

    fireEvent.click(screen.getByTestId("busy-block-tc-past-details"));

    const panel = screen.getByTestId("teleconsultation-calendar-details-tc-past-details");
    expect(within(panel).getByText("My calendar")).toBeVisible();
  });
});
