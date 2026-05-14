/**
 * Pure helpers for persistNotificationAndPush (no DB).
 *
 * deno test --config backend/deno.json ../tests/backend/notificationPersistHelpers.test.ts
 */

import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  enrichNotificationDataWithScope,
  scopeInsertToDbColumns,
} from "../../backend/modules/notifications/services/persistNotificationAndPushHelpers.ts";

Deno.test("enrichNotificationDataWithScope adds scope_type", () => {
  const out = enrichNotificationDataWithScope(
    { type: "patient_connection_request", patient_id: "p1" },
    "professional_personal",
  );
  assertEquals(out.scope_type, "professional_personal");
  assertEquals(out.type, "patient_connection_request");
  assertEquals(out.patient_id, "p1");
});

Deno.test("scopeInsertToDbColumns professional_personal", () => {
  const c = scopeInsertToDbColumns({ kind: "professional_personal" });
  assertEquals(c.scope_type, "professional_personal");
  assertEquals(c.scope_tenant_id, null);
  assertEquals(c.workspace_kind, "professional_personal");
});

Deno.test("scopeInsertToDbColumns tenant", () => {
  const c = scopeInsertToDbColumns({
    kind: "tenant",
    scope_tenant_id: "t1",
    scope_membership_id: "m1",
  });
  assertEquals(c.scope_type, "tenant");
  assertEquals(c.scope_tenant_id, "t1");
  assertEquals(c.scope_membership_id, "m1");
});

Deno.test("scopeInsertToDbColumns personal_health", () => {
  const c = scopeInsertToDbColumns({
    kind: "personal_health",
    scope_tenant_id: "ph1",
    scope_membership_id: "mph1",
  });
  assertEquals(c.scope_type, "personal_health");
  assertEquals(c.workspace_kind, "personal_health");
});
