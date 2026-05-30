/* @vitest-environment jsdom */
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { JobsList } from "./JobsList";

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...props
  }: {
    href: string;
    children: React.ReactNode;
  }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

describe("JobsList", () => {
  it("renders migrated public job listings", () => {
    render(<JobsList />);
    expect(screen.getByTestId("careers-jobs-list")).toBeTruthy();
    expect(screen.getByText("Platform Engineer")).toBeTruthy();
    expect(screen.getByText("Pharmacy Partnerships Manager")).toBeTruthy();
    expect(screen.getByText("Senior Full Stack Developer")).toBeTruthy();
  });
});
