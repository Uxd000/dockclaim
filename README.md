# DockClaim

DockClaim is an npm workspaces monorepo containing a React + TypeScript + Vite frontend and a Node.js + Express 5 + TypeScript backend.

## Repository Structure

```text
DockClaim/
├── apps/
│   ├── api/                 # Express 5 + TypeScript backend
│   │   ├── src/
│   │   │   ├── routes/
│   │   │   │   └── health.routes.ts
│   │   │   ├── app.ts
│   │   │   └── server.ts
│   │   ├── .env.example
│   │   ├── eslint.config.js
│   │   ├── package.json
│   │   └── tsconfig.json
│   └── web/                 # React + TypeScript + Vite frontend
├── docs/
│   └── architecture.md      # System architecture and roadmap
├── .gitignore
├── package.json
└── package-lock.json
```

## Prerequisites

- Node.js 22+
- npm

## Setup

Install dependencies from the repository root:

```cmd
npm install
```

Optionally, copy `apps\api\.env.example` to `apps\api\.env` and adjust values as needed:

```cmd
copy apps\api\.env.example apps\api\.env
```

## Available Scripts

Run from the repository root:

- `npm run dev:web` — Start the frontend Vite development server.
- `npm run dev:api` — Start the backend Express server in watch mode using `tsx`.
- `npm run build:web` — Type-check and build the frontend.
- `npm run build:api` — Compile the backend TypeScript source to `apps/api/dist`.
- `npm run build` — Build both frontend and backend workspaces.
- `npm run lint:web` — Run ESLint on `apps/web`.
- `npm run lint:api` — Run ESLint on `apps/api`.
- `npm run lint` — Run ESLint across both workspaces.

Additional backend scripts (`apps/api`):

- `npm run typecheck --workspace=apps/api` — Run `tsc --noEmit` on the backend.
- `npm run start --workspace=apps/api` — Run the compiled backend (`node dist/server.js`).

## Health Check

With the API server running (default port `3001`):

```cmd
curl http://localhost:3001/health
```

Returns HTTP `200`:

```json
{
  "status": "ok",
  "service": "dockclaim-api",
  "timestamp": "2026-11-30T00:00:00.000Z"
}
```

## Planned Future Phases

The following capabilities are planned for future phases and are not yet implemented:

- PostgreSQL database integration
- Prisma ORM schema and migrations
- Authentication and authorization
- MCP (Model Context Protocol) integration
