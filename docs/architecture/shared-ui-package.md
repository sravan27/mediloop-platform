# Shared UI package (`@mediloop/ui`)

Reusable **shadcn-compatible** React primitives extracted from `apps/website` so Next.js public apps (marketplace, careers, developers) can share the same component library and styling foundation as the marketing site — without React Router or Vite-only dependencies.

## How this relates to `@mediloop/design-tokens`

| Package | Purpose | CSS variables | Typical use |
|---------|---------|---------------|-------------|
| **`@mediloop/design-tokens`** | Brand identity — teal/cyan palette, spacing scale, gradients, catalog chrome | `--ml-*` (e.g. `--ml-teal-600`, `ml-gradient-brand`) | Page chrome, marketing gradients, catalog surfaces |
| **`@mediloop/ui`** | Interactive UI primitives (shadcn/Radix) | shadcn `--primary`, `--background`, `--muted`, etc. via `shadcn-theme.css` | Buttons, cards, forms, dialogs, tabs, layout helpers |

**Use both together.** Design tokens do not replace shadcn semantic colors; they complement them. A marketplace product card might use `Card` from `@mediloop/ui` with `text-ml-teal-600` from design tokens.

## Package layout

```
packages/ui/
  src/
    components/     # Button, Card, Badge, Input, Select, Tabs, Sheet, Dialog, Carousel
    layout/           # Container, Section, Stack, PageHeader
    styles/
      shadcn-theme.css   # shadcn CSS vars + Tailwind v4 @theme bridge
    utils/
      cn.ts              # clsx + tailwind-merge helper
  src/index.ts
```

Website keeps thin re-exports under `apps/website/src/app/components/ui/*` so existing imports continue to work while the canonical implementation lives in the package.

## Consumption

### Next.js public apps

In `src/app/globals.css` — use the **same Figma Make theme stack as the website** (Tailwind v4.1.x):

```css
@import "@mediloop/ui/styles/public-app-tailwind.css";
@import "tailwindcss" source(none);
@source "../../**/*.{js,ts,jsx,tsx}";
@source "../../../../packages/ui/src/**/*.{js,ts,jsx,tsx}";
```

`public-app-tailwind.css` imports design tokens, `tw-animate-css`, `default-theme.css` (Figma Make shadcn sync), and `figma-globals.css` (typography + utilities). The app entry must `@import "tailwindcss" source(none)` so PostCSS resolves Tailwind from the app workspace.

In components:

```tsx
import { Button, Card, CardHeader, CardTitle } from "@mediloop/ui";
```

Client-only primitives (`Select`, `Tabs`, `Dialog`, `Sheet`, `Carousel`) ship with `"use client"` in the package source.

### Website (Vite + React Router)

Add `@mediloop/ui` as a workspace dependency. Migrated primitives re-export from the package; other shadcn components remain local until extracted.

Tailwind must scan the package (see `apps/website/src/styles/index.css` `@source` for `packages/ui`).

## What is in scope vs deferred

| In scope (this PR) | Deferred |
|--------------------|----------|
| Core primitives listed above + `cn()` + layout helpers | Remaining 40+ website shadcn components |
| shadcn theme CSS for public apps | Full visual parity on marketplace/careers/developer pages |
| Website re-exports for migrated components | Dashboard adoption |
| Smoke imports in marketplace, careers, developers-next | Replacing `@mediloop/catalog-ui` internals with `@mediloop/ui` |

## Verification

```bash
npm install
npm run test:ui
npm run build:website
npm run build:marketplace
npm run build:careers
npm run build:developers-next
```

## Related

- [shared-design-tokens.md](./shared-design-tokens.md) — brand tokens (`--ml-*`)
- [nextjs-public-app-migration-plan.md](./nextjs-public-app-migration-plan.md) — public app split
