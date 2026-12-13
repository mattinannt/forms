# Architecture

The browser is a React SPA built by Vite. Hono serves the assets, health endpoint, OpenAPI document and versioned API from one origin. The stdio MCP server is a separate HTTP client and never opens the database.

## Boundaries

- `shared/forms.ts` defines fields, templates, the response model and CSV encoding.
- `server/contract.ts` defines Zod request and response schemas, OpenAPI and operation access requirements. Tests validate API responses against the document's schemas.
- `server/http.ts` authenticates credentials and checks origin, body size and rates. `server/service.ts` resolves membership and enforces roles at each resource operation.
- `server/database.ts` owns SQLite migrations and transaction helpers. Append migrations and increment the schema through the migration list. Avoid editing a deployed migration.
- `server/mcp.ts` registers tools from the operation definitions. Explicitly review tool exposure whenever adding an endpoint.
- `web/` contains the landing page, docs, team dashboard, editor and shared survey renderer.

## Tenant and publication model

A user can belong to multiple workspaces. Each form belongs to one workspace. Form reads join against the caller's memberships. All edits require owner or editor access. Responses inherit authorization through their parent form. Public access resolves only the live revision and never returns response data.

The draft and public snapshot have independent lifetimes. Saving, publishing, closing, archiving and restoring check the editor's expected revision inside a write transaction. Each publication stores its own design. Responses reference that design and a unique request identifier per form. Account secrets use salted scrypt. Only SHA-256 digests of random session and token credentials are persisted. The activity table records form changes, membership updates and token creation.

## Scaling path

Profile the actual workload. Reads use indexes on membership, update order, credentials and response cursors. The API pages forms and submissions, while the dashboard loads the full form list for local search and CSV exports accumulate in browser memory. Move filtering and streaming exports server-side before large libraries or response volumes.

SQLite writes are serialized and synchronous work runs on the Node event loop. Before horizontal scaling, migrate the storage adapter and transaction tests to a shared relational database, use conditional revision updates or row locks, move rate counters to shared storage, and test concurrent publishing and submission under load. Keep tenant authorization and snapshot invariants in the service layer.
