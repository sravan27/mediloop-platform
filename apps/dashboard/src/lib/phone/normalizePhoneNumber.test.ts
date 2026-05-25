import { describe, expect, it } from "vitest";
import {
  normalizePhoneInputValue,
  normalizePhoneNumber,
} from "./normalizePhoneNumber";

describe("normalizePhoneNumber", () => {
  it("returns null for empty input", () => {
    expect(normalizePhoneNumber("")).toBeNull();
    expect(normalizePhoneNumber("   ")).toBeNull();
  });

  it("collapses internal whitespace", () => {
    expect(normalizePhoneNumber("621  123 456")).toBe("621 123 456");
  });

  it("strips duplicate plus prefixes", () => {
    expect(normalizePhoneNumber("++352621123456")).toBe("+352621123456");
  });

  it("normalizePhoneInputValue returns empty string instead of null", () => {
    expect(normalizePhoneInputValue(undefined)).toBe("");
  });
});
