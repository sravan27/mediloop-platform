/**
 * Pure helpers for scoped notification INSERTs (no DB / env).
 * Used by `persistNotificationAndPush.ts` and Deno unit tests.
 */

export type NotificationScopeInsert =
  | { kind: "professional_personal"; workspace_kind?: string }
  | {
    kind: "tenant";
    scope_tenant_id: string;
    scope_membership_id: string | null;
    workspace_kind?: string;
  }
  | {
    kind: "personal_health";
    scope_tenant_id: string;
    scope_membership_id: string;
    workspace_kind?: string;
  };

/** Merge `scope_type` into notification `data` for API/WS consumers. */
export function enrichNotificationDataWithScope(
  data: Record<string, unknown>,
  scope_type: string,
): Record<string, unknown> {
  return { ...data, scope_type };
}

export function scopeInsertToDbColumns(scope: NotificationScopeInsert): {
  scope_type: string;
  scope_tenant_id: string | null;
  scope_membership_id: string | null;
  workspace_kind: string;
} {
  switch (scope.kind) {
    case "professional_personal":
      return {
        scope_type: "professional_personal",
        scope_tenant_id: null,
        scope_membership_id: null,
        workspace_kind: scope.workspace_kind ?? "professional_personal",
      };
    case "tenant":
      return {
        scope_type: "tenant",
        scope_tenant_id: scope.scope_tenant_id,
        scope_membership_id: scope.scope_membership_id,
        workspace_kind: scope.workspace_kind ?? "tenant",
      };
    case "personal_health":
      return {
        scope_type: "personal_health",
        scope_tenant_id: scope.scope_tenant_id,
        scope_membership_id: scope.scope_membership_id,
        workspace_kind: scope.workspace_kind ?? "personal_health",
      };
  }
}
