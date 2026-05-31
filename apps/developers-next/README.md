# @mediloop/developers-next

Next.js **proof-of-concept** for `developers.mediloop.com`.

**Does not replace** production developer docs in `apps/website` yet.

## Local dev

From repo root:

```bash
npm install
npm run dev:developers-next
```

Open http://localhost:3003/docs (home redirects to docs).

To run **all** public apps for side-by-side comparison with the website:

```bash
npm run dev:public-apps
```

| App | Port | Example URL |
|-----|------|-------------|
| Website (Figma reference) | **3001** | http://localhost:3001/#/careers |
| Developers | 3003 | http://localhost:3003/docs |
| Marketplace | 3004 | http://localhost:3004/products |
| Careers | 3005 | http://localhost:3005/ |

## Build

```bash
npm run build:developers-next
```

## Architecture

See [nextjs-public-app-migration-plan.md](../../docs/architecture/nextjs-public-app-migration-plan.md) and [public-app-subdomain-strategy.md](../../docs/architecture/public-app-subdomain-strategy.md).

Cross-app links use `@mediloop/public-app-urls` — configure via `.env` (see `.env.example`).
