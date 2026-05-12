/**
 * Regression test for the circular-import freeze that bricked the pharmacy
 * dashboard.
 *
 * The bug:
 *   - `src/components/dashboard/views/index.ts` re-exported `PharmacyView`
 *     from `../PharmacyView` (the wrapper file).
 *   - `src/components/dashboard/PharmacyView.tsx` imported its target as
 *     `import { PharmacyView as OriginalPharmacyView } from "./views"`.
 *   - That made `OriginalPharmacyView` = the wrapper itself → the wrapper
 *     rendered the wrapper rendered the wrapper… → infinite recursion → React
 *     either threw `Maximum update depth exceeded` or hung the JS thread
 *     (which is what manifested as the "blank dashboard, profile fetch
 *     pending" freeze).
 *
 * We pin down the fix at the file-system / source-text level rather than via
 * dynamic `import()`, because pulling the real `PharmacyView` graph in jsdom
 * would need every Recoil/React Query/Router provider mocked. Static checks
 * are also cheaper and catch the regression unambiguously.
 */

import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const REPO_ROOT = resolve(__dirname, "..", "..", "..");
const wrapperPath = resolve(REPO_ROOT, "src/components/dashboard/PharmacyView.tsx");
const barrelPath = resolve(REPO_ROOT, "src/components/dashboard/views/index.ts");
const realComponentPath = resolve(
  REPO_ROOT,
  "src/components/dashboard/views/PharmacyView.tsx",
);

describe("PharmacyView barrel export — circular-import regression", () => {
  it("the wrapper file at dashboard/PharmacyView.tsx no longer exists", () => {
    expect(existsSync(wrapperPath)).toBe(false);
  });

  it("the real PharmacyView component file is in place", () => {
    expect(existsSync(realComponentPath)).toBe(true);
  });

  it("the views barrel imports PharmacyView from ./PharmacyView (not ../PharmacyView)", () => {
    const src = readFileSync(barrelPath, "utf8");
    expect(src).toMatch(/from\s+['"]\.\/PharmacyView['"]/);
    expect(src).not.toMatch(/from\s+['"]\.\.\/PharmacyView['"]/);
  });

  it("the real component does NOT import from ./views (would recreate the cycle)", () => {
    const src = readFileSync(realComponentPath, "utf8");
    expect(src).not.toMatch(/from\s+['"]\.\.\/views['"]/);
    expect(src).not.toMatch(/from\s+['"]\.\/views['"]/);
  });
});
