/* @vitest-environment jsdom */
import React from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { QualificationsSection } from "./QualificationsSection";

describe("QualificationsSection", () => {
  it("renders doctor slot labels and verification copy", () => {
    render(<QualificationsSection role="doctor" />);
    expect(screen.getByText("Qualifications")).toBeInTheDocument();
    expect(
      screen.getByText(/LuxTrust identity process/i),
    ).toBeInTheDocument();
    expect(screen.getByText("Professional / medical degree")).toBeInTheDocument();
    expect(screen.getByText("Medical practice license")).toBeInTheDocument();
  });

  it("renders pharmacist-specific slot labels", () => {
    render(<QualificationsSection role="pharmacist" />);
    expect(screen.getByText("Pharmacy degree / diploma")).toBeInTheDocument();
    expect(screen.getByText("Pharmacist license")).toBeInTheDocument();
  });

  it("marks a slot as added after file pick", () => {
    const { container } = render(<QualificationsSection role="doctor" />);
    const fileInputs = container.querySelectorAll('input[type="file"]');
    expect(fileInputs.length).toBeGreaterThan(0);
    const file = new File(["%PDF"], "deg.pdf", { type: "application/pdf" });
    fireEvent.change(fileInputs[0], { target: { files: [file] } });

    expect(screen.getByText("deg.pdf")).toBeInTheDocument();
    expect(screen.getAllByText("Added").length).toBeGreaterThanOrEqual(1);
  });
});
