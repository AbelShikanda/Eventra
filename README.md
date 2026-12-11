# Eventra

A local-first event operations, finance and compliance workspace. Built as a premium dark interface over a real SQLite database running in the browser, persisted to IndexedDB.

No server is required. Records, uploaded files and audit history live on the device. Financial documents are generated locally as PDFs, and backups export a complete SQLite file.

## Stack

- React 18 + TypeScript + Vite 6
- Tailwind CSS v4 with a custom design system
- sql.js (SQLite compiled to WebAssembly)
- Drizzle ORM (`drizzle-orm/sql-js`)
- IndexedDB for database persistence and file blobs
- React Router (hash routing, so it works from any static host or packaged shell)
- Recharts for historical intelligence
- jsPDF for quotations, invoices, receipts, contracts and QR invitation passes
- `qrcode` for guest invitation QR codes

## Getting started

```bash
npm install
npm run dev
```

Open the printed local URL. The first load creates the SQLite database, applies migrations, writes default settings and seeds a labelled demo workspace.

```bash
npm run typecheck   # TypeScript only
npm run build       # typecheck + production build
npm run preview     # serve the production build
```

## Desktop launcher (Linux)

`scripts/launch-eventra.sh` serves the production build locally and opens it in a Chromium app window.

```bash
scripts/launch-eventra.sh            # build if needed, start, open
scripts/launch-eventra.sh --rebuild  # rebuild, restart, open
scripts/launch-eventra.sh --stop     # stop the local server
scripts/launch-eventra.sh --status   # check whether it is running
```

The launcher keeps its own browser profile under `~/.config/eventra-app`, logs to `~/.local/state/eventra/launcher.log`, and uses port `4173` by default (`EVENTRA_PORT` overrides it). The repository does not include a desktop `.desktop` file installer; create one pointing at the launcher if you want a desktop icon.

## What is implemented

### Command centre
- Dashboard with scoped event counts, readiness, compliance attention, open tasks, invoices, payments and recent activity
- Global calendar combining events, schedule entries and task deadlines
- Notifications derived from recorded data (overdue tasks, critical compliance, readiness gaps, low stock, invoice balances, imminent events)
- Activity feed and append-only audit history with filters
- Upcoming and archived event directories

### Events
- Event creation with reference generation, budget creation, readiness template, compliance placeholders and optional venue booking
- Event workspace with 20 functional tabs:
  - Overview, requirements, goals, schedule, tasks, venue, food & menu
  - Inventory, staff & services, security, compliance & readiness, guests, sponsors
  - Budget, quotations & invoices, payments & receipts, files
  - Communications, reports, audit trail
- Launch control recorded separately from readiness and task completion
- Archive/edit event from the workspace header

### Organizations, clients and people
- Organizations directory and profile with departments, linked clients, events, financials, documents and audit trail
- Clients directory and profile with contacts, events, financials, documents and communications
- Shared contacts, suppliers, sponsors, guests, personnel and services modules
- Venue directory with capacity, facilities, rates, booking terms and event booking links

### Culinary and inventory
- Menu catalogue with recipe-based costing and margins
- Recipes with ingredient lines, yield, wastage and calculated cost per serving
- Ingredient catalogue with suppliers, stock levels, minimums, storage and expiry
- Stock movements (purchase, usage, wastage, return, adjustment, transfer) that update available quantity
- Per-event catering plans with guest counts and ingredient requirements/shortages

### Finance
- Budgets with estimated, quoted, committed, actual and paid positions, variance and overrun detection
- Quotations, proformas and invoices generated from recorded event lines
- Itemised on-screen invoice preview showing every line, quantity, unit price, amount, tax and balance before printing or downloading
- Numbered payments and automatically issued receipts
- Invoice balance/status updates, financial transaction entries and audit logs
- Printable quotations/invoices and receipts
- Financial and commercial reporting from actual recorded documents

