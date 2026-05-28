import { assertEquals, assertRejects } from "jsr:@std/assert";
import { resolveCatalogImportPrincipal } from "../../../backend/modules/supplier/routes/supplierCatalogImportAuth.ts";
import { PrescriptionServiceError } from "../../../backend/modules/prescriptions/services/errors.ts";
import type { SupplierApiKeyRepository } from "../../../backend/modules/supplier/repositories/supplierApiKeyRepository.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

function makeCtx(authHeader?: string): {
  request: { headers: Headers };
  state: Record<string, unknown>;
} {
  const headers = new Headers();
  if (authHeader) headers.set("Authorization", authHeader);
  return {
    request: { headers },
    state: {},
  };
}

Deno.test(
  "resolveCatalogImportPrincipal: revoked API key is blocked",
  testOpts,
  async () => {
    const ctx = makeCtx("Bearer mlsup_1234567890abcdef1234567890abcdef");
    const keyRepo = {
      verifyApiKey: async () => null,
    } as unknown as SupplierApiKeyRepository;

    const err = await assertRejects(
      () => resolveCatalogImportPrincipal(ctx as never, "supplier.catalog.import", keyRepo),
      PrescriptionServiceError,
    );

    assertEquals(err.status, 401);
    assertEquals(err.code, "invalid_api_key");
  },
);

Deno.test(
  "resolveCatalogImportPrincipal: missing import scope is blocked",
  testOpts,
  async () => {
    const ctx = makeCtx("Bearer mlsup_abcdefabcdefabcdefabcdefabcdefab");
    const keyRepo = {
      verifyApiKey: async () => ({
        apiKeyId: "key-1",
        supplierTenantId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        scopes: ["supplier.catalog.read"],
      }),
    } as unknown as SupplierApiKeyRepository;

    const err = await assertRejects(
      () => resolveCatalogImportPrincipal(ctx as never, "supplier.catalog.import", keyRepo),
      PrescriptionServiceError,
    );

    assertEquals(err.status, 403);
    assertEquals(err.code, "missing_api_key_scope");
  },
);

