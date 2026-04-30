/* @vitest-environment jsdom */
import React from "react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { cleanup, render, screen, fireEvent, waitFor } from "@testing-library/react";
import {
  TeleconsultationShellProvider,
  useTeleconsultationShell,
  consumeLeavingWorkspaceViaMini,
} from "@/components/teleconsultation/TeleconsultationShellContext";

const authState = {
  profile: { role: "doctor" },
};

const fetchTeleconsultationByIdApiMock = vi.fn();

vi.mock("@/hooks/auth/useAuth", () => ({
  useAuth: () => authState,
}));

vi.mock("@/services/clinicalApi", () => ({
  fetchTeleconsultationByIdApi: (...args: unknown[]) =>
    fetchTeleconsultationByIdApiMock(...args),
}));

describe("TeleconsultationShellContext", () => {
  beforeEach(() => {
    cleanup();
    fetchTeleconsultationByIdApiMock.mockReset();
    authState.profile.role = "doctor";
    // clear any leftover flag between tests
    consumeLeavingWorkspaceViaMini();
  });

  it("bootstraps session and supports doctor mini -> maximize", async () => {
    const miniNavigate = vi.fn();
    const maxNavigate = vi.fn();
    fetchTeleconsultationByIdApiMock.mockResolvedValue({
      patient: { full_name: "Jane Patient" },
      doctor: { full_name: "Dr Sam" },
    });

    function Test() {
      const shell = useTeleconsultationShell();
      return (
        <div>
          <div data-testid="mode">{shell.uiMode}</div>
          <button onClick={() => void shell.bootstrapWorkspaceSession("tc-123")}>bootstrap</button>
          <button onClick={() => shell.startMiniAndNavigate(miniNavigate, "/dashboard?section=teleconsultations")}>
            mini
          </button>
          <button onClick={() => shell.maximizeFromMini(maxNavigate)}>maximize</button>
        </div>
      );
    }

    render(
      <TeleconsultationShellProvider>
        <Test />
      </TeleconsultationShellProvider>,
    );

    fireEvent.click(screen.getByText("bootstrap"));
    await waitFor(() => expect(fetchTeleconsultationByIdApiMock).toHaveBeenCalledWith("tc-123"));

    fireEvent.click(screen.getByText("mini"));
    expect(miniNavigate).toHaveBeenCalledWith("/dashboard?section=teleconsultations");
    expect(screen.getByTestId("mode").textContent).toBe("mini");
    expect(consumeLeavingWorkspaceViaMini()).toBe(true);

    fireEvent.click(screen.getByText("maximize"));
    expect(maxNavigate).toHaveBeenCalledWith("/teleconsultation/workspace/tc-123");
    expect(screen.getByTestId("mode").textContent).toBe("full");
  });

  it("allows patients to use mini mode", async () => {
    authState.profile.role = "patient";
    const navigate = vi.fn();
    fetchTeleconsultationByIdApiMock.mockResolvedValue({
      patient: { full_name: "Jane Patient" },
      doctor: { full_name: "Dr Sam" },
    });

    function Test() {
      const shell = useTeleconsultationShell();
      return (
        <div>
          <div data-testid="mode">{shell.uiMode}</div>
          <button onClick={() => void shell.bootstrapWorkspaceSession("tc-123")}>bootstrap</button>
          <button onClick={() => shell.startMiniAndNavigate(navigate, "/dashboard?section=teleconsultations")}>
            mini
          </button>
        </div>
      );
    }

    render(
      <TeleconsultationShellProvider>
        <Test />
      </TeleconsultationShellProvider>,
    );

    fireEvent.click(screen.getByText("bootstrap"));
    await waitFor(() => expect(fetchTeleconsultationByIdApiMock).toHaveBeenCalled());

    fireEvent.click(screen.getByText("mini"));
    expect(navigate).toHaveBeenCalledWith("/dashboard?section=teleconsultations");
    expect(screen.getByTestId("mode").textContent).toBe("mini");
  });

  it("reuses the same workspace session when returning to the call route", async () => {
    fetchTeleconsultationByIdApiMock.mockResolvedValue({
      patient: { full_name: "Jane Patient" },
      doctor: { full_name: "Dr Sam" },
    });

    function Test() {
      const shell = useTeleconsultationShell();
      return (
        <div>
          <div data-testid="mode">{shell.uiMode}</div>
          <button onClick={() => void shell.bootstrapWorkspaceSession("tc-123")}>bootstrap</button>
        </div>
      );
    }

    render(
      <TeleconsultationShellProvider>
        <Test />
      </TeleconsultationShellProvider>,
    );

    fireEvent.click(screen.getByText("bootstrap"));
    await waitFor(() => expect(fetchTeleconsultationByIdApiMock).toHaveBeenCalledTimes(1));

    fireEvent.click(screen.getByText("bootstrap"));

    expect(fetchTeleconsultationByIdApiMock).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("mode").textContent).toBe("full");
  });

  it("passes navigate options only when explicitly provided", async () => {
    const navigate = vi.fn();
    fetchTeleconsultationByIdApiMock.mockResolvedValue({
      patient: { full_name: "Jane Patient" },
      doctor: { full_name: "Dr Sam" },
    });

    function Test() {
      const shell = useTeleconsultationShell();
      return (
        <div>
          <button onClick={() => void shell.bootstrapWorkspaceSession("tc-123")}>bootstrap</button>
          <button
            onClick={() =>
              shell.startMiniAndNavigate(navigate, "/dashboard?section=teleconsultations", {
                state: { from: "workspace" },
              })}
          >
            mini-with-options
          </button>
        </div>
      );
    }

    render(
      <TeleconsultationShellProvider>
        <Test />
      </TeleconsultationShellProvider>,
    );

    fireEvent.click(screen.getByText("bootstrap"));
    await waitFor(() => expect(fetchTeleconsultationByIdApiMock).toHaveBeenCalled());

    fireEvent.click(screen.getByText("mini-with-options"));
    expect(navigate).toHaveBeenCalledWith("/dashboard?section=teleconsultations", {
      state: { from: "workspace" },
    });
  });
});
