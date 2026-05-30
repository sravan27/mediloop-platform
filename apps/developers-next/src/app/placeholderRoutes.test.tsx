/* @vitest-environment jsdom */
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import BlogPage from "@/app/blog/page";
import CommunityPage from "@/app/community/page";
import EventsPage from "@/app/events/page";

vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));

describe("developers placeholder routes", () => {
  it("renders blog page", () => {
    render(<BlogPage />);
    expect(screen.getByTestId("developers-blog-page")).toBeTruthy();
  });

  it("renders community page", () => {
    render(<CommunityPage />);
    expect(screen.getByTestId("developers-community-page")).toBeTruthy();
  });

  it("renders events page", () => {
    render(<EventsPage />);
    expect(screen.getByTestId("developers-events-page")).toBeTruthy();
  });
});
