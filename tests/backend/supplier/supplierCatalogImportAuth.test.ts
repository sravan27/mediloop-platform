import { assertEquals, assertRejects } from "jsr:@std/assert";
import { resolveCatalogImportPrincipal } from "../../../backend/modules/supplier/routes/supplierCatalogImportAuth.ts";
import { PrescriptionServiceError } from "../../../backend/modules/prescriptions/services/errors.ts";
import type { SupplierApiKeyRepository } from "../../../backend/modules/supplier/repositories/supplierApiKeyRepository.ts";
import { SupplierApiKeyService } from "../../../backend/modules/supplier/services/supplierApiKeyService.ts";
import { hashSupplierApiKey } from "../../../backend/modules/supplier/utils/supplierApiKeyCrypto.ts";
import type { SupplierActor } from "../../../backend/modules/supplier/types/supplierActor.ts";
import type { SupplierApiKeyScope } from "../../../backend/modules/supplier/types/supplierApiKey.ts";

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

class InMemoryKeyRepo {
  private rows = new Map<string, {
    id: string;
    supplierTenantId: string;
    scopes: SupplierApiKeyScope[];
    status: "active" | "revoked";
    revokedAt: string | null;
  }>();
  private seq = 1;

  async create(input: {
    supplierTenantId: string;
    name: string;
    apiKeyHash: string;
    scopes: SupplierApiKeyScope[];
    createdByUserId: string | null;
  }) {
    const id = `00000000-0000-4000-8000-${String(this.seq++).padStart(12, "0")}`;
    this.rows.set(input.apiKeyHash, {
      id,
      supplierTenantId: input.supplierTenantId,
      scopes: input.scopes,
      status: "active",
      revokedAt: null,
    });
    return {
      id,
      supplierTenantId: input.supplierTenantId,
      name: input.name,
      scopes: input.scopes,
      status: "active" as const,
      revokedAt: null,
      lastUsedAt: null,
      createdByUserId: input.createdByUserId,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  }

  async verifyApiKey(apiKeyHash: string) {
    const row = this.rows.get(apiKeyHash);
    if (!row || row.status !== "active" || row.revokedAt) return null;
    return {
      apiKeyId: row.id,
      supplierTenantId: row.supplierTenantId,
      scopes: row.scopes,
    };
  }

  async revoke(keyId: string, supplierTenantId: string) {
    for (const [hash, row] of this.rows.entries()) {
      if (row.id === keyId && row.supplierTenantId === supplierTenantId && row.status === "active") {
        row.status = "revoked";
        row.revokedAt = new Date().toISOString();
        this.rows.set(hash, row);
        return {
          id: row.id,
          supplierTenantId: row.supplierTenantId,
          name: "revoked",
          scopes: row.scopes,
          status: "revoked" as const,
          revokedAt: row.revokedAt,
          lastUsedAt: null,
          createdByUserId: null,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
      }
    }
    return null;
  }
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

Deno.test(
  "end-to-end flow: create key -> active import auth -> revoke -> same raw key blocked",
  testOpts,
  async () => {
    const repo = new InMemoryKeyRepo();
    const service = new SupplierApiKeyService(
      repo as unknown as SupplierApiKeyRepository,
      {
        findByTenantId: async () => ({
          tenantId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
          legalName: "Supplier A",
          tradingName: null,
          status: "active",
          createdAt: "",
          updatedAt: "",
        }),
      } as never,
    );
    const actor: SupplierActor = {
      userId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      role: "supplier_admin",
      supplierTenantId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      membershipId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
    };

    // 1) API key is created
    const created = await service.createKey(actor, {
      name: "import-bot",
      scopes: ["supplier.catalog.import"],
    });
    assertEquals(created.key.status, "active");
    assertEquals(created.apiKey.startsWith("mlsup_"), true);

    // 2) Key works while active
    const okCtx = makeCtx(`Bearer ${created.apiKey}`);
    const principal = await resolveCatalogImportPrincipal(
      okCtx as never,
      "supplier.catalog.import",
      repo as unknown as SupplierApiKeyRepository,
    );
    assertEquals(principal.authMode, "api_key");
    assertEquals(principal.supplierTenantId, actor.supplierTenantId);

    // 3) Key is revoked
    await service.revokeKey(actor, created.key.id);

    // 4/5) Same raw key cannot import anymore => invalid_api_key / unauthorized
    const blockedErr = await assertRejects(
      () =>
        resolveCatalogImportPrincipal(
          okCtx as never,
          "supplier.catalog.import",
          repo as unknown as SupplierApiKeyRepository,
        ),
      PrescriptionServiceError,
    );
    assertEquals(blockedErr.status, 401);
    assertEquals(blockedErr.code, "invalid_api_key");

    // Sanity: same raw key resolves to stored hash format
    const hashed = await hashSupplierApiKey(created.apiKey);
    assertEquals(hashed.length, 64);
  },
);

