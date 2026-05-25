/* @vitest-environment jsdom */
import React from "react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import TeleconsultationShellOverlays from "@/components/teleconsultation/shell/TeleconsultationShellOverlays";

const navigateMock = vi.fn();
const locationState = { pathname: "/teleconsultation/workspace/tc-1" };
const authState = { profile: { role: "doctor" } };
const shellState = {
  session: {
    teleconsultationId: "tc-1",
    patientName: "Jane Patient",
    doctorName: "Dr Sam",
  },
  uiMode: "full" as "full" | "mini",
  executeCommand: vi.fn(),
  startMiniAndNavigate: vi.fn(),
  maximizeFromMini: vi.fn(),
  endCall: vi.fn().mockResolvedValue(undefined),
};

vi.mock("react-router-dom", async () => {
  const actual = await vi.importActual<typeof import("react-router-dom")>("react-router-dom");
  return {
    ...actual,
    useNavigate: () => navigateMock,
    useLocation: () => locationState,
  };
});

vi.mock("@/hooks/auth/useAuth", () => ({
  useAuth: () => authState,
}));

vi.mock("@/components/teleconsultation/TeleconsultationShellContext", () => ({
  useOptionalTeleconsultationShell: () => shellState,
}));

vi.mock("@/components/teleconsultation/shell/JitsiConferencePanel", () => ({
  default: (props: {
    onShellVideoActive?: (v: boolean) => void;
    onScheduleLoaded?: (d: { startTime: Date; endTime: Date }) => void;
  }) => {
    React.useEffect(() => {
      props.onShellVideoActive?.(true);
      props.onScheduleLoaded?.({
        startTime: new Date("2026-04-21T08:00:00.000Z"),
        endTime: new Date("2026-04-21T09:00:00.000Z"),
      });
    }, []);
    return <div data-testid="jitsi-panel">jitsi</div>;
  },
}));

vi.mock("@/components/teleconsultation/shell/TeleconsultationWorkspaceRightPanel", () => ({
  default: () => <div data-testid="right-panel">right-panel</div>,
}));

vi.mock("@/components/teleconsultation/shell/TeleconsultationMiniCallIndicator", () => ({
  default: ({ onMaximize }: { onMaximize: () => void }) => (
    <button onClick={onMaximize}>indicator-maximize</button>
  ),
}));

describe("TeleconsultationShellOverlays", () => {
  beforeEach(() => {
    navigateMock.mockReset();
    shellState.executeCommand.mockReset();
    shellState.startMiniAndNavigate.mockReset();
    shellState.maximizeFromMini.mockReset();
    shellState.endCall.mockReset();
    shellState.endCall.mockResolvedValue(undefined);
    shellState.uiMode = "full";
    locationState.pathname = "/teleconsultation/workspace/tc-1";
    authState.profile.role = "doctor";
  });

  it("renders full workspace controls and uses context actions", () => {
    render(<TeleconsultationShellOverlays />);

    expect(screen.getByText("Teleconsultation in progress")).toBeTruthy();
    expect(screen.getByTestId("right-panel")).toBeTruthy();

    fireEvent.click(screen.getByText("Minimize"));
    expect(shellState.startMiniAndNavigate).toHaveBeenCalledWith(
      navigateMock,
      "/dashboard?section=teleconsultations",
    );

    fireEvent.click(screen.getByLabelText("Toggle microphone"));
    expect(shellState.executeCommand).toHaveBeenCalledWith("toggleAudio");
  });

  it("renders the full workspace minimize control for patients", () => {
    authState.profile.role = "patient";

    render(<TeleconsultationShellOverlays />);

    fireEvent.click(screen.getByText("Minimize"));
    expect(shellState.startMiniAndNavigate).toHaveBeenCalledWith(
      navigateMock,
      "/dashboard?view=consultations",
    );
  });

  it("renders mini mode indicator outside workspace and maximizes from it", () => {
    shellState.uiMode = "mini";
    locationState.pathname = "/dashboard";

    render(<TeleconsultationShellOverlays />);

    fireEvent.click(screen.getByText("indicator-maximize"));
    expect(shellState.maximizeFromMini).toHaveBeenCalledWith(navigateMock);
  });

  it("renders mini mode indicator for patients too", () => {
    authState.profile.role = "patient";
    shellState.uiMode = "mini";
    locationState.pathname = "/dashboard";

    render(<TeleconsultationShellOverlays />);

    expect(screen.getByText("indicator-maximize")).toBeTruthy();
  });
});
