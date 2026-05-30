/* @vitest-environment jsdom */
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import {
  CareersTransitionPage,
  DevelopersTransitionPage,
  JobDetailsTransitionPage,
} from "./PublicAppTransitionPage";

vi.mock("../../lib/legacyAppRedirects", () => ({
  getDevelopersAppUrlForWebsitePath: (path: string) =>
    `http://localhost:3003/docs-mapped${path.replace("/developers", "") || ""}`,
  getCareersAppUrlForWebsitePath: (path: string) =>
    `http://localhost:3005${path === "/careers" ? "" : path}`,
}));

describe("PublicAppTransitionPage", () => {
  it("developers transition links to developers app", () => {
    render(
      <MemoryRouter initialEntries={["/developers/supplier-api"]}>
        <DevelopersTransitionPage />
      </MemoryRouter>,
    );
    const link = screen.getByTestId("website-developers-transition-continue-link");
    expect(link.getAttribute("href")).toContain("localhost:3003");
  });

  it("careers transition links to careers app", () => {
    render(
      <MemoryRouter initialEntries={["/careers"]}>
        <CareersTransitionPage />
      </MemoryRouter>,
    );
    const link = screen.getByTestId("website-careers-transition-continue-link");
    expect(link.getAttribute("href")).toBe("http://localhost:3005");
  });

  it("job details transition links to careers job route", () => {
    render(
      <MemoryRouter initialEntries={["/jobs/platform-engineer"]}>
        <JobDetailsTransitionPage />
      </MemoryRouter>,
    );
    const link = screen.getByTestId("website-job-transition-continue-link");
    expect(link.getAttribute("href")).toBe("http://localhost:3005/jobs/platform-engineer");
  });
});
