# Supplier Portal Track A — P2 (fulfil / shipment)

Supplier-side actions on pharmacy purchase orders already linked via `supplier_orders.supplier_id`.

## Endpoints

| Method | Path | Capability |
|--------|------|------------|
| POST | `/api/supplier/orders/:orderId/acknowledge` | `supplier.orders.fulfil` |
| POST | `/api/supplier/orders/:orderId/ship` | `supplier.orders.fulfil` |
| POST | `/api/supplier/orders/:orderId/cancel` | `supplier.orders.fulfil` |

Requires active supplier workspace (`supplier_tenants.status = active`) and supplier membership role (`supplier_admin` / `supplier_staff`). Pharmacist, doctor, and patient roles are rejected at the route layer.

## Status flow

```
submitted → acknowledged → shipped → (pharmacy receive) → partially_received | received
submitted | acknowledged → cancelled   (only if no line receipts)
```

Pharmacy receive (`POST /api/pharmacy/supplier-orders/:id/receive`) accepts `submitted`, `acknowledged`, `shipped`, and `partially_received`.

## Ship body (optional)

```json
{ "carrier": "DHL", "trackingNumber": "TRK-123" }
```

## Migration

`migration_090_supplier_order_fulfilment.sql` — adds `acknowledged_at`, `shipped_at`, `shipment_carrier`, `shipment_tracking_number`, extends status CHECK.

## Outbox / audit

- `stock.supplier_order_acknowledged` / `supplier.supplier_order_acknowledged`
- `stock.supplier_order_shipped` / `supplier.supplier_order_shipped`
- `stock.supplier_order_cancelled` / `supplier.supplier_order_cancelled`

Responses remain sanitized (no PHI, notes, prescription, QR, payment).

## Tests

```bash
cd backend && deno test ../tests/backend/supplier/ ../tests/backend/prescriptions/pharmacySupplierSubmitReceive.test.ts --allow-env --allow-read
```
