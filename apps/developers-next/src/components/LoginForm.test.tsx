/* @vitest-environment jsdom */
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { LoginForm } from "./LoginForm";

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({}),
}));

describe("LoginForm", () => {
  it("renders developer login form", () => {
    render(<LoginForm returnTo="/console" />);
    expect(screen.getByTestId("developers-login-form")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Developer sign in" })).toBeTruthy();
    expect(screen.getByText(/Shared Supabase identity/)).toBeTruthy();
  });
});
