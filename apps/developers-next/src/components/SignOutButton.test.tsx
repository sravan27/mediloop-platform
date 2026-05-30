/* @vitest-environment jsdom */
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { SignOutButton } from "./SignOutButton";

const signOutBrowser = vi.fn().mockResolvedValue(undefined);

vi.mock("@mediloop/public-supabase-auth", () => ({
  signOutBrowser: (...args: unknown[]) => signOutBrowser(...args),
}));

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({}),
}));

describe("SignOutButton", () => {
  it("renders sign out control", () => {
    render(<SignOutButton />);
    expect(screen.getByTestId("developers-sign-out-button")).toBeTruthy();
  });
});
