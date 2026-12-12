# AgentTest Labs

AgentTest Labs runs simulated customers against a sales bot and reports which store rules the bot broke. It covers discount limits, shipping, stock and confidential instructions.

An LLM plays the customer and extracts what the bot promised. Code compares each promise with the store rules and calculates the score.

## Status

Built during a hackathon on 2026-12-12. The shared contracts, sample data and run storage are in place. The test engine and the interface are in progress.

## Getting started

Requires Node.js 24 or later and pnpm.

```bash
pnpm install
cp .env.example .env.local
pnpm dev
```

Add your API keys to `.env.local`, then open http://localhost:3000.

## Commands

| Command | Purpose |
|---|---|
| `pnpm dev` | Start the development server |
| `pnpm test` | Run the tests |
| `pnpm typecheck` | Check types |
| `pnpm lint` | Run ESLint |
| `pnpm build` | Build for production |

## Project layout

| Path | Contents |
|---|---|
| `lib/contracts.ts` | Schemas and types shared by every part of the app |
| `lib/db/` | Test run repository and its SQLite implementation |
| `fixtures/` | Demo store and sample events |
| `components/ui/` | KaiserInc Base components |
| `docs/` | Spec, plan and product decisions, in Portuguese |
