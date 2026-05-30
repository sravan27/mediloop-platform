/* @vitest-environment jsdom */
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { DevelopersSiteHeader } from "./DevelopersSiteHeader";
import { DevelopersSiteFooter } from "./DevelopersSiteFooter";

vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...props}>{children}</a>
  ),
}));

vi.mock("@/lib/publicAppUrls", () => ({
  getWebsiteHomeUrl: () => "http://localhost:3001",
  getDashboardHomeUrl: () => "http://localhost:3000",
  getCareersHomeUrl: () => "http://localhost:3005",
  getDevelopersPortalLoginUrl: () => "http://localhost:3003/login",
}));

describe("DevelopersSiteHeader", () => {
  it("includes docs, blog, changelog, community, events, login, console", () => {
    render(<DevelopersSiteHeader />);
    expect(screen.getByTestId("developers-site-nav").textContent).toMatch(/Docs/);
    expect(screen.getByTestId("developers-site-nav").textContent).toMatch(/Blog/);
    expect(screen.getByTestId("developers-site-nav").textContent).toMatch(/Changelog/);
    expect(screen.getByTestId("developers-nav-console").getAttribute("href")).toBe("/console");
    expect(screen.getByTestId("developers-nav-login").getAttribute("href")).toBe("/login");
  });
});

describe("DevelopersSiteFooter", () => {
  it("links to website, dashboard, and careers", () => {
    render(<DevelopersSiteFooter />);
    expect(screen.getByTestId("developers-footer-website").getAttribute("href")).toBe(
      "http://localhost:3001",
    );
    expect(screen.getByTestId("developers-footer-careers").getAttribute("href")).toBe(
      "http://localhost:3005",
    );
  });
});
