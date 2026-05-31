/* @vitest-environment jsdom */
import React from "react";
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import PatientPrescriptionsHubPage from "./PatientPrescriptionsHubPage";

describe("PatientPrescriptionsHubPage", () => {
  it("renders e-prescriptions and uploaded prescription entry points", () => {
    render(
      <MemoryRouter>
        <PatientPrescriptionsHubPage />
      </MemoryRouter>,
    );

    expect(screen.getByTestId("patient-prescriptions-hub")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Prescriptions" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "View e-prescriptions" })).toHaveAttribute(
      "href",
      "/patient/prescriptions/electronic",
    );
    expect(screen.getByRole("link", { name: "Manage uploads" })).toHaveAttribute(
      "href",
      "/patient/prescriptions/uploaded",
    );
  });
});
