/* @vitest-environment jsdom */
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { JobDetailSections } from "./JobDetailSections";
import { getJobByIdentifier } from "@/lib/jobs";

describe("JobDetailSections", () => {
  it("renders migrated job detail content and apply link", () => {
    const job = getJobByIdentifier("platform-engineer");
    expect(job).toBeTruthy();
    render(<JobDetailSections job={job!} />);
    expect(screen.getByTestId("careers-job-detail-content")).toBeTruthy();
    expect(screen.getByText(/Build Mediloop's multi-tenant healthcare platform/)).toBeTruthy();
    expect(screen.getByText("Requirements")).toBeTruthy();
    const applyLink = screen.getByTestId("careers-job-apply-link");
    expect(applyLink.getAttribute("href")).toContain("/jobs/platform-engineer/apply");
  });
});
