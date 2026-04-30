/* @vitest-environment jsdom */
import React from "react";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { useForm } from "react-hook-form";
import { Form } from "@/components/ui/form";
import PatientSection from "./PatientSection";

vi.mock("react-phone-number-input", async () => {
  const actual = await vi.importActual<typeof import("react-phone-number-input")>(
    "react-phone-number-input",
  );
  return {
    ...actual,
    getCountries: () => ["LU", "AQ"],
    getCountryCallingCode: (country: string) => {
      if (country === "AQ") throw new Error("Unknown country: AQ");
      if (country === "LU") return "352";
      throw new Error(`Unknown country: ${country}`);
    },
  };
});

function TestHarness() {
  const form = useForm({
    defaultValues: {
      patientName: "",
      patientPhone: "",
      patientAddress: "",
      patientCity: "",
      patientPostalCode: "",
      patientCountry: "",
    },
  });
  return (
    <Form {...form}>
      <PatientSection form={form} />
    </Form>
  );
}

describe("PatientSection", () => {
  beforeAll(() => {
    (globalThis as unknown as { ResizeObserver?: unknown }).ResizeObserver =
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      };
    (
      Element.prototype as unknown as { scrollIntoView?: () => void }
    ).scrollIntoView = () => {};
  });

  it("renders without crashing even when non-dial countries exist", () => {
    render(<TestHarness />);
    expect(screen.getByText("Patient Details")).not.toBeNull();
    expect(screen.getByText("Patient Phone")).not.toBeNull();
  });

  it("does not list non-dial countries that throw calling code lookup", () => {
    const { container } = render(<TestHarness />);
    const trigger = container.querySelector(".PhoneInput button");
    expect(trigger).not.toBeNull();
    fireEvent.click(trigger!);
    expect(screen.getByPlaceholderText("Search country...")).not.toBeNull();
    expect(screen.getAllByText("Luxembourg").length).toBeGreaterThan(0);
    expect(screen.queryByText("Antarctica")).toBeNull();
  });
});
