# DockClaim Architecture

## Current Implementation (Phase 1: Backend Foundation)

DockClaim is organized as an **npm workspaces** monorepo (`workspaces: ["apps/*"]`).

### Workspaces

#### `apps/web` (Frontend)
- **Stack**: React 19, TypeScript, Vite, ESLint.
- **Role**: Client-side web application.

#### `apps/api` (Backend)
- **Stack**: Node.js, Express 5, TypeScript, `tsx` (development), `dotenv`, ESLint.
- **Structure**:
  - `src/app.ts`: Exports `createApp()`, which configures the Express application (`express.json()`) and registers routes. Kept separate from server startup so the app can be imported and tested independently.
  - `src/server.ts`: Loads environment variables via `dotenv/config`, validates `PORT` (defaulting to `3001`), instantiates the app via `createApp()`, and starts the HTTP server.
  - `src/routes/health.routes.ts`: Defines `GET /health`, returning HTTP `200` with `{ status: "ok", service: "dockclaim-api", timestamp }`.
- **Compilation & Runtime**:
  - Strict TypeScript (`strict: true`, `noUncheckedIndexedAccess: true`, `noImplicitOverride: true`) targeting `NodeNext` ESM.
  - Development runs directly against TypeScript sources via `tsx watch src/server.ts`.
  - Production compiles to `apps/api/dist/` via `tsc -p tsconfig.json` and runs with `node dist/server.js`.

## Future Implementation Phases

The following components are part of the target architecture and will be added in subsequent phases:

1. **PostgreSQL & Prisma**: Database provisioning, Prisma schema, migrations, and data access layer in `apps/api`.
2. **Authentication**: User authentication, session/token handling, and route protection.
3. **MCP Integration**: Model Context Protocol server/integration layer.
