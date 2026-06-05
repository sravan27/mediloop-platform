# Supplier webhooks

Configure endpoints from the supplier workspace: `/api/marketplace/seller/webhooks`

A signing secret (`whsec_…`) is returned **once** when an endpoint is created.

## Delivery headers

Every delivery includes:

| Header | Description |
|--------|-------------|
| `X-Mediloop-Signature` | `t=<unix>,v1=<hmac_sha256_hex>` |
| `X-Mediloop-Event-Type` | Event name |
| `X-Mediloop-Delivery-Id` | Delivery UUID for idempotency |

Signature base string: `{timestamp}.{raw_json_body}` using HMAC SHA256 and your endpoint secret.

## Events

| Event | When |
|-------|------|
| `marketplace.order.paid` | Order payment confirmed |
| `marketplace.fulfilment.created` | Seller fulfilment created |
| `marketplace.fulfilment.accepted` | Seller accepted fulfilment |
| `marketplace.fulfilment.ready` | Order ready for pickup/shipment |
| `marketplace.return.requested` | Buyer opened a return |
| `marketplace.review.submitted` | Buyer submitted a review |
| `marketplace.stock.low` | Catalog quantity below threshold |
| `marketplace.stock.out` | Catalog became out of stock |

## Example payloads

### `marketplace.order.paid`

```json
{
  "orderId": "…",
  "currency": "EUR",
  "orderTotalAmount": 4599,
  "sellerSubtotalAmount": 2599,
  "lineCount": 2,
  "paidAt": "2026-06-01T12:00:00.000Z"
}
```

### `marketplace.fulfilment.ready`

```json
{
  "fulfilmentId": "…",
  "orderId": "…",
  "status": "ready_for_pickup"
}
```

### `marketplace.return.requested`

```json
{
  "returnRequestId": "…",
  "orderId": "…",
  "reason": "damaged",
  "itemCount": 1
}
```

## Signature verification

### Node.js / TypeScript

```typescript
import { createHmac, timingSafeEqual } from "node:crypto";

function verifyMediloopSignature(
  rawBody: string,
  signatureHeader: string,
  secret: string,
  toleranceSec = 300,
): boolean {
  const parts = Object.fromEntries(
    signatureHeader.split(",").map((p) => p.trim().split("=") as [string, string]),
  );
  const t = Number(parts.t);
  const v1 = parts.v1;
  if (!t || !v1) return false;
  if (Math.abs(Math.floor(Date.now() / 1000) - t) > toleranceSec) return false;
  const expected = createHmac("sha256", secret)
    .update(`${t}.${rawBody}`)
    .digest("hex");
  return timingSafeEqual(Buffer.from(v1), Buffer.from(expected));
}
```

### Python

```python
import hmac
import hashlib
import time

def verify_mediloop_signature(raw_body: str, signature_header: str, secret: str) -> bool:
    parts = dict(p.split("=", 1) for p in signature_header.split(","))
    t = int(parts["t"])
    v1 = parts["v1"]
    if abs(int(time.time()) - t) > 300:
        return False
    signed = f"{t}.{raw_body}".encode()
    expected = hmac.new(secret.encode(), signed, hashlib.sha256).hexdigest()
    return hmac.compare_digest(v1, expected)
```

## Retries

Failed deliveries retry with exponential backoff (up to 8 attempts). Delivery history is stored server-side; there is no webhook explorer UI in this release.
