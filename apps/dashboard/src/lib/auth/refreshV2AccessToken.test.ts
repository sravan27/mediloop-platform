import { afterEach, describe, expect, it, vi } from "vitest";
import { refreshV2AccessToken } from "./refreshV2AccessToken";

vi.mock("@/lib/authClientV2", () => ({
  authClientV2: {
    refreshToken: vi.fn(),
  },
}));

import { authClientV2 } from "@/lib/authClientV2";

function mockStorage(tokens: Record<string, string>) {
  const store = new Map(Object.entries(tokens));
  (globalThis as { window: Window }).window = {
    localStorage: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
      removeItem: (key: string) => {
        store.delete(key);
      },
      clear: () => store.clear(),
      key: () => null,
      length: store.size,
    },
    dispatchEvent: vi.fn(),
  } as unknown as Window;
  return store;
}

describe("refreshV2AccessToken", () => {
  afterEach(() => {
    Reflect.deleteProperty(globalThis, "window");
    vi.resetAllMocks();
  });

  it("returns no_token when storage is empty", async () => {
    mockStorage({});
    const result = await refreshV2AccessToken();
    expect(result).toEqual({ ok: false, reason: "no_token" });
  });

  it("persists a rotated access token on success", async () => {
    const store = mockStorage({
      mediloop_refresh_token: "refresh-abc",
      mediloop_access_token: "old-access",
    });
    vi.mocked(authClientV2.refreshToken).mockResolvedValue({
      success: true,
      message: "ok",
      data: { accessToken: "new-access" },
    });

    const result = await refreshV2AccessToken();
    expect(result).toEqual({ ok: true, accessToken: "new-access" });
    expect(store.get("mediloop_access_token")).toBe("new-access");
  });
});
