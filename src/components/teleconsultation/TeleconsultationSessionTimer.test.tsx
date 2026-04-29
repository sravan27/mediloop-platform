/* @vitest-environment jsdom */
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import TeleconsultationSessionTimer from "./TeleconsultationSessionTimer";

vi.mock("@/components/ui/use-toast", () => ({
  toast: vi.fn(),
}));

describe("TeleconsultationSessionTimer", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("counts down from the scheduled consultation duration, not a one-hour default", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2035-01-01T00:30:00Z"));

    render(
      <TeleconsultationSessionTimer
        scheduledStart={new Date("2035-01-01T00:30:00Z")}
        scheduledEnd={new Date("2035-01-01T01:15:00Z")}
        onTimeExpired={vi.fn()}
      />,
    );

    expect(screen.getByText("45:00")).not.toBeNull();
  });

  it("does not include early join time in the countdown", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2035-01-01T00:20:00Z"));

    render(
      <TeleconsultationSessionTimer
        scheduledStart={new Date("2035-01-01T00:30:00Z")}
        scheduledEnd={new Date("2035-01-01T01:15:00Z")}
        onTimeExpired={vi.fn()}
      />,
    );

    expect(screen.getByText("45:00")).not.toBeNull();
  });

  it("emphasizes the timer during the last 10 minutes", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2035-01-01T01:06:00Z"));

    render(
      <TeleconsultationSessionTimer
        scheduledStart={new Date("2035-01-01T00:30:00Z")}
        scheduledEnd={new Date("2035-01-01T01:15:00Z")}
        onTimeExpired={vi.fn()}
      />,
    );

    expect(screen.getByText("Ending soon")).not.toBeNull();
    expect(
      screen.getByText("Less than 10 minutes left. Please wrap up the consultation."),
    ).not.toBeNull();
  });
});
