/* @vitest-environment jsdom */
import React from "react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const mockGet = vi.fn();
const mockPatch = vi.fn();

vi.mock("@/services/patientReminderPreferencesApi", () => ({
  getPatientReminderPreferences: () => mockGet(),
  patchPatientReminderPreferences: (...args: unknown[]) => mockPatch(...args),
}));

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

import { PatientRefillReminderSettings } from "./PatientRefillReminderSettings";

const defaults = {
  refillRemindersEnabled: true,
  channels: { inApp: true, email: false, push: true, sms: false },
  quietHoursStart: "22:00:00",
  quietHoursEnd: "07:00:00",
  timezone: "Europe/Luxembourg",
  reminderLeadDays: 5,
  allowManualReviewReminders: false,
};

function renderPanel() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <PatientRefillReminderSettings />
    </QueryClientProvider>,
  );
}

describe("PatientRefillReminderSettings", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGet.mockResolvedValue(defaults);
    mockPatch.mockResolvedValue({
      ...defaults,
      refillRemindersEnabled: false,
      reminderLeadDays: 7,
    });
  });

  it("renders loaded preferences", async () => {
    renderPanel();
    await waitFor(() => {
      expect(screen.getByTestId("patient-refill-reminder-settings")).toBeTruthy();
    });
    expect(screen.getByTestId("toggle-refill-reminders")).toBeTruthy();
    expect(screen.getByTestId("input-reminder-lead-days")).toHaveValue(5);
  });

  it("toggles reminders and saves", async () => {
    renderPanel();
    await waitFor(() => screen.getByTestId("toggle-refill-reminders"));
    fireEvent.click(screen.getByTestId("toggle-refill-reminders"));
    fireEvent.click(screen.getByTestId("save-reminder-preferences"));
    await waitFor(() => expect(mockPatch).toHaveBeenCalled());
    const body = mockPatch.mock.calls[0][0] as { refillRemindersEnabled: boolean };
    expect(body.refillRemindersEnabled).toBe(false);
  });
});
