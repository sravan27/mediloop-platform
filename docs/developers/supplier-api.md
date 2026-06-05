# Supplier API (v1)

Base path: `/api/supplier/v1`

Authentication: [API authentication](./api-authentication.md)

## Catalog

### List products

`GET /api/supplier/v1/catalog/products`

Query: `status`, `availabilityStatus`, `limit`, `offset`

### Import products

`POST /api/supplier/v1/catalog/products/import`

Reuses the B2B catalog import engine (idempotent by `supplierSku`).

```json
{
  "items": [
    {
      "supplierSku": "SKU-001",
      "title": "Vitamin D 1000 IU",
      "category": "Supplements",
      "productType": "parapharmacy",
      "unitPrice": 12.99,
      "availableQuantity": 120
    }
  ]
}
```

### Update product

`PATCH /api/supplier/v1/catalog/products/:productId`

```json
{
  "displayName": "Vitamin D 1000 IU — 90 caps",
  "availableQuantity": 80
}
```

## Stock

### Bulk stock update

`POST /api/supplier/v1/stock/update`

Uses the PR-6 stock synchronization engine (no duplicate inventory subsystem).

```json
{
  "items": [
    {
      "supplierSku": "SKU-001",
      "availableQuantity": 25,
      "availabilityStatus": "available"
    }
  ]
}
```

## Orders (read-only)

### List orders

`GET /api/supplier/v1/orders`

Returns paid/awaiting-payment orders that include your seller lines. No buyer PII or clinical fields.

### Get order

`GET /api/supplier/v1/orders/:orderId`

Includes your line items and fulfilment status for the order.
