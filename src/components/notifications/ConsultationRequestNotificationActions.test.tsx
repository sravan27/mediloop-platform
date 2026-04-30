/* @vitest-environment jsdom */
import React from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { ConsultationRequestNotificationActions } from "./ConsultationRequestNotificationActions";
import NotificationList from "./NotificationList";
import type { Notification } from "@/types/notifications";
import { patchTeleconsultationApi } from "@/services/clinicalApi";

vi.mock("@/services/clinicalApi", () => ({
  patchTeleconsultationApi: vi.fn().mockResolvedValue({}),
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
