/**
 * requireRole must honor active workspace membership role (Option C).
 */

import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { effectiveRoleForRequest } from "../../../backend/modules/auth/middleware/roleMiddleware.ts";

Deno.test("effectiveRoleForRequest prefers activeContext.tenantRole", () => {
  const ctx = {
    state: {
      user: { role: "patient" },
      activeContext: {
        tenantId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        membershipId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
        tenantRole: "pharmacist",
        source: "request_headers" as const,
      },
    },
  };

  assertEquals(effectiveRoleForRequest(ctx as never), "pharmacist");
});

Deno.test("effectiveRoleForRequest falls back to JWT role", () => {
  const ctx = {
    state: {
      user: { role: "pharmacy_owner" },
    },
  };

  assertEquals(effectiveRoleForRequest(ctx as never), "pharmacy_owner");
});
