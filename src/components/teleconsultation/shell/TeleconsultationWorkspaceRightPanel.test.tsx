/* @vitest-environment jsdom */
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import TeleconsultationWorkspaceRightPanel from "./TeleconsultationWorkspaceRightPanel";
import { fetchTeleconsultationChatMessagesApi } from "@/services/clinicalApi";

const authState = {
  profile: {
    id: "patient-1",
    role: "patient",
  },
};
const navigateMock = vi.fn();
const startMiniAndNavigateMock = vi.fn();

const locationStub = {
  pathname: "/teleconsultation/workspace/tc-1",
  search: "",
  hash: "",
  state: null,
  key: "default",
};

vi.mock("react-router-dom", async () => {
  const actual = await vi.importActual<typeof import("react-router-dom")>("react-router-dom");
  return {
    ...actual,
    useNavigate: () => navigateMock,
    useLocation: () => locationStub as ReturnType<typeof actual.useLocation>,
  };
});

vi.mock("@/hooks/auth/useAuth", () => ({
  useAuth: () => authState,
}));

vi.mock("@/components/teleconsultation/TeleconsultationShellContext", () => ({
  useTeleconsultationShell: () => ({
    startMiniAndNavigate: startMiniAndNavigateMock,
  }),
}));

vi.mock("@/services/clinicalApi", () => ({
  fetchTeleconsultationChatMessagesApi: vi.fn().mockResolvedValue([]),
  postTeleconsultationChatMessageApi: vi.fn(),
  postTeleconsultationChatFilePresignApi: vi.fn(),
  postTeleconsultationChatFileCompleteApi: vi.fn(),
}));

vi.mock("@/components/ui/use-toast", () => ({
  toast: vi.fn(),
}));

const session = {
  teleconsultationId: "tc-1",
  patientName: "Jane Patient",
  doctorName: "Dr Smith",
};

describe("TeleconsultationWorkspaceRightPanel role guards", () => {
  beforeEach(() => {
    cleanup();
    authState.profile = { id: "patient-1", role: "patient" };
    navigateMock.mockReset();
    startMiniAndNavigateMock.mockReset();
    vi.mocked(fetchTeleconsultationChatMessagesApi).mockResolvedValue([]);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("shows chat and mini-mode action to patients", async () => {
    render(
      <TeleconsultationWorkspaceRightPanel
        session={session}
        showDoctorActions={false}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText("Teleconsultation chat")).not.toBeNull();
    });

    expect(screen.getByRole("tab", { name: "Chat" })).not.toBeNull();
    expect(screen.queryByRole("tab", { name: "Patient" })).toBeNull();
    expect(screen.queryByRole("tab", { name: "Notes" })).toBeNull();
    expect(screen.getByRole("tab", { name: "Actions" })).not.toBeNull();

    expect(screen.queryByRole("button", { name: "Create prescription" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Open patient file" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Schedule follow-up" })).toBeNull();
  });

  it("shows clinical workspace tabs to doctors", async () => {
    authState.profile = { id: "doctor-1", role: "doctor" };

    render(
      <TeleconsultationWorkspaceRightPanel
        session={session}
        showDoctorActions
      />,
    );

    await waitFor(() => {
      expect(screen.getByText("Teleconsultation chat")).not.toBeNull();
    });

    expect(screen.getByRole("tab", { name: "Chat" })).not.toBeNull();
    expect(screen.getByRole("tab", { name: "Patient" })).not.toBeNull();
    expect(screen.getByRole("tab", { name: "Notes" })).not.toBeNull();
    expect(screen.getByRole("tab", { name: "Actions" })).not.toBeNull();
  });

  it("renders styled chat participants without the compliance sentence", async () => {
    vi.mocked(fetchTeleconsultationChatMessagesApi).mockResolvedValue([
      {
        id: "msg-1",
        teleconsultation_id: "tc-1",
        sender_id: "doctor-1",
        sender_role: "doctor",
        sender_display_name: "Dr Smith",
        body: "Hello Jane",
        created_at: "2026-04-24T10:00:00.000Z",
      },
      {
        id: "msg-2",
        teleconsultation_id: "tc-1",
        sender_id: "patient-1",
        sender_role: "patient",
        sender_display_name: "Jane Patient",
        body: "Hello doctor",
        created_at: "2026-04-24T10:01:00.000Z",
      },
    ]);

    render(
      <TeleconsultationWorkspaceRightPanel
        session={session}
        showDoctorActions={false}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText("Hello Jane")).not.toBeNull();
      expect(screen.getByText("Hello doctor")).not.toBeNull();
    });

    expect(
      screen.queryByText("Hosted in Mediloop (not Jitsi) for compliance with your clinical messaging policy."),
    ).toBeNull();
    expect(screen.getByText("Dr Smith (Doctor)")).not.toBeNull();
    expect(screen.getByText("You (Patient)")).not.toBeNull();
    expect(screen.getByText("DS")).not.toBeNull();
    expect(screen.getByText("JP")).not.toBeNull();
  });
});
