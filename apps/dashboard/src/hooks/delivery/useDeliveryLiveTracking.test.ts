/* @vitest-environment jsdom */
import { describe, expect, it } from "vitest";
import { isDeliveryStatusActiveForTracking } from "./useDeliveryLiveTracking";

describe("isDeliveryStatusActiveForTracking", () => {
  it("requires confirmed assignment when assigned", () => {
    expect(isDeliveryStatusActiveForTracking("assigned", false)).toBe(false);
    expect(isDeliveryStatusActiveForTracking("assigned", true)).toBe(true);
  });

  it("disables after delivered", () => {
    expect(isDeliveryStatusActiveForTracking("delivered", true)).toBe(false);
  });

  it("allows in_transit", () => {
    expect(isDeliveryStatusActiveForTracking("in_transit", true)).toBe(true);
  });
});
