/* @vitest-environment jsdom */
import React from "react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { render } from "@testing-library/react";
import TeleconsultationWorkspacePage from "@/pages/TeleconsultationWorkspacePage";

const shellMock = {
  bootstrapWorkspaceSession: vi.fn(),
};

vi.mock("react-router-dom", async () => {
  const actual = await vi.importActual<typeof import("react-router-dom")>("react-router-dom");
  return {
    ...actual,
    useParams: () => ({ id: "tc-42" }),
  };
});

vi.mock("@/components/teleconsultation/TeleconsultationShellContext", () => ({
  useTeleconsultationShell: () => shellMock,
}));

describe("TeleconsultationWorkspacePage", () => {
  beforeEach(() => {
    shellMock.bootstrapWorkspaceSession.mockReset();
  });

  it("bootstraps session on mount and preserves it on unmount", () => {
    const { unmount } = render(<TeleconsultationWorkspacePage />);

    expect(shellMock.bootstrapWorkspaceSession).toHaveBeenCalledWith("tc-42");
    unmount();
    expect(shellMock.bootstrapWorkspaceSession).toHaveBeenCalledTimes(1);
  });
});
