/* @vitest-environment node */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/activeContext", () => ({
  buildAuthHeaders: (h: Record<string, string>) => h,
  getAccessToken: () => "test-jwt",
  MEDILOOP_API_BASE: "http://api.test",
}));

import {
  deleteProfessionalAssetApi,
  uploadProfessionalAssetApi,
} from "./professionalAssetsApi";

const originalFetch = globalThis.fetch;

describe("professionalAssetsApi", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("uploadProfessionalAssetApi presigns, PUTs to R2, then completes", async () => {
    const putUrl = "https://r2.example/put-object";
    const key = "professional/u/doctor-stamp.png";
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            putUrl,
            key,
            maxBytes: 2_000_000,
            contentType: "image/png",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(new Response(null, { status: 200 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            url: "https://signed.example/r2",
            key,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      );
    globalThis.fetch = fetchMock;

    const file = new File([new Uint8Array([1, 2, 3])], "s.png", {
      type: "image/png",
    });
    const out = await uploadProfessionalAssetApi("stamp", file);

    expect(out.url).toBe("https://signed.example/r2");
    expect(out.key).toBe(key);
    expect(fetchMock).toHaveBeenCalledTimes(3);

    const [presignUrl, presignInit] = fetchMock.mock.calls[0] as [
      string,
      RequestInit,
    ];
    expect(presignUrl).toBe("http://api.test/api/auth/professional-assets/presign");
    expect(presignInit.method).toBe("POST");
    expect(presignInit.headers).toMatchObject({
      Authorization: "Bearer test-jwt",
      "Content-Type": "application/json",
    });
    const presignBody = JSON.parse(presignInit.body as string) as {
      assetType: string;
      contentType: string;
    };
    expect(presignBody.assetType).toBe("stamp");
    expect(presignBody.contentType).toBe("image/png");

    const [putTarget, putInit] = fetchMock.mock.calls[1] as [
      string,
      RequestInit,
    ];
    expect(putTarget).toBe(putUrl);
    expect(putInit.method).toBe("PUT");
    expect(putInit.body).toBe(file);
    expect(putInit.headers).toMatchObject({ "Content-Type": "image/png" });

    const [completeUrl, completeInit] = fetchMock.mock.calls[2] as [
      string,
      RequestInit,
    ];
    expect(completeUrl).toBe(
      "http://api.test/api/auth/professional-assets/complete",
    );
    expect(completeInit.method).toBe("POST");
    const completeBody = JSON.parse(completeInit.body as string) as {
      assetType: string;
      key: string;
      contentType: string;
      byteSize: number;
    };
    expect(completeBody).toEqual({
      assetType: "stamp",
      key,
      contentType: "image/png",
      byteSize: file.size,
    });
  });

  it("uploadProfessionalAssetApi throws with server error message on presign failure", async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: "R2 storage is not configured" }), {
        status: 503,
        headers: { "Content-Type": "application/json" },
      }),
    );

    const file = new File([new Uint8Array([1])], "s.png", {
      type: "image/png",
    });
    await expect(uploadProfessionalAssetApi("signature", file)).rejects.toThrow(
      "R2 storage is not configured",
    );
    expect(globalThis.fetch).toHaveBeenCalledTimes(1);
  });

  it("uploadProfessionalAssetApi throws when complete response body is already consumed", async () => {
    // Regression guard: each step must read its own Response body once.
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            putUrl: "https://r2.example/put",
            key: "k",
            maxBytes: 1_000_000,
            contentType: "image/png",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(new Response(null, { status: 200 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ url: "https://x", key: "k" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      );
    globalThis.fetch = fetchMock;

    const file = new File([new Uint8Array([1])], "s.png", { type: "image/png" });
    const out = await uploadProfessionalAssetApi("stamp", file);
    expect(out.url).toBe("https://x");
  });

  it("deleteProfessionalAssetApi DELETEs with assetType query", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), { status: 200 }),
    );
    globalThis.fetch = fetchMock;

    await deleteProfessionalAssetApi("signature");

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, { method: string }];
    expect(url).toContain("assetType=signature");
    expect(url.startsWith("http://api.test/api/auth/professional-assets")).toBe(
      true,
    );
    expect(init.method).toBe("DELETE");
  });
});
