# Supplier Portal Track A — P4 (B2B catalogue foundation)

Wholesaler SKU management scoped to active supplier tenant. **Not** public marketplace.

## Schema (`migration_091`)

Table `b2b_supplier_products`:

- `supplier_tenant_id` → `supplier_tenants`
- Optional `medication_catalog_id` → `medication_catalog`
- `supplier_sku`, `display_name`, `description`
- `unit_price`, `currency`, `minimum_order_quantity`, `pack_size`
- `availability_status`, `regulatory_type`
- `visibility` locked to `b2b_supplier_catalogue` (CHECK)
- `status`: draft | active | suspended | discontinued

## API

| Method | Path | Capability |
|--------|------|------------|
| GET | `/api/supplier/products` | `supplier.catalog.read` |
| POST | `/api/supplier/products` | `supplier.catalog.manage` (admin only) |
| GET | `/api/supplier/products/:productId` | `supplier.catalog.read` |
| PATCH | `/api/supplier/products/:productId` | `supplier.catalog.manage` (admin only) |

Audit: `supplier.catalog_product_created`, `supplier.catalog_product_updated`.

## Compliance

- Rejects `visibility != b2b_supplier_catalogue` and `marketplaceVisible: true`
- Rx regulation types are B2B reference only (no public listing path in this PR)
- Sanitized DTO — no patient/prescription/adherence/payment/delivery fields

## Dashboard UI

- `/supplier/products` — list
- `/supplier/products/new` — create (admin)
- `/supplier/products/:productId` — view/edit

## Tests

```bash
cd backend && deno test ../tests/backend/supplier/ --allow-env --allow-read
npm run test:dashboard -- src/pages/supplier/SupplierProductsPage.test.tsx src/lib/supplier/supplierProductCopy.ts
```
