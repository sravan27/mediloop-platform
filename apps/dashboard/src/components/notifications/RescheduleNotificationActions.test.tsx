/* @vitest-environment jsdom */
import React from "react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { RescheduleNotificationActions } from "./RescheduleNotificationActions";
import {
  fetchTeleconsultationByIdApi,
  postTeleconsultationRescheduleApproveApi,
  postTeleconsultationRescheduleDenyApi,
} from "@/services/clinicalApi";
import { dispatchTeleconsultationScheduleChanged } from "@/lib/teleconsultationScheduleRefresh";

const { mockConsultation } = vi.hoisted(() => ({
  mockConsultation: {
    id: "tc-1",
    doctor_id: "doc-1",
    patient_id: "pat-1",
    start_time: "2035-06-01T10:00:00.000Z",
    end_time: "2035-06-01T10:30:00.000Z",
    reason: "[appointment:teleconsultation] Follow-up",
    status: "confirmed" as const,
    created_at: "2035-01-01T00:00:00.000Z",
    updated_at: "2035-01-01T00:00:00.000Z",
    doctor: { full_name: "Dr. Smith", email: null },
  },
}));

vi.mock("@/services/clinicalApi", () => ({
  fetchTeleconsultationByIdApi: vi.fn().mockResolvedValue(mockConsultation),
  postTeleconsultationRescheduleApproveApi: vi.fn().mockResolvedValue({}),
  postTeleconsultationRescheduleDenyApi: vi.fn().mockResolvedValue({}),
}));

vi.mock("@/components/teleconsultation/TeleconsultationRescheduleDialog", () => ({
  __esModule: true,
  default: ({
    open,
    onSuccess,
    requesterRole,
  }: {
    open: boolean;
    onSuccess?: () => void;
    requesterRole: string;
  }) =>
    open ? (
      <div data-testid="mock-reschedule-dialog" data-requester-role={requesterRole}>
        <button type="button" onClick={() => onSuccess?.()}>
          mock-proposal-sent
        </button>
      </div>
    ) : null,
}));

vi.mock("@/lib/teleconsultationScheduleRefresh", () => ({
  dispatchTeleconsultationScheduleChanged: vi.fn(),
}));

vi.mock("@/components/ui/use-toast", () => ({
  toast: vi.fn(),
}));

const defaultProps = {
  notificationId: "notif-1",
  teleconsultationId: "tc-1",
  rescheduleRequestId: "rr-1",
  counterProposalRequesterRole: "patient" as const,
  onMarkRead: vi.fn().mockResolvedValue(undefined),
  onComplete: vi.fn(),
};

describe("RescheduleNotificationActions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("approves reschedule, marks read, dispatches schedule refresh, completes", async () => {
    render(<RescheduleNotificationActions {...defaultProps} />);

    fireEvent.click(screen.getByRole("button", { name: "Approve" }));

    await waitFor(() => {
      expect(postTeleconsultationRescheduleApproveApi).toHaveBeenCalledWith("tc-1", "rr-1");
      expect(defaultProps.onMarkRead).toHaveBeenCalledWith("notif-1");
      expect(dispatchTeleconsultationScheduleChanged).toHaveBeenCalledWith("tc-1");
      expect(defaultProps.onComplete).toHaveBeenCalled();
    });

    expect(screen.getByText("Reschedule response recorded.")).toBeInTheDocument();
  });

  it("declines reschedule and completes", async () => {
    render(<RescheduleNotificationActions {...defaultProps} />);

    fireEvent.click(screen.getByRole("button", { name: "Decline" }));

    await waitFor(() => {
      expect(postTeleconsultationRescheduleDenyApi).toHaveBeenCalledWith("tc-1", "rr-1");
      expect(defaultProps.onMarkRead).toHaveBeenCalledWith("notif-1");
      expect(dispatchTeleconsultationScheduleChanged).toHaveBeenCalledWith("tc-1");
    });
  });

  it("patient: propose flow loads consultation, dialog uses patient role, success completes with patient copy", async () => {
    const onRequestCloseSurroundingUi = vi.fn();
    render(
      <RescheduleNotificationActions
        {...defaultProps}
        counterProposalRequesterRole="patient"
        onRequestCloseSurroundingUi={onRequestCloseSurroundingUi}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Propose a New Time" }));

    expect(onRequestCloseSurroundingUi).toHaveBeenCalledTimes(1);

    await waitFor(() => {
      expect(fetchTeleconsultationByIdApi).toHaveBeenCalledWith("tc-1");
    });

    const dialog = screen.getByTestId("mock-reschedule-dialog");
    expect(dialog.getAttribute("data-requester-role")).toBe("patient");

    fireEvent.click(screen.getByRole("button", { name: "mock-proposal-sent" }));

    await waitFor(() => {
      expect(defaultProps.onMarkRead).toHaveBeenCalledWith("notif-1");
      expect(dispatchTeleconsultationScheduleChanged).toHaveBeenCalledWith("tc-1");
      expect(defaultProps.onComplete).toHaveBeenCalled();
      expect(
        screen.getByText(/You proposed a new time\. Your doctor will be notified/i),
      ).toBeInTheDocument();
    });
  });

  it("doctor: counter-proposal uses doctor role and doctor completion copy", async () => {
    const onComplete = vi.fn();
    render(
      <RescheduleNotificationActions
        {...defaultProps}
        counterProposalRequesterRole="doctor"
        onComplete={onComplete}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Propose a New Time" }));

    await waitFor(() => {
      expect(screen.getByTestId("mock-reschedule-dialog").getAttribute("data-requester-role")).toBe(
        "doctor",
      );
    });

    fireEvent.click(screen.getByRole("button", { name: "mock-proposal-sent" }));

    await waitFor(() => {
      expect(
        screen.getByText(/You proposed a new time\. Your patient will be notified/i),
      ).toBeInTheDocument();
      expect(onComplete).toHaveBeenCalled();
    });
  });
});
