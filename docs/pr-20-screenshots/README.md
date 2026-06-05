# PR-20 UI harmonization screenshots

Before/after captures for the five flows requested before merge.

## Screenshots

| Screen | Before | After |
|--------|--------|-------|
| Product detail — Reviews tab | `before/01-product-reviews-tab.png` | `after/01-product-reviews-tab.png` |
| Saved products | `before/02-saved-products.png` | `after/02-saved-products.png` |
| Cart | `before/03-cart.png` | `after/03-cart.png` |

**Cart** uses the site header + right-hand `Sheet` drawer (same pattern as the website), with the shared `@mediloop/ui` `ShoppingCartPreview` / `CartLineItem` components also used by the website and dashboard — not a standalone cart page mock. The `/cart` route remains for deep links only.
| Order detail — Buy again | `before/04-order-buy-again.png` | `after/04-order-buy-again.png` |
| Return request flow | `before/05-return-request.png` | `after/05-return-request.png` |

**Before** panels use `?variant=before` on the dev-only `/ui-capture` route and reproduce pre-PR-20 raw Tailwind patterns (`bg-ml-teal-600`, bespoke form controls, amber warning boxes).

**After** panels render the harmonized components with `@mediloop/ui` primitives and ml-teal `--primary`.

## Regenerate

From repo root (requires Playwright Chromium):

```bash
npx playwright install chromium
node docs/pr-20-screenshots/capture.mjs before
node docs/pr-20-screenshots/capture.mjs after
```

The capture script starts `next dev` on port 3004 and screenshots `/ui-capture` (dev-only, 404 in production).
