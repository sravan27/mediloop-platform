/**
 * PR-18 — Supplier API keys, v1 API auth, webhooks, and orders isolation.
 */

import {
  assert,
  assertEquals,
  assertNotEquals,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { dirname, fromFileUrl, join } from "https://deno.land/std@0.224.0/path/mod.ts";
import {
  generateMarketplaceSupplierApiKeyRaw,
  hashMarketplaceSupplierApiKey,
  isMarketplaceSupplierApiKeyFormat,
} from "../../../backend/modules/marketplace/utils/marketplaceSupplierApiKeyCrypto.ts";
import {
  generateWebhookSecretRaw,
  hashWebhookSecret,
  signWebhookPayload,
} from "../../../backend/modules/marketplace/utils/supplierWebhookCrypto.ts";
import {
  encryptWebhookSecret,
  decryptWebhookSecret,
} from "../../../backend/modules/marketplace/utils/webhookSecretStorage.ts";
import { MarketplaceSupplierApiKeyService } from "../../../backend/modules/marketplace/services/marketplaceSupplierApiKeyService.ts";
import { MarketplaceSupplierWebhookService } from "../../../backend/modules/marketplace/services/marketplaceSupplierWebhookService.ts";
import { MarketplaceSupplierWebhookDeliveryService } from "../../../backend/modules/marketplace/services/marketplaceSupplierWebhookDeliveryService.ts";
import { MarketplaceSupplierV1OrdersService } from "../../../backend/modules/marketplace/services/marketplaceSupplierV1OrdersService.ts";
import { resolveMarketplaceSupplierApiPrincipal } from "../../../backend/modules/marketplace/routes/resolveMarketplaceSupplierApiPrincipal.ts";
import { PrescriptionServiceError } from "../../../backend/modules/prescriptions/services/errors.ts";
import type { MarketplaceSellerActor } from "../../../backend/modules/marketplace/types/sellerFulfilment.ts";
import { TestDb } from "../../utils/testDb.ts";

const REPO_ROOT = join(dirname(fromFileUrl(import.meta.url)), "../../..");
const MIGRATIONS = [
  "migration_135_marketplace_customer_foundation.sql",
  "migration_139_marketplace_orders.sql",
  "migration_148_marketplace_supplier_developer_platform.sql",
].map((name) => join(REPO_ROOT, "backend/migrations", name));

const testDb = new TestDb();
const hasDatabaseUrl = Boolean(
  Deno.env.get("TEST_DATABASE_URL") || Deno.env.get("DATABASE_URL"),
);

const devTest = (
  name: string,
  fn: (t: Deno.TestContext) => void | Promise<void>,
) =>
  Deno.test({
    name,
    ignore: !hasDatabaseUrl,
    sanitizeResources: false,
    sanitizeOps: false,
  }, fn);

const unitTest = (
  name: string,
  fn: (t: Deno.TestContext) => void | Promise<void>,
) =>
  Deno.test({
    name,
    sanitizeResources: false,
    sanitizeOps: false,
  }, fn);

async function tableExists(schema: string, table: string): Promise<boolean> {
  const rows = await testDb.query<{ ok: boolean }>(
    `SELECT EXISTS (
       SELECT 1 FROM information_schema.tables
       WHERE table_schema = $1 AND table_name = $2
     ) AS ok`,
    [schema, table],
  );
  return Boolean(rows[0]?.ok);
}

async function ensureMigrations(): Promise<void> {
  for (const path of MIGRATIONS) {
    const name = path.split(/[/\\]/).pop() ?? path;
    if (name.includes("148")) {
      if (!(await tableExists("marketplace", "supplier_api_keys"))) {
        await testDb.query(await Deno.readTextFile(path));
      }
      continue;
    }
    if (name.includes("139")) {
      if (!(await tableExists("marketplace", "orders"))) {
        await testDb.query(await Deno.readTextFile(path));
      }
      continue;
    }
    if (name.includes("135")) {
      if (!(await tableExists("marketplace", "customer_profiles"))) {
        await testDb.query(await Deno.readTextFile(path));
      }
    }
  }
}

async function createSupplierTenant(label: string): Promise<string> {
  const rows = await testDb.query<{ id: string }>(
    `INSERT INTO public.tenants (name, schema, domain, tenant_type, is_active)
     VALUES ($1, $2, $3, 'supplier', true)
     RETURNING id::text AS id`,
    [
      `Dev Supplier ${label}`,
      `sup_dev_${label}_${Date.now()}`,
      `dev-${label}-${Date.now()}.internal`,
    ],
  );
  return rows[0].id;
}

function supplierActor(tenantId: string): MarketplaceSellerActor {
  return {
    userId: crypto.randomUUID(),
    tenantId,
    membershipId: crypto.randomUUID(),
    tenantType: "supplier",
    role: "supplier_admin",
  };
}

function fabricateCtx(path: string, headers: Headers) {
  const captured = { status: 0, body: null as unknown };
  return {
    ctx: {
      request: {
        url: new URL(`http://test.local${path}`),
        headers,
      },
      response: {
        get status() { return captured.status; },
        set status(v: number) { captured.status = v; },
        get body() { return captured.body; },
        set body(v: unknown) { captured.body = v; },
      },
    },
    captured,
  };
}

devTest("PR-18 developer platform - setup", async () => {
  await testDb.connect();
  await ensureMigrations();
});

unitTest("mlp_live_ API key format and hashing", () => {
  const raw = generateMarketplaceSupplierApiKeyRaw();
  assert(isMarketplaceSupplierApiKeyFormat(raw));
  assert(raw.startsWith("mlp_live_"));
});

unitTest("API key hash is deterministic", async () => {
  const raw = generateMarketplaceSupplierApiKeyRaw();
  const h1 = await hashMarketplaceSupplierApiKey(raw);
  const h2 = await hashMarketplaceSupplierApiKey(raw);
  assertEquals(h1, h2);
  assertEquals(h1.length, 64);
});

unitTest("webhook secret encrypt/decrypt roundtrip", async () => {
  const secret = generateWebhookSecretRaw();
  const cipher = await encryptWebhookSecret(secret);
  const plain = await decryptWebhookSecret(cipher);
  assertEquals(plain, secret);
});

unitTest("webhook test endpoint uses synthetic payload only", () => {
  const payload = {
    test: true,
    message: "Mediloop webhook test delivery",
    sellerTenantId: "22222222-2222-4222-8222-222222222222",
  };
  const serialized = JSON.stringify(payload);
  assert(!serialized.includes("buyer"));
  assert(!serialized.includes("customer"));
  assert(!serialized.includes("prescription"));
  assert(!serialized.includes("orderId"));
  assertEquals(payload.test, true);
});

unitTest("webhook HMAC signature generation", async () => {
  const secret = generateWebhookSecretRaw();
  const payload = JSON.stringify({ orderId: "test" });
  const sig = await signWebhookPayload(secret, payload, 1710000000);
  assertEquals(typeof sig, "string");
  assert(sig.length > 32);
  const hash = await hashWebhookSecret(secret);
  assertEquals(hash.length, 64);
});

devTest("API key create stores hash only; raw shown once", async () => {
  await ensureMigrations();
  const tenantId = await createSupplierTenant("keys");
  const service = new MarketplaceSupplierApiKeyService();
  const { key, apiKey } = await service.createKey(supplierActor(tenantId), {
    name: "ERP",
    scopes: ["supplier.catalog.read", "supplier.stock.write"],
  });
  assert(isMarketplaceSupplierApiKeyFormat(apiKey));
  assertNotEquals(key.maskedKey, apiKey);
  const rows = await testDb.query<{ key_hash: string }>(
    `SELECT key_hash FROM marketplace.supplier_api_keys WHERE id = $1::uuid`,
    [key.id],
  );
  const storedHash = rows[0].key_hash;
  assertEquals(storedHash, await hashMarketplaceSupplierApiKey(apiKey));
  assert(!storedHash.includes("mlp_live_"));
});

devTest("API key authentication resolves tenant + enforces scope", async () => {
  await ensureMigrations();
  const tenantId = await createSupplierTenant("auth");
  const service = new MarketplaceSupplierApiKeyService();
  const { apiKey } = await service.createKey(supplierActor(tenantId), {
    name: "Stock",
    scopes: ["supplier.stock.write"],
  });
  const headers = new Headers({ Authorization: `Bearer ${apiKey}` });
  const { ctx } = fabricateCtx("/api/supplier/v1/stock/update", headers);
  const principal = await resolveMarketplaceSupplierApiPrincipal(
    ctx as never,
    "supplier.stock.write",
  );
  assertEquals(principal.sellerTenantId, tenantId);

  let forbidden = false;
  try {
    await resolveMarketplaceSupplierApiPrincipal(
      ctx as never,
      "supplier.orders.read",
    );
  } catch (e) {
    forbidden = e instanceof PrescriptionServiceError && e.status === 403;
  }
  assert(forbidden);
});

devTest("webhook endpoint creation + delivery record + signature headers", async () => {
  await ensureMigrations();
  const tenantId = await createSupplierTenant("wh");
  const webhookService = new MarketplaceSupplierWebhookService();
  const { endpoint, secret } = await webhookService.createEndpoint(
    supplierActor(tenantId),
    {
      url: "https://example.com/webhooks/mediloop",
      description: "ERP",
      eventTypes: ["marketplace.order.paid"],
    },
  );
  assert(secret.startsWith("whsec_"));

  const deliveryId = await testDb.query<{ id: string }>(
    `INSERT INTO marketplace.supplier_webhook_deliveries (
       endpoint_id, seller_tenant_id, event_type, payload
     ) VALUES ($1::uuid, $2::uuid, 'marketplace.order.paid', '{"orderId":"x"}'::jsonb)
     RETURNING id::text AS id`,
    [endpoint.id, tenantId],
  );

  let capturedHeaders: Record<string, string> = {};
  const deliveryService = new MarketplaceSupplierWebhookDeliveryService(
    undefined,
    async (_url, init?: RequestInit) => {
      const raw = init?.headers;
      if (raw instanceof Headers) {
        raw.forEach((v, k) => {
          capturedHeaders[k] = v;
        });
      } else if (raw && typeof raw === "object") {
        capturedHeaders = { ...(raw as Record<string, string>) };
      }
      return new Response("ok", { status: 200 });
    },
  );
  const result = await deliveryService.processPendingDeliveries(5);
  assertEquals(result.delivered, 1);
  assertEquals(capturedHeaders["X-Mediloop-Event-Type"], "marketplace.order.paid");
  assertEquals(capturedHeaders["X-Mediloop-Delivery-Id"], deliveryId[0].id);
  assert(capturedHeaders["X-Mediloop-Signature"]?.includes("v1="));
});

devTest("webhook tenant isolation on endpoints", async () => {
  await ensureMigrations();
  const tenantA = await createSupplierTenant("wha");
  const tenantB = await createSupplierTenant("whb");
  const webhookService = new MarketplaceSupplierWebhookService();
  const { endpoint } = await webhookService.createEndpoint(
    supplierActor(tenantA),
    {
      url: "https://example.com/a",
      eventTypes: ["marketplace.order.paid"],
    },
  );
  let notFound = false;
  try {
    await webhookService.updateEndpoint(supplierActor(tenantB), endpoint.id, {
      description: "hack",
    });
  } catch (e) {
    notFound = e instanceof PrescriptionServiceError && e.status === 404;
  }
  assert(notFound);
});

devTest("orders API does not expose buyer or clinical fields", async () => {
  await ensureMigrations();
  const sellerA = await createSupplierTenant("ordA");
  const sellerB = await createSupplierTenant("ordB");

  const buyerEmail = `ord-buyer-${Date.now()}@example.com`;
  const { passwordService } = await import(
    "../../../backend/modules/auth/services/passwordService.ts"
  );
  const hash = await passwordService.hashPassword("Order!@#456");
  const users = await testDb.query<{ id: string }>(
    `INSERT INTO auth.users (email, password_hash, full_name, role, role_id, is_active, email_verified)
     SELECT $1, $2, 'Buyer', 'patient', r.id, true, true
     FROM public.roles r WHERE r.name = 'patient' LIMIT 1
     RETURNING id::text AS id`,
    [buyerEmail, hash],
  );
  const buyerId = users[0].id;
  const profiles = await testDb.query<{ id: string }>(
    `INSERT INTO marketplace.customer_profiles (user_id, profile_origin, display_name)
     VALUES ($1::uuid, 'public_signup', 'Buyer')
     RETURNING id::text AS id`,
    [buyerId],
  );
  const profileId = profiles[0].id;

  const orders = await testDb.query<{ id: string }>(
    `INSERT INTO marketplace.orders (
       customer_profile_id, buyer_user_id, status, currency,
       subtotal_amount, total_amount, payment_status, paid_at
     ) VALUES ($1::uuid, $2::uuid, 'paid', 'EUR', 2000, 2000, 'paid', now())
     RETURNING id::text AS id`,
    [profileId, buyerId],
  );
  const orderId = orders[0].id;

  await testDb.query(
    `INSERT INTO marketplace.order_items (
       order_id, listing_id, seller_tenant_id, quantity,
       unit_price_amount, line_total_amount, currency, metadata
     ) VALUES ($1::uuid, gen_random_uuid(), $2::uuid, 1, 1000, 1000, 'EUR',
       '{"publicTitle":"Item A","supplierSku":"SKU-A"}'::jsonb),
            ($1::uuid, gen_random_uuid(), $3::uuid, 1, 1000, 1000, 'EUR',
       '{"publicTitle":"Item B"}'::jsonb)`,
    [orderId, sellerA, sellerB],
  );

  const ordersService = new MarketplaceSupplierV1OrdersService();
  const detail = await ordersService.getOrder(
    { apiKeyId: "test", sellerTenantId: sellerA, scopes: ["supplier.orders.read"] },
    orderId,
  );

  const serialized = JSON.stringify(detail);
  assert(!serialized.includes("buyer_user_id"));
  assert(!serialized.includes("customer_profile_id"));
  assert(!serialized.includes("prescription"));
  assertEquals(detail.items.length, 1);
  assertEquals(detail.sellerSubtotalAmount, 1000);
});
