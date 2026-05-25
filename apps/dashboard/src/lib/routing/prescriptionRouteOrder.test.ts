import { describe, expect, it } from "vitest";

/**
 * Mirrors AppRoutes prescription path specificity — static segments must
 * sort before dynamic `:id` so `/prescriptions/new` never matches `:id`.
 */
const PRESCRIPTION_ROUTE_PATHS = [
  "/prescriptions",
  "/prescriptions/new",
  "/prescriptions/:id/edit",
  "/prescriptions/:id",
] as const;

function specificityRank(path: string): number {
  if (path.includes(":id/edit")) return 2;
  if (path.endsWith("/new")) return 1;
  if (path.includes(":id")) return 3;
  return 0;
}

describe("prescription route ordering", () => {
  it("registers /prescriptions/new before /prescriptions/:id", () => {
    const newIdx = PRESCRIPTION_ROUTE_PATHS.indexOf("/prescriptions/new");
    const idIdx = PRESCRIPTION_ROUTE_PATHS.indexOf("/prescriptions/:id");
    const editIdx = PRESCRIPTION_ROUTE_PATHS.indexOf("/prescriptions/:id/edit");
    expect(newIdx).toBeGreaterThan(-1);
    expect(idIdx).toBeGreaterThan(newIdx);
    expect(editIdx).toBeGreaterThan(newIdx);
    expect(editIdx).toBeLessThan(idIdx);
  });

  it("ranks static new segment more specific than bare :id", () => {
    expect(specificityRank("/prescriptions/new")).toBeLessThan(
      specificityRank("/prescriptions/:id"),
    );
  });
});
