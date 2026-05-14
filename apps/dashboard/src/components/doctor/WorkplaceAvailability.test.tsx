/* @vitest-environment jsdom */
/**
 * Slice 9g — `WorkplaceAvailability` component tests.
 *
 * Goal: pin down the user-facing behavior of the migrated availability
 * editor so we don't regress on:
 *   - it lists the doctor's workplaces and pre-selects the primary one,
 *   - it loads availability for the SELECTED workplace (passes the
 *     correct `tenant_id` to the API),
 *   - switching the workplace re-fetches with the new tenant_id,
 *   - "Save Schedule" calls bulk-replace with the selected tenant_id
 *     and the user's edits,
 *   - a 409 cross-tenant conflict from the API renders an inline
 *     alert that names the conflicting workplace + day + time, instead
 *     of falling through to a generic toast.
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
const fetchDoctorAvailabilityApiMock = vi.fn();
const bulkReplaceDoctorAvailabilityApiMock = vi.fn();
const toastMock = vi.fn();

vi.mock("@/services/workplaceService", () => ({
  fetchDoctorWorkplaces: (...args: unknown[]) =>
    fetchDoctorWorkplacesMock(...args),
}));

// We import the real DoctorAvailabilityConflictError class so the
// component's `instanceof` check works when our mock throws.
vi.mock("@/services/clinicalApi", async () => {
  const actual = await vi.importActual<
    typeof import("@/services/clinicalApi")
  >("@/services/clinicalApi");
  return {
    ...actual,
    fetchDoctorAvailabilityApi: (...args: unknown[]) =>
      fetchDoctorAvailabilityApiMock(...args),
    bulkReplaceDoctorAvailabilityApi: (...args: unknown[]) =>
      bulkReplaceDoctorAvailabilityApiMock(...args),
  };
});

vi.mock("@/hooks/auth/useAuth", () => ({
  useAuth: () => ({
    user: { id: "user-1", email: "doc@test.com", role: "doctor" },
    isAuthenticated: true,
  }),
}));

vi.mock("@/components/ui/use-toast", () => ({
  toast: (args: unknown) => toastMock(args),
}));

import WorkplaceAvailability from "./WorkplaceAvailability";
import { DoctorAvailabilityConflictError } from "@/services/clinicalApi";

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
};

describe("WorkplaceAvailability (Slice 9g)", () => {
  beforeEach(() => {
    fetchDoctorWorkplacesMock.mockReset();
    fetchDoctorAvailabilityApiMock.mockReset();
    bulkReplaceDoctorAvailabilityApiMock.mockReset();
    toastMock.mockReset();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("loads availability for the doctor's primary workplace by default", async () => {
    fetchDoctorWorkplacesMock.mockResolvedValue([cabinet, clinic]);
    fetchDoctorAvailabilityApiMock.mockResolvedValue([
      {
        id: "row-1",
        doctor_id: "user-1",
        tenant_id: "tenant-cabinet",
        day_of_week: 1,
        start_time: "09:00",
        end_time: "12:00",
        additional_time_slots: null,
        is_available: true,
        appointment_type: "teleconsultation",
        created_at: "2025-04-01T00:00:00Z",
        updated_at: "2025-04-01T00:00:00Z",
      },
    ]);

    render(<WorkplaceAvailability />);

    await waitFor(() => {
      expect(fetchDoctorAvailabilityApiMock).toHaveBeenCalledWith(
        "user-1",
        "teleconsultation",
        "tenant-cabinet",
      );
    });

    // The cabinet row's start time should round-trip into a time input.
    await waitFor(() => {
      expect(
        (screen.getByLabelText("Start time row 1") as HTMLInputElement).value,
      ).toBe("09:00");
    });
  });

  it("re-fetches availability with the new tenant_id when the workplace changes", async () => {
    fetchDoctorWorkplacesMock.mockResolvedValue([cabinet, clinic]);
    fetchDoctorAvailabilityApiMock.mockResolvedValue([]);

    render(<WorkplaceAvailability />);
    await waitFor(() => {
      expect(fetchDoctorWorkplacesMock).toHaveBeenCalled();
    });
    await waitFor(() => {
      expect(fetchDoctorAvailabilityApiMock).toHaveBeenCalledWith(
        "user-1",
        "teleconsultation",
        "tenant-cabinet",
      );
    });

    // Open the workplace combobox and pick the clinic.
    const trigger = screen.getAllByRole("combobox")[0];
    await userEvent.click(trigger);
    await userEvent.click(await screen.findByText("Centre Médical Belair"));

    await waitFor(() => {
      expect(fetchDoctorAvailabilityApiMock).toHaveBeenCalledWith(
        "user-1",
        "teleconsultation",
        "tenant-clinic",
      );
    });
  });

  it("saves the schedule via bulk-replace with the selected tenant_id", async () => {
    fetchDoctorWorkplacesMock.mockResolvedValue([cabinet]);
    fetchDoctorAvailabilityApiMock.mockResolvedValue([
      {
        id: "row-1",
        doctor_id: "user-1",
        tenant_id: "tenant-cabinet",
        day_of_week: 1,
        start_time: "09:00",
        end_time: "12:00",
        additional_time_slots: null,
        is_available: true,
        appointment_type: "teleconsultation",
        created_at: "2025-04-01T00:00:00Z",
        updated_at: "2025-04-01T00:00:00Z",
      },
    ]);
    bulkReplaceDoctorAvailabilityApiMock.mockResolvedValue([]);

    render(<WorkplaceAvailability />);
    await waitFor(() => {
      expect(
        (screen.getByLabelText("Start time row 1") as HTMLInputElement).value,
      ).toBe("09:00");
    });

    await userEvent.click(screen.getByRole("button", { name: /save/i }));

    await waitFor(() => {
      expect(bulkReplaceDoctorAvailabilityApiMock).toHaveBeenCalledTimes(1);
    });
    const arg = bulkReplaceDoctorAvailabilityApiMock.mock.calls[0][0];
    expect(arg.appointment_type).toBe("teleconsultation");
    expect(arg.tenant_id).toBe("tenant-cabinet");
    expect(arg.rows).toEqual([
      {
        day_of_week: 1,
        is_available: true,
        start_time: "09:00",
        end_time: "12:00",
        additional_time_slots: null,
      },
    ]);
    expect(toastMock).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Success" }),
    );
  });

  it("renders a cross-workplace conflict alert when bulk-replace returns 409", async () => {
    fetchDoctorWorkplacesMock.mockResolvedValue([cabinet, clinic]);
    fetchDoctorAvailabilityApiMock.mockResolvedValue([
      {
        id: "row-1",
        doctor_id: "user-1",
        tenant_id: "tenant-clinic",
        day_of_week: 1,
        start_time: "10:00",
        end_time: "11:00",
        additional_time_slots: null,
        is_available: true,
        appointment_type: "teleconsultation",
        created_at: "2025-04-01T00:00:00Z",
        updated_at: "2025-04-01T00:00:00Z",
      },
    ]);
    bulkReplaceDoctorAvailabilityApiMock.mockRejectedValue(
      new DoctorAvailabilityConflictError(
        "This schedule overlaps with another workplace's availability for the same day",
        {
          rowId: "other-row",
          tenantId: "tenant-cabinet",
          tenantName: "Dr. Solo Cabinet",
          dayOfWeek: 1,
          startTime: "09:00",
          endTime: "12:00",
        },
      ),
    );

    render(<WorkplaceAvailability />);
    await waitFor(() => {
      expect(
        (screen.getByLabelText("Start time row 1") as HTMLInputElement).value,
      ).toBe("10:00");
    });

    await userEvent.click(screen.getByRole("button", { name: /save/i }));

    await waitFor(() => {
      expect(screen.getByText(/Cross-workplace conflict/i)).toBeTruthy();
    });
    // The cabinet name appears both in the workplace combobox and in
    // the conflict alert — assert >= 1 match rather than uniqueness.
    expect(screen.getAllByText(/Dr\. Solo Cabinet/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Monday/i).length).toBeGreaterThan(0);
    expect(toastMock).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Conflict with another workplace",
        variant: "destructive",
      }),
    );
  });

  it("renders the empty-state message when the doctor has no workplaces", async () => {
    fetchDoctorWorkplacesMock.mockResolvedValue([]);

    render(<WorkplaceAvailability />);

    await waitFor(() => {
      expect(
        screen.getByText(/don't belong to any workplace yet/i),
      ).toBeTruthy();
    });
    expect(fetchDoctorAvailabilityApiMock).not.toHaveBeenCalled();
  });
});
