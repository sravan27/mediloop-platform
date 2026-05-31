import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { Button } from "./button";

describe("Button", () => {
  it("renders with default variant", () => {
    render(<Button>Browse</Button>);
    expect(screen.getByRole("button", { name: "Browse" })).toBeTruthy();
  });
});
