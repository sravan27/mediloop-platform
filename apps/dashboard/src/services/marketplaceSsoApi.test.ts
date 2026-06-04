/* @vitest-environment jsdom */
import { describe, expect, it, vi, beforeEach } from "vitest";
import {
  openMarketplaceSso,
  requestMarketplaceSsoLink,
  safeMarketplaceReturnTo,
  submitFormPost,
} from "./marketplaceSsoApi";

describe("marketplaceSsoApi", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("normalizes invalid returnTo", () => {
    expect(safeMarketplaceReturnTo("https://evil.com")).toBe("/products");
    expect(safeMarketplaceReturnTo("/products/abc")).toBe("/products/abc");
  });

  it("requestMarketplaceSsoLink returns redirect_url", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          redirect_url: "http://localhost:3004/auth/callback?code=abc&state=xyz",
          code_ttl_seconds: 90,
        }),
      }),
    );

    const result = await requestMarketplaceSsoLink({
      apiBase: "http://localhost:8000",
      accessToken: "token",
      redirectUri: "http://localhost:3004/auth/callback",
      codeChallenge: "challenge",
      returnTo: "/products",
      state: "state-1",
    });

    expect(result.redirect_url).toContain("/auth/callback");
    expect(result.redirect_url).toContain("code=abc");
  });

  it("openMarketplaceSso posts to sso-complete with verifier", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          redirect_url: "http://localhost:3004/auth/callback?code=abc&state=xyz",
        }),
      }),
    );

    const forms: HTMLFormElement[] = [];
    const appendSpy = vi
      .spyOn(document.body, "appendChild")
      .mockImplementation((node) => {
        if (node instanceof HTMLFormElement) forms.push(node);
        return node;
      });

    await openMarketplaceSso({
      returnTo: "/products",
      apiBase: "http://localhost:8000",
      getAccessToken: () => "dashboard-token",
      createPkcePair: async () => ({
        codeVerifier: "verifier-123",
        codeChallenge: "challenge-123",
      }),
      redirectUri: "http://localhost:3004/auth/callback",
      ssoCompleteUrl: "http://localhost:3004/auth/sso-complete",
    });

    expect(forms.length).toBeGreaterThan(0);
    const form = forms[0];
    expect(form.action).toContain("/auth/sso-complete");
    expect(form.method).toBe("post");
    const redirectInput = form.querySelector('input[name="redirect_url"]') as HTMLInputElement;
    expect(redirectInput?.value).toContain("code=abc");
    appendSpy.mockRestore();
  });

  it("submitFormPost creates a POST form", () => {
    const appendSpy = vi.spyOn(document.body, "appendChild");
    submitFormPost("http://localhost:3004/auth/sso-complete", {
      redirect_url: "http://localhost:3004/auth/callback?code=x",
      code_verifier: "v",
    });
    expect(appendSpy).toHaveBeenCalled();
    const form = appendSpy.mock.calls[0][0] as HTMLFormElement;
    expect(form.method).toBe("post");
    expect(form.action).toContain("/auth/sso-complete");
  });
});
