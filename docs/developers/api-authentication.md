# Supplier API authentication

Mediloop supplier integrations authenticate with **machine API keys** issued from the supplier workspace.

## API keys

- Prefix: `mlp_live_`
- Shown **once** at creation; only a hash is stored server-side
- Scoped per supplier tenant (`seller_tenant_id`)
- Revocable from the seller dashboard

## Authorization header

```bash
curl \
  -H "Authorization: Bearer mlp_live_xxx" \
  https://api.mediloop.com/api/supplier/v1/catalog/products
```

## Scopes

| Scope | Access |
|-------|--------|
| `supplier.catalog.read` | List catalog products |
| `supplier.catalog.write` | Import / update catalog |
| `supplier.stock.read` | Reserved for future read endpoints |
| `supplier.stock.write` | Bulk stock updates |
| `supplier.orders.read` | Read marketplace orders for your tenant |
| `supplier.webhooks.manage` | Reserved for programmatic webhook management |

Session-based seller workspace routes (`/api/marketplace/seller/*`) use JWT + active tenant context instead of API keys.

## Security

- Keys are SHA-256 hashed at rest
- Tenant isolation is enforced on every query
- Scope validation runs on every supplier v1 endpoint
- No clinical, prescription, or payout data is exposed through supplier APIs
