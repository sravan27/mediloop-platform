import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { safeMarketplaceReturnTo } from "../../../backend/modules/marketplace/utils/safeMarketplaceReturnTo.ts";

Deno.test("safeMarketplaceReturnTo - returns null for unsafe paths", () => {
  assertEquals(safeMarketplaceReturnTo("https://evil.com"), null);
  assertEquals(safeMarketplaceReturnTo("//evil.com"), null);
  assertEquals(safeMarketplaceReturnTo("javascript:alert(1)"), null);
});

Deno.test("safeMarketplaceReturnTo - accepts allowed marketplace paths", () => {
  assertEquals(safeMarketplaceReturnTo("/products"), "/products");
  assertEquals(safeMarketplaceReturnTo("/products/item-1"), "/products/item-1");
  assertEquals(safeMarketplaceReturnTo("/account"), "/account");
});
