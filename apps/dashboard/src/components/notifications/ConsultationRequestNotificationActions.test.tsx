/* @vitest-environment jsdom */
import React from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { ConsultationRequestNotificationActions } from "./ConsultationRequestNotificationActions";
import NotificationList from "./NotificationList";
import type { Notification } from "@/types/notifications";
import {
  fetchTeleconsultationByIdApi,
  patchTeleconsultationApi,
} from "@/services/clinicalApi";

const { mockTeleconsultation } = vi.hoisted(() => ({
  mockTeleconsultation: {
    id: "tc-1",
    doctor_id: "doc-1",
    patient_id: "pat-1",
    start_time: "2035-06-01T10:00:00.000Z",
    end_time: "2035-06-01T10:30:00.000Z",
    reason: "[appointment:teleconsultation] Check-up",
    status: "pending" as const,
    created_at: "2035-01-01T00:00:00.000Z",
    updated_at: "2035-01-01T00:00:00.000Z",
    patient: { full_name: "Jane", email: null },
  },
}));

vi.mock("@/services/clinicalApi", () => ({
  patchTeleconsultationApi: vi.fn().mockResolvedValue({}),
  fetchTeleconsultationByIdApi: vi.fn().mockResolvedValue(mockTeleconsultation),
}));

vi.mock("@/components/teleconsultation/TeleconsultationRescheduleDialog", () => ({
  __esModule: true,
  default: ({
    open,
    onSuccess,
  }: {
    open: boolean;
    onSuccess?: () => void;
  }) =>
    open ? (
      <button type="button" onClick={() => onSuccess?.()}>
        mock-proposal-sent
      </button>
    ) : null,
}));

vi.mock("@/components/ui/use-toast", () => ({
  toast: vi.fn(),
}));

vi.mock("@/hooks/auth/useAuth", () => ({
  useAuth: () => ({ userRole: "doctor" }),
}));

describe("ConsultationRequestNotificationActions", () => {
  it("hides accept and decline after a successful action", async () => {
    const onMarkRead = vi.fn().mockResolvedValue(undefined);
    const onComplete = vi.fn();

    render(
      <ConsultationRequestNotificationActions
        notificationId="notif-1"
        teleconsultationId="tc-1"
        onMarkRead={onMarkRead}
        onComplete={onComplete}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Accept" }));

    await waitFor(() => {
      expect(screen.queryByRole("button", { name: "Accept" })).toBeNull();
      expect(screen.queryByRole("button", { name: "Decline" })).toBeNull();
    });

    expect(patchTeleconsultationApi).toHaveBeenCalledTimes(1);
    expect(patchTeleconsultationApi).toHaveBeenCalledWith("tc-1", {
      status: "confirmed",
    });
    expect(onMarkRead).toHaveBeenCalledWith("notif-1");
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Consultation response recorded.")).not.toBeNull();
  });

  it("offers propose flow: load consultation, then success marks read and completes", async () => {
    const onMarkRead = vi.fn().mockResolvedValue(undefined);
    const onComplete = vi.fn();
    const onRequestCloseSurroundingUi = vi.fn();

    render(
      <ConsultationRequestNotificationActions
        notificationId="notif-2"
        teleconsultationId="tc-1"
        onMarkRead={onMarkRead}
        onComplete={onComplete}
        onRequestCloseSurroundingUi={onRequestCloseSurroundingUi}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Propose a New Time" }));

    expect(onRequestCloseSurroundingUi).toHaveBeenCalledTimes(1);

    await waitFor(() => {
      expect(fetchTeleconsultationByIdApi).toHaveBeenCalledWith("tc-1");
    });

    fireEvent.click(screen.getByRole("button", { name: "mock-proposal-sent" }));

    await waitFor(() => {
      expect(onMarkRead).toHaveBeenCalledWith("notif-2");
      expect(onComplete).toHaveBeenCalled();
      expect(
        screen.getByText(/You proposed a new time/i),
      ).toBeInTheDocument();
    });
  });

  it("does not render doctor request actions for already-read notifications", () => {
    const notification: Notification = {
      id: "notif-read",
      user_id: "doctor-1",
      type: "consultation_request_pending",
      title: "New consultation request",
      message: "A patient requested a consultation.",
      read: true,
      created_at: "2035-01-01T00:00:00Z",
      meta: { teleconsultation_id: "tc-read" },
    };

    render(
      <NotificationList
        notifications={[notification]}
        onMarkRead={vi.fn()}
        onConsultationActionComplete={vi.fn()}
      />,
    );

    expect(screen.queryByRole("button", { name: "Accept" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Decline" })).toBeNull();
  });
});
