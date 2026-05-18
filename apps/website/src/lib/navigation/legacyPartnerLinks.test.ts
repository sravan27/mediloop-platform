import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const WEBSITE_SRC = join(import.meta.dirname, "../..");

function collectSourceFiles(dir: string, acc: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (name === "node_modules" || name.startsWith(".")) continue;
    const st = statSync(full);
    if (st.isDirectory()) {
      collectSourceFiles(full, acc);
    } else if (/\.(tsx?|jsx?)$/.test(name) && !name.endsWith(".test.ts")) {
      acc.push(full);
    }
  }
  return acc;
}

describe("legacy partner hashes", () => {
  it("does not use #/partner or #partner in website source", () => {
    const offenders: string[] = [];
    const legacyHref = /(?:href\s*=\s*|location\.href\s*=\s*)["']#\/partner["']/g;
    const legacyHashPartner = /(?:href\s*=\s*|location\.href\s*=\s*)["']#partner["']/g;
    for (const file of collectSourceFiles(WEBSITE_SRC)) {
      if (file.endsWith("providerNav.ts")) continue;
      const text = readFileSync(file, "utf8");
      if (legacyHref.test(text) || legacyHashPartner.test(text)) {
        offenders.push(file);
      }
    }
    expect(offenders, offenders.join("\n")).toEqual([]);
  });
});
