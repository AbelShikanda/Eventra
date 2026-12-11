# Architecture

## Purpose

Eventra is a local-first event operations platform. The design priorities are:

1. Real persistence with real CRUD and calculations.
2. Financial and compliance records that preserve meaning over time.
3. Honest boundaries: no fabricated delivery receipts, no automatic compliance approvals, no invented prices.
4. A desktop-ready structure without requiring a backend.

## Runtime layers

```
React pages
  └── AppContext (DB boot, settings, organization scope, refresh version)
        └── services (finance, readiness, budget, recipe, pdf, alerts, communications, audit)
              └── Drizzle ORM (sql-js)
                    └── sql.js SQLite (WASM)
                          └── IndexedDB (sqlite db + file blobs)
```

### Database lifecycle

`src/lib/db/client.ts`

- `initDatabase()` is memoised through a singleton promise so React StrictMode and concurrent callers cannot initialize twice.
- sql.js loads its WASM asset through Vite `?url`.
- A persisted `ArrayBuffer` is restored from IndexedDB when present; otherwise an empty database is created.
- `PRAGMA foreign_keys = ON` is applied on every start.
- Migrations run synchronously and are recorded in `__migrations`.
- Defaults are ensured, then demo data is seeded only when the database is fresh, demo mode is on and no events exist.
- Persistence is enabled after initialization and writes are debounced (250 ms) in `schedulePersist`.

### Migrations

`src/lib/db/migrations.ts` imports SQL files from `drizzle/` as raw strings. Each migration has an id, name and SQL body. Applied ids are stored in `__migrations`. New schema changes must be added as new SQL files rather than editing old ones.

### IndexedDB

- Database name: `eventra-local`
- SQLite store: `sqlite`, key `main-database`
- Files store: `files`
- Backup export returns the raw SQLite bytes.
- Restore writes replacement bytes and reloads the app.
- Reset deletes the database key, clears files, and lets the next boot recreate defaults.

## Data model

Tables are defined in `src/lib/db/schema.ts`. Main groups:

- Organizations, clients, contacts, client contacts, departments
- Events, objectives, categories, statuses, templates, tasks, schedules
- Venues and venue bookings
- Personnel, assignments, services, equipment via services
- Food categories, menus, packages, recipes, recipe ingredients, ingredients
- Inventory movements, procurement orders and items
- Event menu selections, event services, security plans
- Compliance requirements, readiness items
- Budgets, budget items, budget categories, financial transactions
- Quotations, invoices (same table with `docType`), payments, receipts
- Communications and templates
- Contracts with signature and send records
- Documents, audit logs, notifications, settings, users

Most root records carry `isDemo` so sample data can be removed without touching real records.

## Financial invariants

`src/lib/services/finance.ts`

- A quotation/invoice is built from recorded event lines: venue booking, menu selections, staff, services, equipment and security.
- Management fee, deposit and tax are calculated from defaults at creation time.
- Document totals are **snapshotted** into line and total fields. Later catalogue changes do not rewrite issued documents.
- Payments can only be recorded against an invoice (`docType = "invoice"`).
- Recording a payment:
  1. inserts the payment,
  2. generates a numbered receipt,
  3. recalculates invoice balance from all payments,
  4. sets invoice status to `paid` or `partially_paid`,
  5. records an income financial transaction,
  6. writes an audit entry.
- Receipts never exist without a payment.
- Numbering is handled by `numbering.ts` using configured prefixes and existing document counts.

## Budget model

`src/lib/services/budget.ts`

- `ensureBudget` creates one budget per event, seeded from the event's expected budget.
- `summariseBudget` aggregates budget lines into estimated, quoted, committed, actual and paid totals.
- Remaining, variance and overrun are derived; they are not stored redundantly.
- The budget envelope can be edited independently of event budget lines.

## Readiness and compliance

`src/lib/services/readiness.ts`

