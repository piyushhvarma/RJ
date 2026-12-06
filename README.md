# Gold Loan ERP — Monorepo

## Owner accounts on the shop PC

The Windows counter uses two SQLite ledgers. Choose **VARMA · PC** or **xyz · Pendrive** at sign-in. Each ledger has its own customers, pledges, receipts and reports. The firm and the owner's recorded gold and silver rates appear above the counter. Set rates in **Settings**. Open **Shop reports → Detailed registers** for searchable transaction-level records and filtered CSV exports.

For the first xyz setup, close the ERP and connect the intended pendrive. Run `Prepare-xyz-pendrive.ps1` from this directory with Python available. It copies the existing xyz ledger with SQLite's backup API, checks its integrity, and pairs the drive. Its folder is `RadhikaERP\xyz`. Restart the ERP after setup. If Windows assigns the same pendrive a different letter later, rerun setup with that drive connected. The original PC copy is preserved for migration recovery.

While the backend is running, it checks both available ledgers every minute. It encrypts changed SQLite snapshots, keeps a dated snapshot for each working day in India, and retries outstanding uploads when connected. Settings shows the last confirmed upload and errors for each firm. Days when the PC is off or the corresponding ledger is disconnected have no new recovery point.

Cloudflare R2 must allow the configured credential to read and write the private bucket named in `BACKUP_R2_BUCKET` in `backend/.env`. New backups use `BACKUP_VAULT_KEY`. Keep a private recovery copy of that key independently of the PC and pendrive. Daily objects are under `vault/book1/daily/` and `vault/book2/daily/`. The recovery endpoint stages a decrypted file beside the ledger. Stop the ERP and preserve the existing database and its journal files before switching to a recovered database. New captured media is embedded in the account records. Older records with external media links still depend on their original files.

Owner-operated software for jewellery gold loans, customer valuation, loan disbursements, ledger accounting, safe packet management, and settlement tracking.

---

## 🏛️ Architecture & Directory Structure

```text
gold-loan-erp/
├── backend/                  # NestJS 12 API Service (Port 3000)
│   ├── src/                  # Modular domain modules (loans, customers, jewellery, packets, payments, etc.)
│   ├── prisma/               # Database schema & migrations (PostgreSQL)
│   ├── scripts/              # Historical data migration & audit reconciliation tools
│   │   ├── legacy-data/      # Source CSVs & raw migration archives
│   │   ├── migrate-legacy-jsoft.ts
│   │   ├── categorize-jewellery.mjs
│   │   └── audit-control-totals.ts
│   └── test/                 # Unit & E2E Vitest suites
│
├── frontend/                 # Next.js 16 App Router UI (Port 3001)
│   ├── src/
│   │   ├── app/              # App router routes & layout groups ((shell), login, etc.)
│   │   ├── components/       # UI library & business domain components
│   │   └── lib/              # API clients, auth helpers, schemas, and utility functions
│   └── public/               # Static assets & icons
│
└── docs/                     # Specifications, PRDs, and architecture blueprints
    ├── backend/              # Backend PRD, Features, and Architecture docs
    └── frontend/             # Frontend PRD, UI Architecture, and API Reference
```

---

## ⚡ Quick Start

### 1. Prerequisites
- **Node.js**: v24.15 or newer in the Node 24 line
- **PostgreSQL**: Running instance configured in `backend/.env`

### 2. Install All Dependencies
Install dependencies across both backend and frontend in a single step:
```bash
npm run install:all
```

### 3. Database Setup (Prisma)
Generate the Prisma client and apply database migrations:
```bash
npm run db:generate
npm run db:migrate
```
Sign in to each ledger separately. Browser sessions use an HttpOnly cookie and the frontend forwards API requests to the backend. Set `ERP_API_URL` in the frontend environment if the server uses a different backend address. Set `SERIAL_OVERRIDE_PIN` in the backend environment to enable manual serial edits.

To create the first owner, set `SEED_OWNER_PASSWORD` privately (at least 12 characters, at most 72 UTF-8 bytes). To upgrade an owner that used the former default password, set `SEED_OWNER_EMAIL` and point `DATABASE_URL` at the intended ledger before running the same seed command.
```bash
npm run db:seed
```

### 4. Run Development Servers
Launch both backend and frontend concurrently:
```bash
npm run dev
```
- **Backend API**: http://localhost:3000
- **Frontend App**: http://localhost:3001

---

## 🛠️ Monorepo Commands

| Command | Description |
| :--- | :--- |
| `npm run dev` | Runs both backend and frontend concurrently |
| `npm run dev:backend` | Starts NestJS API with hot reload on port 3000 |
| `npm run dev:frontend` | Starts Next.js frontend on port 3001 |
| `npm run build` | Builds both backend and frontend for production |
| `npm run build:backend` | Compiles NestJS backend |
| `npm run build:frontend` | Builds Next.js production bundle |
| `npm run lint` | Runs linter across backend and frontend |
| `npm run test` | Runs backend test suite |
| `npm run db:migrate` | Runs Prisma schema migrations |
| `npm run db:studio` | Opens Prisma Studio GUI to inspect database records |
| `npm run db:generate` | Regenerates Prisma Client types |
| `npm run install:all` | Installs dependencies for both projects |

---

## 📦 Data Migration & Tools

Migration and reconciliation utilities live in `backend/scripts/`:
- **`npm run migrate:legacy-jsoft`** (in `backend/`): Migrates pledges and ledger payments from legacy systems.
- **`npm run migrate:wipe-legacy`** (in `backend/`): Safely resets migrated legacy data for re-runs.
- See [`backend/scripts/README.md`](backend/scripts/README.md) for full migration workflows.
