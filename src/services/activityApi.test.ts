/* @vitest-environment node */
import { describe, expect, it } from "vitest";
import { mapMeActivityRow } from "./activityApi";

describe("activityApi", () => {
  it("mapMeActivityRow maps API rows into Activity shape", () => {
    const a = mapMeActivityRow({
      id: "550e8400-e29b-41d4-a716-446655440000",
      user_id: "user-1",
      type: "connection",
      title: "Connected",
      description: "You joined",
      timestamp: "2026-05-09T12:00:00.000Z",
      read: false,
      metadata: { foo: 1 },
    });
    expect(a.id).toBe("550e8400-e29b-41d4-a716-446655440000");
    expect(a.type).toBe("connection");
    expect(a.read).toBe(false);
    expect(a.metadata?.foo).toBe(1);
    expect(String(a.timestamp)).toContain("2026");
  });
});