- Planning readiness comes from task completion.
- Operational readiness comes from readiness checklist items.
- Compliance readiness comes from approval status (`verified` or `approved`).
- Blockers include unresolved critical tasks, critical readiness items and critical unverified requirements.
- `launchClear` is true only when there are no blockers.
- Launch decisions are stored in `settings` under `launch:<eventId>` as JSON with decision, reason, reviewer and timestamp.
- Clearing launch is refused while blockers remain. A blocked decision is always allowed and recorded.
- Compliance statuses are never automatically set to verified.

## Contracts and signatures

`src/lib/services/contracts.ts`

- Contract templates are code-defined starting points with merge variables for client, event, value, deposit and quotation number.
- Creating a contract from a template fills the variables into the editable body. The stored body is the contract's own copy.
- Editing a contract increments its version; financial and signature fields are retained.
- Printing renders the stored body plus parties, event, value and signature blocks.
- `Send for signature` opens the device email/SMS/WhatsApp app and records a prepared hand-off in communications. It does not claim delivery.
- `Sign now` records signer name, email, timestamp and note locally and marks the contract signed. This is an internal electronic signature record, not a cryptographic signature service.
- PDF generation is in `generateContractPdf()` and supports save or print.

## Guest QR invitations

`src/lib/services/invitations.ts`

- Invitation passes are derived from event guest records, so there is no duplicate guest list.
- VIP status selects the pass tier and access entitlements.
- The QR payload is JSON containing the invitation code, guest, event, tier and access details, allowing a scanner to read the attached information without a server.
- `generateInvitationPdf` renders two passes per A4 page with embedded QR images and full details.
- Sending invitations uses the same device hand-off model as contracts; the pass PDF is downloaded and attached by the user.

## Culinary costing

`src/lib/services/recipe.ts`

- `calculateRecipeCost` joins recipe lines to current ingredient unit costs.
- `scaleRecipe` applies a target serving count and wastage to produce theoretical and procurement quantities, plus stock shortages.
- `menuItemCost` links menu items to recipe cost per serving and computes margin.
- `menuRequirements` aggregates ingredient needs across event menu selections.
- Event catering pages and the event workspace use the same services, so figures stay consistent.

## Routing

- HashRouter keeps deep links stable on static hosting and packaged shells.
- `src/App.tsx` contains all routes.
- Most simple catalogues use `ModulePage` with a config from `src/lib/modules.ts`.
- Complex domains have dedicated pages: event workspace, finance, food, compliance, intelligence, settings, and so on.
- Pages subscribe to database changes through `useDbQuery(fn, deps)`, which reruns when `AppContext.version` changes after `refresh()`.

## UI system

- Tailwind v4 with CSS variables/design tokens.
- Shared primitives: Button, Badge, Input/Field, Select, Textarea, Modal, ConfirmDialog, Tabs, Table, Progress, ReadinessRing, EmptyState, StatCard, PageHeader.
- Dark premium visual language; demo records labelled with a Sample badge.
- Toast feedback through Sonner.

## Organization scope

The sidebar can scope views to one organization. `selectedOrganizationId` is persisted in settings. For demo data, the seeded operator agency has no events of its own, so the seed now defaults to **All organizations**; an initialization repair resets the old demo default when it points at the empty operator organization.

## Tauri readiness and limitation

The UI has no browser-only backend dependency beyond IndexedDB, SQLite WASM and file downloads, which map cleanly to a packaged shell. However, Tauri was not added because this environment has no Rust toolchain. A future Tauri wrapper should:

1. install Rust and Tauri CLI,
2. add `src-tauri`,
3. replace IndexedDB persistence with filesystem-backed SQLite if desired,
4. add a real communication provider adapter,
5. keep the same service interfaces so pages do not change.

## Testing performed

- `npm run typecheck`
- `npm run build`
- Headless Chrome smoke test across all sidebar routes
- Browser service test for quotation creation, payment recording, receipt generation and recipe costing
- Browser flow tests for contract template creation, PDF preview, electronic signature recording, itemised invoice preview and QR invitation rendering
- Demo boot verification with persistence across reloads
