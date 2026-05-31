# Shared design tokens (`@mediloop/design-tokens`)

Mediloop’s visual identity is extracted into a small monorepo package so **website** (marketing / patient-facing) and **dashboard** (clinical / operational apps) can converge on the same foundations without a big-bang UI rewrite.

## Package layout

```
packages/design-tokens/
  src/tokens.ts              # Canonical values (TS)
  src/css/variables.css      # --ml-* CSS custom properties
  src/css/utilities.css      # Optional utility classes
  src/tailwind/preset-v3.ts  # Tailwind v3 theme.extend (dashboard)
  src/tailwind/theme-v4.css  # Tailwind v4 @theme bridge (website)
```

## Naming convention

- Prefix: **`--ml-*`** (Mediloop) — does **not** override existing shadcn variables (`--primary`, `--background`, etc.).
- Tailwind v3: **`ml-*`** color/spacing utilities (e.g. `text-ml-teal-600`, `shadow-ml-card`).
- Tailwind v4: `text-ml-teal-600` via `@theme inline` in `theme-v4.css`.

## Visual source of truth

| App | Role |
|-----|------|
| **Website** | Marketing and customer-facing reference (teal/cyan brand, gradients, catalog chrome). |
| **Dashboard** | Operational UI; keeps existing shadcn theme for now and **adopts tokens gradually**. |
| **`@mediloop/catalog-ui`** | Should migrate hard-coded `teal-*` classes to `ml-*` tokens in a follow-up PR. |

This PR only wires tokens globally — **no page-level restyle** and **no UAT flow changes**.

## Consumption

### Website (Tailwind v4)

In `apps/website/src/styles/index.css`:

```css
@import '@mediloop/design-tokens/css/variables.css';
@import '@mediloop/design-tokens/tailwind/theme-v4.css';
```

Existing `globals.css` / shadcn theme stays unchanged so appearance remains the same.

### Dashboard (Tailwind v3)

1. Import variables in `apps/dashboard/src/index.css`:

```css
@import '@mediloop/design-tokens/css/variables.css';
```

2. Merge `mediloopThemeExtend` in `tailwind.config.ts` (already done in this PR).

Use new utilities only when touching a screen, e.g. `bg-ml-gradient-brand` or `text-ml-teal-600`.

## Environment variables

None required. Tokens are static CSS/TS.

## What is in scope vs deferred

| In scope (this PR) | Deferred |
|--------------------|----------|
| Colors, gradients, radius, shadows, spacing, typography scale | Rewriting all dashboard pages |
| Status + catalog/product token groups | Moving business components into the package |
| CSS variables + Tailwind presets | Replacing dashboard purple primary with brand teal globally |
| Docs + build wiring | Dark-mode token matrix (add when product asks) |

## Verification

```bash
npm install
npm run build:website
npm run build:dashboard
```

Optional: import tokens in new code with `import { mediloopColors } from '@mediloop/design-tokens'`.

## Related

- [shared-ui-package.md](./shared-ui-package.md) — shadcn-compatible components (`@mediloop/ui`) vs brand tokens
- [nextjs-public-app-migration-plan.md](./nextjs-public-app-migration-plan.md) — public app split + Next.js migration
- [developer-platform-foundation.md](./developer-platform-foundation.md) — developer docs IA

- `packages/catalog-ui` — marketplace/catalog surfaces; align with `ml-catalog-*` tokens next.
- `docs/uat/mediloop-order-lifecycle-uat.md` — UAT routes unaffected by this PR.
