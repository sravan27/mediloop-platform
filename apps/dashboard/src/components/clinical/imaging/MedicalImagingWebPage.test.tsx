/* @vitest-environment jsdom */
import React from "react";
import { beforeAll, describe, expect, it, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import MedicalImagingWebPage from "./MedicalImagingWebPage";
import type { DoctorPatientConnectionRow, MedicalImagingItem } from "@/services/clinicalApi";

const fetchDoctorPatientConnectionsApi = vi.fn();
const fetchMedicalImagingApi = vi.fn();
const deleteMedicalImagingApi = vi.fn();
const uploadMedicalImagingApi = vi.fn();

vi.mock("@/services/clinicalApi", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/clinicalApi")>();
  return {
    ...actual,
    fetchDoctorPatientConnectionsApi: () => fetchDoctorPatientConnectionsApi(),
    fetchMedicalImagingApi: (pid?: string) => fetchMedicalImagingApi(pid),
    deleteMedicalImagingApi: (id: string) => deleteMedicalImagingApi(id),
    uploadMedicalImagingApi: (x: unknown) => uploadMedicalImagingApi(x),
  };
});

vi.mock("@/components/ui/use-toast", () => ({
  toast: vi.fn(),
}));

vi.mock("@/hooks/auth/useAuth", () => ({
  useAuth: () => ({ profile: { id: "doc-1" } }),
}));

const conn: DoctorPatientConnectionRow = {
  id: "c1",
  doctor_id: "d1",
  patient_id: "p-1",
  status: "accepted",
  created_at: "2020-01-01T00:00:00Z",
  updated_at: "2020-01-01T00:00:00Z",
  patient: { id: "p-1", full_name: "Pat One", email: "p@x.com" },
  doctor: { id: "d1", full_name: "Dr", email: "d@x.com" },
};

const item: MedicalImagingItem = {
  id: "img-1",
  patient_id: "p-1",
  created_by_user_id: "doc-1",
  content_type: "image/png",
  created_at: "2020-01-02T00:00:00Z",
  title: "CXR",
  study_type: "X-Ray",
  url: "https://example.com/a.png",
};

beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
});

describe("MedicalImagingWebPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    fetchDoctorPatientConnectionsApi.mockResolvedValue([conn]);
    fetchMedicalImagingApi.mockResolvedValue([item]);
  });

  it("patient mode loads imaging and shows viewer tools when an item exists", async () => {
    render(<MedicalImagingWebPage mode="patient" />);
    expect(screen.getByText("Medical imaging")).toBeInTheDocument();
    await waitFor(() => {
      expect(fetchMedicalImagingApi).toHaveBeenCalled();
    });
    expect(
      screen.getByText(/Pan and measure work like the mobile viewer/i),
    ).toBeInTheDocument();
    expect(screen.getByText("Zoom 100%")).toBeInTheDocument();
  });

  it("doctor mode: select patient loads imaging list", async () => {
    const user = userEvent.setup();
    render(<MedicalImagingWebPage mode="doctor" />);
    expect(await screen.findByText("Patient")).toBeInTheDocument();
    const trigger = await screen.findByRole("combobox");
    await user.click(trigger);
    const option = await screen.findByRole("option", { name: /Pat One/i });
    await user.click(option);
    await waitFor(() => {
      expect(fetchMedicalImagingApi).toHaveBeenCalledWith("p-1");
    });
    expect(await screen.findByText(/CXR/)).toBeInTheDocument();
  });

  it("toggles pan tool via title", async () => {
    render(<MedicalImagingWebPage mode="patient" />);
    await waitFor(() => screen.getByText("Zoom 100%"));
    const pan = screen.getByTitle("Pan / move");
    fireEvent.click(pan);
    expect(pan.className).toMatch(/bg-primary/);
  });
});
