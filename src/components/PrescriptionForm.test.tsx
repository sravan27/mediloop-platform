/* @vitest-environment jsdom */
import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import PrescriptionForm from "./PrescriptionForm";

const navigateMock = vi.fn();
const useLocationMock = vi.fn();
const useAuthMock = vi.fn();
const refreshProfileMock = vi.fn();

vi.mock("react-router-dom", async () => {
  const actual = await vi.importActual<typeof import("react-router-dom")>(
    "react-router-dom",
  );
  return {
    ...actual,
    useNavigate: () => navigateMock,
    useLocation: () => useLocationMock(),
  };
});

vi.mock("recoil", async () => {
  const actual = await vi.importActual<typeof import("recoil")>("recoil");
  return {
    ...actual,
    useSetRecoilState: () => vi.fn(),
  };
});

vi.mock("@/hooks/auth/useAuth", () => ({
  useAuth: () => useAuthMock(),
}));

vi.mock("@/hooks/auth/refreshV2SessionAfterProfessionalAsset", () => ({
  refreshV2SessionAfterProfessionalAsset: (...args: unknown[]) =>
    refreshProfileMock(...args),
}));

vi.mock("@/hooks/teleconsultation/useDoctorPatients", () => ({
  useDoctorPatients: () => ({
    patients: [],
    loading: false,
  }),
}));

vi.mock("./prescription/PatientSection", () => ({
  default: () => <div data-testid="patient-section" />,
}));
vi.mock("./prescription/DoctorSection", () => ({
  default: () => <div data-testid="doctor-section" />,
}));
vi.mock("./prescription/MedicationsSection", () => ({
  default: () => <div data-testid="medications-section" />,
}));

describe("PrescriptionForm", () => {
  beforeEach(() => {
    cleanup();
    navigateMock.mockReset();
    refreshProfileMock.mockReset();
    refreshProfileMock.mockResolvedValue(undefined);
    useLocationMock.mockReturnValue({
      pathname: "/create-prescription",
      search: "",
      state: null,
    });
    useAuthMock.mockReturnValue({
      userRole: "doctor",
      isLoading: false,
      profile: {
        id: "doctor-1",
        full_name: "Dr Who",
        doctor_logo_url: null,
        doctor_signature_url: null,
      },
    });
  });

  it("shows missing-information gate and navigates to professional settings", async () => {
    useLocationMock.mockReturnValue({
      pathname: "/create-prescription",
      search: "",
      state: { settingsReturnBase: "/doctor/doctor-dashboard?section=prescriptions" },
    });

    render(<PrescriptionForm />);

    await waitFor(() => {
      expect(refreshProfileMock).toHaveBeenCalled();
    });

    expect(
      screen.getByText("Upload both your official stamp and signature before creating prescriptions."),
    ).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Go to professional settings" }));
    expect(navigateMock).toHaveBeenCalledWith(
      "/dashboard?section=settings&settingsTab=professional",
    );
  });

  it("renders create form when stamp and signature both exist", async () => {
    useAuthMock.mockReturnValue({
      userRole: "doctor",
      isLoading: false,
      profile: {
        id: "doctor-1",
        full_name: "Dr Who",
        doctor_logo_url: "https://cdn/logo.png",
        doctor_signature_url: "https://cdn/sig.png",
      },
    });

    render(<PrescriptionForm />);

    await waitFor(() => {
      expect(refreshProfileMock).toHaveBeenCalled();
    });

    expect(screen.getByRole("button", { name: "Create prescription" })).not.toBeNull();
    expect(screen.queryByText("Missing required information")).toBeNull();
  });
});
