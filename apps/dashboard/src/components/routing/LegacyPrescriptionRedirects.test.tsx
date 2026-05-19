/* @vitest-environment jsdom */
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import {
  LegacyCreatePrescriptionRedirect,
  LegacyEditPrescriptionRedirect,
} from "./LegacyPrescriptionRedirects";

describe("LegacyPrescriptionRedirects", () => {
  it("redirects /create-prescription to /prescriptions/new", () => {
    render(
      <MemoryRouter initialEntries={[{ pathname: "/create-prescription" }]}>
        <Routes>
          <Route
            path="/create-prescription"
            element={<LegacyCreatePrescriptionRedirect />}
          />
          <Route
            path="/prescriptions/new"
            element={<div data-testid="new-rx">new</div>}
          />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByTestId("new-rx")).toBeTruthy();
  });

  it("redirects /edit-prescription/:id to /prescriptions/:id/edit", () => {
    const id = "11111111-1111-4111-8111-111111111111";
    render(
      <MemoryRouter initialEntries={[`/edit-prescription/${id}`]}>
        <Routes>
          <Route
            path="/edit-prescription/:id"
            element={<LegacyEditPrescriptionRedirect />}
          />
          <Route
            path="/prescriptions/:id/edit"
            element={<div data-testid="edit-rx">edit</div>}
          />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByTestId("edit-rx")).toBeTruthy();
  });
});
