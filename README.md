# GSSoC Tracker

Leaderboard and PR scanner that actually validates contributions.

This is a Vercel-focused Next.js monorepo:

- `apps/web`: Next.js App Router application
- `packages/core`: GitHub GraphQL client, project source scraper, label parser, scoring, validation, and confidence engine

## Local development

```bash
pnpm install
cp .env.example apps/web/.env.local
pnpm dev
```

`GITHUB_TOKEN` is required because GitHub GraphQL search is authenticated.
