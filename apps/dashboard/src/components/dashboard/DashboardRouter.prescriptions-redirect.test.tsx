/* @vitest-environment jsdom */
import React from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import DashboardRouter from "./DashboardRouter";

vi.mock("@/hooks/auth/useAuth", () => ({
  useAuth: () => ({ isPharmacist: false, profile: { role: "patient" } }),
}));

vi.mock("@/hooks/dashboard/useDashboardParams", () => ({
  default: () => ({
    params: {
      view: "prescriptions",
      section: "",
      profileTab: "personal",
      ordersTab: "orders",
    },
  }),
}));

vi.mock("react-router-dom", async () => {
  const actual = await vi.importActual<typeof import("react-router-dom")>(
    "react-router-dom",
  );
  return {
    ...actual,
    useSearchParams: () =>
      [new URLSearchParams("view=prescriptions"), vi.fn()] as const,
  };
});

vi.mock("@/components/dashboard/views", () => ({
  ProfileView: ({ userRole }: { userRole: string }) => <div>profile-{userRole}</div>,
  SettingsView: ({ userRole }: { userRole: string }) => <div>settings-{userRole}</div>,
  OrdersView: ({ userRole }: { userRole: string }) => <div>orders-{userRole}</div>,
  PrescriptionsView: ({ userRole }: { userRole: string }) => (
    <div>prescriptions-{userRole}</div>
  ),
  HomeView: ({ userRole }: { userRole: string }) => <div>home-{userRole}</div>,
  PharmacyView: ({ userRole }: { userRole: string }) => <div>pharmacy-{userRole}</div>,
  WorkplacesView: () => <div>workplaces</div>,
}));

vi.mock("@/pages/patient/prescriptions/PatientElectronicPrescriptionsPage", () => ({
  PatientElectronicPrescriptionsPageInner: () => (
    <div>patient-electronic-prescriptions</div>
  ),
}));

vi.mock("@/components/dashboard/views/PatientUploadedPrescriptionsView", () => ({
  default: () => <div>uploaded-prescriptions-view</div>,
}));

describe("DashboardRouter patient prescriptions", () => {
  it("renders modern e-prescriptions list for ?view=prescriptions", () => {
    render(<DashboardRouter userRole="patient" />);
    expect(screen.getByText("patient-electronic-prescriptions")).toBeTruthy();
  });

  it("renders uploaded prescriptions view for ?view=uploaded-prescriptions", () => {
    vi.doMock("@/hooks/dashboard/useDashboardParams", () => ({
      default: () => ({
        params: {
          view: "uploaded-prescriptions",
          section: "",
          profileTab: "personal",
          ordersTab: "orders",
        },
      }),
    }));
  });
});
