/* @vitest-environment jsdom */
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { PrescriptionNotificationActions } from "./PrescriptionNotificationActions";

const mockNavigate = vi.fn();

vi.mock("react-router-dom", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react-router-dom")>();
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

describe("PrescriptionNotificationActions", () => {
  it("navigates patient to my-prescriptions detail", async () => {
    const user = userEvent.setup();
    const onMarkRead = vi.fn().mockResolvedValue(undefined);

    render(
      <MemoryRouter>
        <PrescriptionNotificationActions
          notificationId="n-1"
          notificationType="prescription.signed"
          meta={{
            prescriptionId: "rx-1",
            recipient: "patient",
          }}
          userRole="patient"
          isPharmacist={false}
          onMarkRead={onMarkRead}
        />
      </MemoryRouter>,
    );

    await user.click(screen.getByRole("button", { name: /view prescription/i }));

    expect(onMarkRead).toHaveBeenCalledWith("n-1");
    expect(mockNavigate).toHaveBeenCalledWith("/my-prescriptions/rx-1", {
      state: { preserveAuth: true, keepSidebar: true },
    });
  });

  it("navigates pharmacist to preparation page via inbox id", async () => {
    const user = userEvent.setup();
    const onMarkRead = vi.fn().mockResolvedValue(undefined);

    render(
      <MemoryRouter>
        <PrescriptionNotificationActions
          notificationId="n-2"
          notificationType="prescription.routed_to_pharmacy"
          meta={{
            prescriptionId: "rx-1",
            inboxId: "inb-1",
            recipient: "pharmacy",
          }}
          userRole="pharmacist"
          isPharmacist={true}
          onMarkRead={onMarkRead}
        />
      </MemoryRouter>,
    );

    await user.click(screen.getByRole("button", { name: /view prescription/i }));

    expect(mockNavigate).toHaveBeenCalledWith(
      "/pharmacy/prescriptions/inb-1/preparation",
      { state: { preserveAuth: true, keepSidebar: true } },
    );
  });

  it("navigates patient to uploaded prescription detail on doctor attestation", async () => {
    const user = userEvent.setup();
    const onMarkRead = vi.fn().mockResolvedValue(undefined);

    render(
      <MemoryRouter>
        <PrescriptionNotificationActions
          notificationId="n-3"
          notificationType="prescription.doctor_attested"
          meta={{
            prescriptionDocumentId: "doc-1",
            recipient: "patient",
          }}
          userRole="patient"
          isPharmacist={false}
          onMarkRead={onMarkRead}
        />
      </MemoryRouter>,
    );

    await user.click(screen.getByRole("button", { name: /view upload/i }));

    expect(mockNavigate).toHaveBeenCalledWith(
      "/dashboard?view=uploaded-prescriptions&documentId=doc-1",
      { state: { preserveAuth: true, keepSidebar: true } },
    );
  });
});
