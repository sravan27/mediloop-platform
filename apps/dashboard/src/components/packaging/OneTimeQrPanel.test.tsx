/* @vitest-environment jsdom */
/**
 * Frontend PR 7 — `OneTimeQrPanel` unit tests.
 *
 * The panel is the single sanctioned surface for the raw delivery
 * token returned by the seal endpoint. Tests pin the privacy
 * contract from the component side:
 *   - the QR + token are rendered when handed to the panel
 *   - the raw token is reveal-on-click (mask by default)
 *   - "Acknowledge & hide" fires the parent callback
 *   - the panel never touches localStorage / sessionStorage
 *   - the panel never console.log's the token
 *   - the panel does not render any "official prescription QR"
 *     wording, payment amount, medication name, or patient address
 */
import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";

import { OneTimeQrPanel } from "./OneTimeQrPanel";

const PROPS = {
  qrPayload: "mediloop:deliver:abc123",
  rawToken: "secret-RAW-token-abcdef0123456789",
  tokenExpiresAt: "2026-06-01T00:00:00.000Z",
};

beforeEach(() => {
  cleanup();
  localStorage.clear();
  sessionStorage.clear();
});

describe("OneTimeQrPanel", () => {
  it("renders the QR SVG and the 'shown once' warning", () => {
    render(<OneTimeQrPanel {...PROPS} />);
    expect(screen.getByTestId("one-time-qr-svg")).toBeTruthy();
    expect(screen.getByTestId("one-time-qr-warning").textContent ?? "")
      .toMatch(/Save or print this QR now/i);
  });

  it("masks the raw token by default and reveals on click", () => {
    render(<OneTimeQrPanel {...PROPS} />);
    const codeEl = screen.getByTestId("raw-token");
    expect(codeEl.textContent ?? "").not.toContain("secret-RAW-token");
    fireEvent.click(screen.getByTestId("reveal-token"));
    expect(screen.getByTestId("raw-token").textContent ?? "").toContain(
      "secret-RAW-token",
    );
  });

  it("invokes onAcknowledge when 'I've saved it' is clicked", () => {
    const onAcknowledge = vi.fn();
    render(<OneTimeQrPanel {...PROPS} onAcknowledge={onAcknowledge} />);
    fireEvent.click(screen.getByTestId("acknowledge-qr"));
    expect(onAcknowledge).toHaveBeenCalledTimes(1);
  });

  it("does NOT write the token or payload to localStorage / sessionStorage", () => {
    const sessionSpy = vi.spyOn(Storage.prototype, "setItem");
    render(<OneTimeQrPanel {...PROPS} />);
    fireEvent.click(screen.getByTestId("reveal-token"));
    fireEvent.click(screen.getByTestId("acknowledge-qr"));

    // The component itself must never write either of the secrets
    // to any storage facility. We tolerate unrelated writes by
    // jsdom helpers, hence the explicit value-level check.
    for (const call of sessionSpy.mock.calls) {
      const value = String(call[1] ?? "");
      expect(value).not.toContain(PROPS.rawToken);
      expect(value).not.toContain(PROPS.qrPayload);
    }
    // Belt-and-braces: enumerate post-render storage state.
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)!;
      const v = localStorage.getItem(k) ?? "";
      expect(v).not.toContain(PROPS.rawToken);
      expect(v).not.toContain(PROPS.qrPayload);
    }
    for (let i = 0; i < sessionStorage.length; i++) {
      const k = sessionStorage.key(i)!;
      const v = sessionStorage.getItem(k) ?? "";
      expect(v).not.toContain(PROPS.rawToken);
      expect(v).not.toContain(PROPS.qrPayload);
    }
  });

  it("never console.log's the raw token", () => {
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    const infoSpy = vi.spyOn(console, "info").mockImplementation(() => {});
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    render(<OneTimeQrPanel {...PROPS} />);
    fireEvent.click(screen.getByTestId("reveal-token"));
    fireEvent.click(screen.getByTestId("acknowledge-qr"));

    for (
      const spy of [logSpy, infoSpy, warnSpy, errorSpy] as const
    ) {
      for (const call of spy.mock.calls) {
        const joined = call.map((a) =>
          typeof a === "string" ? a : JSON.stringify(a ?? "")
        ).join(" ");
        expect(joined).not.toContain(PROPS.rawToken);
      }
    }

    logSpy.mockRestore();
    infoSpy.mockRestore();
    warnSpy.mockRestore();
    errorSpy.mockRestore();
  });

  it("never renders official-prescription QR / patient-medical wording", () => {
    render(<OneTimeQrPanel {...PROPS} />);
    const body = document.body.textContent ?? "";
    // We bar both the official-prescription wording and any of the
    // medical / payment fields that should live elsewhere.
    expect(body).not.toMatch(/official prescription/i);
    expect(body).not.toMatch(/medication/i);
    expect(body).not.toMatch(/diagnosis/i);
    expect(body).not.toMatch(/total amount|order amount/i);
    expect(body).not.toMatch(/patient address/i);
  });

  it("hides the reveal toggle when no raw token is supplied", () => {
    render(
      <OneTimeQrPanel
        qrPayload={PROPS.qrPayload}
        rawToken={null}
        tokenExpiresAt={PROPS.tokenExpiresAt}
      />,
    );
    expect(screen.queryByTestId("reveal-token")).toBeNull();
    expect(screen.queryByTestId("raw-token")).toBeNull();
  });
});