### Contracts and signatures
- Contract register with client, event, linked quotation, value, dates, version and status
- Five ready-to-edit client agreement templates: event services, booking and payment, cancellation, liability/risk and photo consent
- Create a contract from a template or from scratch; edit clauses, print, download PDF or hand off for signature
- Electronic signature recording with signer name, timestamp and note; signed state appears on the document
- Email, SMS and WhatsApp signature hand-offs recorded as prepared hand-offs rather than claimed deliveries

### Compliance and operations
- Event-specific compliance requirements with application/approval status, issuing authority, deadlines and criticality
- Operational readiness checklists separate from task completion
- Launch decisions with reviewer, reason and timestamp; clearance is blocked while blockers remain
- Security plans with provider, staffing, coverage, entry management, costs and confirmation
- Server/staff shift assignments with cost, responsibilities and confirmation

### Guest invitations
- QR pass for every guest on an event, with guest, event, tier, access and invitation code embedded in the QR payload
- Distinct gold VIP pass design and VIP access entitlements versus standard guest passes
- Print or download one pass, filtered passes or every pass as a PDF with details attached
- Email, WhatsApp or SMS invitation hand-off with the downloadable pass ready to attach
- Invitation status tracking per guest

### Communications and documents
- Templates with variable rendering (`{{client_name}}`, `{{event_name}}`, etc.)
- Genuine hand-off to the device's email, SMS or WhatsApp client
- Communication history with user-controlled status (no fabricated delivery receipts)
- Local document library with uploads stored in IndexedDB, linked to events/clients, download and delete

### Intelligence
- Patterns from recorded events, categories, clients and collected revenue
- Client habits, seasonal activity, event comparisons, organization performance
- Financial charts for invoiced vs collected, invoice status value and monthly activity

### Settings and data
- Business identity, currency, timezone, date/time formats
- Tax, deposit, management fee, contingency and document numbering prefixes
- Operational assumptions (food wastage, staffing ratio)
- Backup export/restore, storage estimate, reset local database
- Demo mode toggle and removal of only demo-flagged records

## Local-first data model

- Database: `eventra-local` IndexedDB database, `sqlite` store, `main-database` key
- Files: `files` object store in the same IndexedDB database
- Migrations: versioned SQL imported with Vite `?raw`, tracked in `__migrations`
- Demo data: root records carry `isDemo` and are labelled in the UI
- Audit: append-only entries written by application actions
- Backups: complete SQLite export; restore replaces the local database and reloads

## Important limitations

- **Desktop packaging is not included.** The project is structured to be Tauri-friendly, but this environment has no Rust toolchain (`rustc`/`cargo`). Tauri packaging requires installing Rust and adding the Tauri shell separately.
- **External message delivery is a hand-off, not a server adapter.** Email/SMS/WhatsApp open the device app. Eventra records what was prepared and does not fabricate delivery receipts.
- **No cloud sync.** This is intentional. Use backup export to move data between devices.
- **Tax/compliance content is operational data, not legal advice.** Requirements are never auto-verified. A person records approval and evidence.
- **Demo data is fictional.** All demo names, amounts and requirements are examples.

## Project structure

```
src/
  components/          design system, layout, file upload, common UI
  context/             app provider (DB boot, settings, org scope, refresh)
  lib/
    db/                schema, SQLite client, migrations, seed
    services/          audit, numbering, finance, recipe, readiness, pdf, alerts, communications
    modules.ts         generic CRUD module definitions
    nav.ts             sidebar navigation
  pages/               dashboard, events, CRM, finance, food, compliance, intelligence, settings
drizzle/               versioned SQL migrations
docs/                  architecture notes
```

## Status

All sidebar routes resolve to implemented pages. TypeScript typechecking and the production build pass. Browser smoke testing covered all main routes and the quotation → payment → receipt flow against the demo database.

Not yet done: automated tests and Tauri packaging (blocked on Rust).
