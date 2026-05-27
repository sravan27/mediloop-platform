import { describe, expect, it } from "vitest";
import {
  clearSessionHydrationCache,
  getLastHydratedSessionKey,
  markSessionHydrated,
  runThrottledHydrate,
  wasSessionHydratedRecently,
} from "./sessionHydration";

describe("sessionHydration", () => {
  it("throttles repeat hydrates for the same session key", async () => {
    clearSessionHydrationCache();
    let calls = 0;
    const hydrate = async () => {
      calls += 1;
      return true;
    };

    await runThrottledHydrate("u-1", "tok-1", hydrate);
    await runThrottledHydrate("u-1", "tok-1", hydrate);

    expect(calls).toBe(1);
    expect(getLastHydratedSessionKey()).toBe("u-1|tok-1");
    expect(wasSessionHydratedRecently()).toBe(true);
  });

  it("re-hydrates when the access token changes", async () => {
    clearSessionHydrationCache();
    let calls = 0;
    const hydrate = async () => {
      calls += 1;
      return true;
    };

    await runThrottledHydrate("u-1", "tok-1", hydrate);
    await runThrottledHydrate("u-1", "tok-2", hydrate);

    expect(calls).toBe(2);
    markSessionHydrated("u-1", "tok-2");
    expect(getLastHydratedSessionKey()).toBe("u-1|tok-2");
  });
});
