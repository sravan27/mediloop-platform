/* @vitest-environment jsdom */
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { LoginForm } from "./LoginForm";

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({}),
}));

describe("LoginForm", () => {
  it("renders candidate login form", () => {
    render(<LoginForm returnTo="/candidate/account" />);
    expect(screen.getByTestId("careers-login-form")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Candidate sign in" })).toBeTruthy();
    expect(screen.getByText(/Shared Supabase identity/)).toBeTruthy();
  });
});
