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

  it("uploadProfessionalAssetApi POSTs JSON with base64 and returns url and key", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          ok: true,
          url: "https://signed.example/r2",
          key: "professional/u/doctor-stamp.png",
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
    expect(out.key).toBe("professional/u/doctor-stamp.png");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [
      string,
      { method: string; body: string; headers: Record<string, string> },
    ];
    expect(url).toBe("http://api.test/api/auth/professional-assets");
    expect(init.method).toBe("POST");
    expect(init.headers["Authorization"]).toBe("Bearer test-jwt");
    const body = JSON.parse(init.body) as {
      assetType: string;
      contentType: string;
      dataBase64: string;
    };
    expect(body.assetType).toBe("stamp");
    expect(body.contentType).toBe("image/png");
    expect(body.dataBase64).toBeTruthy();
  });

  it("uploadProfessionalAssetApi throws with server error message on failure", async () => {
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
