/* @vitest-environment jsdom */
import React from "react";
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, screen, act } from "@testing-library/react";
import { OnlineProvider, useIsOnline } from "./OnlineProvider";

const { toastMock } = vi.hoisted(() => ({
  toastMock: vi.fn(),
}));

vi.mock("@/components/ui/use-toast", () => ({
  toast: (...args: unknown[]) => toastMock(...args),
}));

function Probe() {
  const online = useIsOnline();
  return <span data-testid="probe">{online ? "online" : "offline"}</span>;
}

describe("OnlineProvider", () => {
  beforeEach(() => {
    toastMock.mockClear();
    Object.defineProperty(navigator, "onLine", {
      configurable: true,
      writable: true,
      value: true,
    });
  });

  afterEach(() => {
    Object.defineProperty(navigator, "onLine", {
      configurable: true,
      writable: true,
      value: true,
    });
  });

  it("provides isOnline from navigator and updates on offline", () => {
    const { getByTestId } = render(
      <OnlineProvider>
        <Probe />
      </OnlineProvider>,
    );

    expect(getByTestId("probe").textContent).toBe("online");

    act(() => {
      Object.defineProperty(navigator, "onLine", {
        configurable: true,
        writable: true,
        value: false,
      });
      window.dispatchEvent(new Event("offline"));
    });

    expect(getByTestId("probe").textContent).toBe("offline");
  });

  it("shows destructive toast when transitioning online → offline", () => {
    render(
      <OnlineProvider>
        <span />
      </OnlineProvider>,
    );

    toastMock.mockClear();

    act(() => {
      Object.defineProperty(navigator, "onLine", {
        configurable: true,
        writable: true,
        value: false,
      });
      window.dispatchEvent(new Event("offline"));
    });

    expect(toastMock).toHaveBeenCalled();
    const call = toastMock.mock.calls.find(
      (c) =>
        typeof c[0] === "object" &&
        c[0] !== null &&
        (c[0] as { variant?: string }).variant === "destructive",
    );
    expect(call).toBeDefined();
    expect((call![0] as { title?: string }).title).toContain("offline");
  });

  it("shows success toast when transitioning offline → online", () => {
    Object.defineProperty(navigator, "onLine", {
      configurable: true,
      writable: true,
      value: false,
    });

    render(
      <OnlineProvider>
        <span />
      </OnlineProvider>,
    );

    toastMock.mockClear();

    act(() => {
      Object.defineProperty(navigator, "onLine", {
        configurable: true,
        writable: true,
        value: true,
      });
      window.dispatchEvent(new Event("online"));
    });

    expect(toastMock).toHaveBeenCalled();
    const backOnline = toastMock.mock.calls.find(
      (c) =>
        typeof c[0] === "object" &&
        c[0] !== null &&
        String((c[0] as { title?: string }).title)
          .toLowerCase()
          .includes("online"),
    );
    expect(backOnline).toBeDefined();
  });

  it("renders OfflineBanner when offline", () => {
    Object.defineProperty(navigator, "onLine", {
      configurable: true,
      writable: true,
      value: false,
    });

    render(
      <OnlineProvider>
        <div>child</div>
      </OnlineProvider>,
    );

    expect(screen.getByText(/No internet connection/i)).toBeTruthy();
  });
});
