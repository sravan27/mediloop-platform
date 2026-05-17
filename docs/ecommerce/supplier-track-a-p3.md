# Supplier Portal Track A — P3 (minimal web UI)

Minimal supplier-facing UI in **`apps/dashboard`** (not a separate app): reuses auth-v2, active context headers, and UI primitives.

## Placement

| Choice | Rationale |
|--------|-----------|
| `apps/dashboard` `/supplier/*` | Smallest safe option — no new Vite app; mirrors pharmacy `/pharmacy/supplier-orders` pattern |
| Not `apps/supplier-portal` | Deferred until multi-app deploy/subdomain is required (RFC P6) |

## Routes

| Path | Screen |
|------|--------|
| `/supplier/orders` | Inbound PO list |
| `/supplier/orders/:orderId` | Detail + acknowledge / ship / cancel |

Protected by `SUPPLIER_PORTAL_ROLES` (`supplier_admin`, `supplier_staff`) via `SupplierLayout` + `ProtectedRoute`. Login redirect: `getDashboardRouteByRole` → `/supplier/orders`.

## API client

`apps/dashboard/src/services/supplierApi.ts` → existing backend `/api/supplier/orders*`.

## Out of scope

- Supplier catalog upload
- Marketplace seller / public checkout
- Full supplier portal shell (team settings, catalog)

## Tests

```bash
npm run test:dashboard -- src/pages/supplier src/lib/supplier
```
