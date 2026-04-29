/* @vitest-environment jsdom */
import React from "react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import ReferralLetterWebWizard from "./ReferralLetterWebWizard";
import type { DoctorPatientConnectionRow, ReferralLetterRow } from "@/services/clinicalApi";

const fetchDoctorPatientConnectionsApi = vi.fn();
const fetchReferralLettersApi = vi.fn();
const fetchDoctorDirectoryNeon = vi.fn();
const createReferralLetterApi = vi.fn();
const sendReferralLetterApi = vi.fn();

vi.mock("@/services/clinicalApi", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/clinicalApi")>();
  return {
    ...actual,
    fetchDoctorPatientConnectionsApi: () => fetchDoctorPatientConnectionsApi(),
    fetchReferralLettersApi: () => fetchReferralLettersApi(),
    createReferralLetterApi: (x: unknown) => createReferralLetterApi(x),
    sendReferralLetterApi: (id: string) => sendReferralLetterApi(id),
  };
});

vi.mock("@/services/publicDiscoverApi", () => ({
  fetchDoctorDirectoryNeon: () => fetchDoctorDirectoryNeon(),
}));

vi.mock("@/components/ui/use-toast", () => ({
  toast: vi.fn(),
}));

const connection: DoctorPatientConnectionRow = {
  id: "conn-1",
  doctor_id: "d1",
  patient_id: "patient-uuid-1",
  status: "accepted",
  created_at: "2020-01-01T00:00:00Z",
  updated_at: "2020-01-01T00:00:00Z",
  patient: { id: "patient-uuid-1", full_name: "Jane Patient", email: "j@x.com" },
  doctor: { id: "d1", full_name: "Dr Me", email: "m@x.com" },
};

vi.mock("@/hooks/auth/useAuth", () => ({
  useAuth: () => ({ profile: { full_name: "Dr Author", id: "d1" } }),
}));

describe("ReferralLetterWebWizard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    fetchDoctorPatientConnectionsApi.mockResolvedValue([connection]);
    fetchReferralLettersApi.mockResolvedValue([]);
    fetchDoctorDirectoryNeon.mockResolvedValue([]);
  });

  it("renders title and loads connections", async () => {
    render(<ReferralLetterWebWizard />);
    expect(screen.getByText("Referral letter")).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByText("Jane Patient")).toBeInTheDocument();
    });
  });

  it("moves to details, preview, and calls createReferralLetterApi on save to record", async () => {
    const draft: ReferralLetterRow = {
      id: "L1",
      doctor_id: "d1",
      patient_id: "patient-uuid-1",
      letter_type: "Specialist referral",
      reason: "Further evaluation",
      status: "draft",
      body_html: "<p>x</p>",
      created_at: "2020-01-01T00:00:00Z",
      updated_at: "2020-01-01T00:00:00Z",
      recipient_doctor_name: "Dr Colleague",
    };
    createReferralLetterApi.mockResolvedValue(draft);

    render(<ReferralLetterWebWizard />);
    await waitFor(() => screen.getByText("Jane Patient"));
    fireEvent.click(screen.getByText("Jane Patient"));

    expect(await screen.findByText("Letter details")).toBeInTheDocument();
    const recName = screen.getByLabelText(/Recipient name \(required\)/i);
    fireEvent.change(recName, { target: { value: "Dr Colleague" } });
    fireEvent.click(screen.getByRole("button", { name: "Specialist referral" }));
    fireEvent.click(screen.getByRole("button", { name: /Preview letter/i }));

    await waitFor(() => {
      expect(screen.getByText(/To:/i).closest("div")?.textContent).toContain("Dr Colleague");
    });

    fireEvent.click(screen.getByRole("button", { name: /Save to record/i }));

    await waitFor(() => {
      expect(createReferralLetterApi).toHaveBeenCalledWith(
        expect.objectContaining({
          patient_id: "patient-uuid-1",
          recipient_doctor_name: "Dr Colleague",
        }),
      );
    });
  });
});
