# @mediloop/developers-next

Next.js **proof-of-concept** for `developers.mediloop.com`.

**Does not replace** production developer docs in `apps/website` yet.

## Local dev

```bash
npm install
npm run dev:developers-next
```

Open http://localhost:3003

## Build

```bash
npm run build:developers-next
```

## Architecture

See [nextjs-public-app-migration-plan.md](../../docs/architecture/nextjs-public-app-migration-plan.md) and [public-app-subdomain-strategy.md](../../docs/architecture/public-app-subdomain-strategy.md).

Cross-app links use `@mediloop/public-app-urls` — configure via `.env` (see `.env.example`).
