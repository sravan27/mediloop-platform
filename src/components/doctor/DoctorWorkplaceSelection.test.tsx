/* @vitest-environment jsdom */
/**
 * Slice 9d-4 — `DoctorWorkplaceSelection` component tests.
 *
 * Goal: pin down the user-facing behavior of the migrated screen so we
 * don't accidentally regress on:
 *   - the empty state shows the "ask a clinic admin to invite you" copy
 *     instead of the legacy "add workplace" picker,
 *   - rendering only the workplaces returned by `fetchDoctorWorkplaces`
 *     (i.e. memberships, never a global "all workplaces" list),
 *   - showing the primary badge on the right row,
 *   - leaving a workplace surfaces the backend's error message verbatim
 *     (the workplaces API blocks leaving the personal/last workplace
 *     and the UI must show that message rather than a generic toast).
 */
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const fetchDoctorWorkplacesMock = vi.fn();
const updatePrimaryWorkplaceMock = vi.fn();
const removeDoctorWorkplaceMock = vi.fn();
const toastMock = vi.fn();

vi.mock("@/services/workplaceService", () => ({
  fetchDoctorWorkplaces: (...args: unknown[]) =>
    fetchDoctorWorkplacesMock(...args),
  updatePrimaryWorkplace: (...args: unknown[]) =>
    updatePrimaryWorkplaceMock(...args),
  removeDoctorWorkplace: (...args: unknown[]) =>
    removeDoctorWorkplaceMock(...args),
}));

vi.mock("@/hooks/auth/useAuth", () => ({
  useAuth: () => ({
    user: { id: "user-1", email: "doc@test.com", role: "doctor" },
    isAuthenticated: true,
  }),
}));

vi.mock("@/components/ui/use-toast", () => ({
  toast: (args: unknown) => toastMock(args),
}));

import DoctorWorkplaceSelection from "./DoctorWorkplaceSelection";

const cabinet = {
  id: "tenant-cabinet",
  name: "Dr. Solo Cabinet",
  address: "",
  city: "",
  postal_code: "",
  phone: null,
  hours: null,
  created_at: "2025-01-01T00:00:00Z",
  updated_at: "2025-01-01T00:00:00Z",
  workplace_type: "cabinet" as const,
  description: null,
  is_primary: true,
  membership_id: "m-cabinet",
};

const clinic = {
  id: "tenant-clinic",
  name: "Centre Médical Belair",
  address: "",
  city: "",
  postal_code: "",
  phone: null,
  hours: null,
  created_at: "2025-02-01T00:00:00Z",
  updated_at: "2025-02-01T00:00:00Z",
  workplace_type: "clinic" as const,
  description: null,
  is_primary: false,
  membership_id: "m-clinic",
};

describe("DoctorWorkplaceSelection (Slice 9d)", () => {
  beforeEach(() => {
    fetchDoctorWorkplacesMock.mockReset();
    updatePrimaryWorkplaceMock.mockReset();
    removeDoctorWorkplaceMock.mockReset();
    toastMock.mockReset();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("shows the invitation-only empty state when the doctor has no workplaces", async () => {
    fetchDoctorWorkplacesMock.mockResolvedValueOnce([]);
    render(<DoctorWorkplaceSelection />);

    await waitFor(() =>
      expect(
        screen.getByText(/don't belong to any workplace yet/i),
      ).toBeInTheDocument(),
    );
    // Legacy "add workplace" picker should NOT be present anywhere.
    expect(screen.queryByText(/add workplace/i)).toBeNull();
    expect(screen.queryByPlaceholderText(/workplace name/i)).toBeNull();
  });

  it("renders only memberships and shows the Primary badge on the primary row", async () => {
    fetchDoctorWorkplacesMock.mockResolvedValueOnce([cabinet, clinic]);
    render(<DoctorWorkplaceSelection />);

    // "Dr. Solo Cabinet" appears in both the SelectValue label and the
    // workplace card, so use getAllByText. Just need ≥ 1 hit per name.
    await waitFor(() =>
      expect(screen.getAllByText("Dr. Solo Cabinet").length).toBeGreaterThan(0),
    );
    expect(screen.getByText("Centre Médical Belair")).toBeInTheDocument();
    // Primary badge appears once, attached to the cabinet row.
    const primaryBadges = screen.getAllByText(/^Primary$/);
    expect(primaryBadges).toHaveLength(1);
  });

  it("surfaces the backend error message when leaving fails", async () => {
    fetchDoctorWorkplacesMock.mockResolvedValueOnce([cabinet, clinic]);
    removeDoctorWorkplaceMock.mockRejectedValueOnce(
      new Error("You cannot leave your last remaining workplace"),
    );
    render(<DoctorWorkplaceSelection />);

    await waitFor(() =>
      expect(screen.getByText("Centre Médical Belair")).toBeInTheDocument(),
    );

    // The clinic row is non-primary and therefore exposes the leave button.
    const leaveBtn = screen.getByRole("button", {
      name: /leave centre médical belair/i,
    });
    await userEvent.click(leaveBtn);

    // Confirm dialog appears with the destructive button.
    const confirm = await screen.findByRole("button", {
      name: /^leave workplace$/i,
    });
    await userEvent.click(confirm);

    await waitFor(() => expect(removeDoctorWorkplaceMock).toHaveBeenCalled());
    await waitFor(() =>
      expect(toastMock).toHaveBeenCalledWith(
        expect.objectContaining({
          variant: "destructive",
          description: "You cannot leave your last remaining workplace",
        }),
      ),
    );
  });
});
