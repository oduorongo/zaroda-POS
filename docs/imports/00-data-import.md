# 00 — Bringing In a Business's Existing Records (all business types)

A business that signs up to any ZARODA app usually already has records: a stock list, customers, suppliers it owes,
tenants in arrears, a herd register, projects half way through. This spec lets every business type bring them in from
a spreadsheet after sign up. It is ONE core feature in `apps/api/src/data-import/`; each business type plugs its own
kinds of record into it (01-kinds-by-business-type.md). Farm detail: docs/farm/07-data-import.md.

## Decisions (2026-12-07)
1. **Plan limits:** a business's first completed import of each kind is exempt from the plan's count limits (head,
   birds, acres, rental units, projects...). After it, the business keeps everything it brought in; only adding more
   (in the screens or a later import) is stopped with an upgrade prompt. Feature gates still apply.
2. **Assisted import:** ZARODA staff can run an import for a business from platform-admin.
3. **Every business type** has import, through one shared core.

## Principles
- **Same rules as typing it in.** Each row goes through the same checks as the screen that records it. An import is a
  faster way in, never a back door.
- **Check first, then save.** Every upload is checked in full first (dry run); every problem is shown with its row and
  column. Nothing is saved until the file has no problems and the user presses Import.
- **All or nothing.** The real import writes the whole file in ONE transaction.
- **History is history.** Past records (old sales totals, milk, rent paid, site diaries) are for reports only: they
  never move stock, never create a sale or receipt, never send an SMS or eTIMS invoice, never post to the ledger.
  Only **opening figures** (stock on hand, what customers/tenants/schools owe, what the business owes suppliers,
  deposits and retention held) affect today's books, through proper opening entries.
- **Traceable and undoable.** Every created row carries the `importId` it came from; a whole import can be undone.
- **Reuse, never fork.** Products and opening stock always go through the existing product import
  (`CatalogImportService`). Customers and suppliers reuse the checks of the QuickBooks POS import (`src/qb-import`),
  which becomes one source format of this feature.
- Tenant isolation as everywhere: every new table carries `organizationId` with FORCE ROW LEVEL SECURITY in rls.sql.

## How a business type plugs in
`IndustryModuleManifest` gains an optional `importKinds` (additive, so no manifest version bump). Each kind declares:

| Field | Meaning |
|---|---|
| `kind`, `label`, `help` | e.g. `RENTAL_TENANTS`, "Tenants and leases", "One row per tenant in a unit today" |
| `order`, `requires[]` | where it sits in the checklist, and the kinds that must be imported (or exist) first |
| `columns[]` | header, required, type (text/date/money/quantity/yes-no/one-of), allowed values, example |
| `feature` | the plan feature it needs, if any (the module's own gate: `@ConFeature`, `@FarmFeature`...) |
| `limitCounts(rows)` | what it adds toward the plan's count limits, for the preview and the exemption |
| `validate(rows, tx)` | the same checks as the screens; returns problems `{ row, column, message }` |
| `write(rows, tx, importId)` | creates the records in the caller's transaction |
| `undoBlockers(importId, tx)` | records made since that depend on this import (stops an undo) |
| `undo(importId, tx)` | voids/reverses what the import made, with the module's own void or reversing records |

Core kinds (every business type): **Products and opening stock**, **Customers**, **Suppliers**, **What you owe
suppliers** (opening supplier bills). A business type can hide a core kind that does not fit it (a farm sees products as
"Feed, drugs, seed and produce in the store").

## Who and where
- OWNER and MANAGER (core roles), plus the module's own equivalent (FARM_OWNER/FARM_MANAGER, construction admin
  roles), checked server-side. Available on every plan.
- Back office: **Settings > Bring in your records**, and offered on the dashboard in a business's first 30 days.
  Each app shows it under its own domain (`CONSTRUCTION_DOMAIN`, `SHAMBA_DOMAIN`, `RENTALS_DOMAIN`...); links are built
  from the env vars, never hard-coded.
- Desk work: the page works on a phone, but the templates are meant for a computer.

## Templates and files
- `.xlsx` template per kind (built with `exceljs`, already in the API): the columns with one example row, and a **Help**
  sheet listing each column, whether it is required, and the allowed values. A filled-in `.csv` (UTF-8) is accepted.
- Files are parsed on the server; headers match case-insensitively; unknown columns are reported.
- Dates `YYYY-MM-DD` or `DD/MM/YYYY`; money in KES, at most two decimals, stored as each module stores money (integer
  cents or `Decimal(14,2)`), never floats; quantities at most three decimals.
- At most 5,000 rows per file; bigger history is split across files.
- Other source formats map onto the same kinds: QuickBooks POS exports (existing), and later others on demand.

## Checks every kind gets
- Required columns present, values of the right type and from the allowed list.
- No dates in the future. History may be any date before today, including before sign up.
- Names and codes that must be unique are unique within the file and against what is already there.
- References (a unit's property, an animal's dam, a project's client) resolve to a row in the same file or a record
  already there; otherwise a problem names the missing one.
- **Duplicates:** a row matching one already there (same key and date) is a problem, so the same file twice is caught.
- **Compliance rules hold:** drug withdrawal and pesticide pre-harvest intervals still running today block sale/harvest
  exactly as if typed in; documents with an expiry get the 60/30/7-day alerts.

## Plan limits and features
- The preview shows what the business would have after the import against each count limit of its plan.
- **First import of a kind: exempt.** The preview says so ("Your plan allows 100 head; this file brings 140. As your
  first animals import it is allowed. After it you keep all 140; adding more needs Commercial."). The exemption is
  stored on the import (`limitExempt = true`). If that import is undone, the next import of that kind is exempt again.
- **Later imports:** checked like the screens. Over the limit, Import is disabled with an upgrade prompt. Never a
  silent cut.
- After an exempt import the business is over its limit and keeps what it has; adding more is stopped with an upgrade
  prompt, the rule plans already use ("a farm already over a new limit keeps what it has").
- **Features are not exempt.** A kind whose feature is not on the plan is shown locked with an upgrade prompt (e.g.
  credit buyers on Kienyeji).
- Known trade-off, accepted: a business can bring a large existing operation in on a free plan and keep it.

## Money and the books
- Opening figures post once, at their "as at" date, against **Opening balance equity / Owner's capital**:
  - Stock on hand: through the product import (inventory movements, its existing postings).
  - Owed to the business (customer, tenant, school, buyer): debit Accounts receivable, credit Owner's capital.
  - Owed by the business (suppliers, subcontractors): debit Owner's capital, credit Accounts payable.
  - Deposits held (rental), retention held (construction): credit the liability, debit Owner's capital.
- Each opening appears as the first line of that party's statement and counts toward its credit limit and aging from its
  "as at" date. A correction is a reversing opening, never an edit.
- Approved/certified records stay immutable: work certified before sign up comes in as one **opening** record per
  project, marked as such, never as a series of fake approvals.

## Data model (core)
- `data_imports` (id, organizationId, industryType, kind, fileName, rowCount, createdCount, limitExempt,
  status DONE/UNDONE, createdByOrgUserId, createdByPlatformAdminId, assisted, createdAt, undoneAt, undoneByOrgUserId,
  undoneByPlatformAdminId, undoReason). Dry runs are not stored.
- `importId String?` (FK to `data_imports`) on every table an import writes, core and module tables alike.
- Opening-balance records live with their module (e.g. `farm_buyer_openings`, a rental opening invoice, an opening
  supplier bill); each carries `importId` and `reversesId`.

## API
- `GET  /imports/kinds` — the kinds for this business type, in order, with status (done, locked, needs X first).
- `GET  /imports/templates/:kind` — the `.xlsx` template.
- `POST /imports/:kind` — JSON `{ fileName, file (base64), dryRun, options: { branchId, asOf } }`, parsed on the server; `dryRun` defaults to true. Returns `{ ok, rows, problems, willCreate, limits:
  { exempt, over: [...] } }`. With `dryRun=false` and no problems, imports in one transaction and returns the import.
- `GET  /imports` — past imports. `POST /imports/:id/undo` — `{ reason }`.
- Platform-admin: the same, under `/platform/organizations/:orgId/imports/...`.
- The existing `POST products/import` and `src/qb-import` routes stay and run through the same code.

## Undo
- OWNER/MANAGER (or the module equivalent) can undo a whole import within 14 days, with a reason.
- Refused, listing the blocking records, if anything was recorded since against what it created (a sale of an imported
  product, a payment by an imported tenant, milk from an imported cow, a valuation on an imported project).
- Undo voids each record with the module's own void, and reverses openings with reversing records. Records that have no
  void of their own and nothing recorded against them (customers, suppliers) are removed, with a full copy of each in
  the audit log. Stock is never deleted: opening stock is taken back out by a reversing movement and the products are
  archived.

### Core kinds as built (I1)
| Kind | Undo |
|---|---|
| Suppliers | removed (blocked by any purchase order, goods receipt, bill or plant item) |
| Products and opening stock | opening stock reversed by an ADJUSTMENT movement, products archived (blocked by any sale, order, receipt, count, layaway, transfer or other stock movement); options added to products already there stay, with no stock |
| Customers | removed (blocked by any sale, layaway, appointment or service job); hidden for RENTAL |
| What you owe suppliers | opening bills cancelled (VOID; the ledger reverses any posting); blocked once a bill is paid or credited; suppliers it added stay |

## Assisted import (ZARODA staff)
- In platform-admin, on an organization: **Bring in records for this business**. Staff download templates, fill them
  from what the business sent (paper, photos, a messy spreadsheet), preview and import, exactly as the business would.
- Only platform admins with the support permission. Every assisted import and undo writes to the business's
  `audit_log` ("by ZARODA staff Jane for Uriri Builders Ltd") and to `PlatformAuditLog`.
- The business owner is told by SMS/email when an assisted import is done, sees it in Past imports marked "by ZARODA",
  and can undo it within 14 days like their own.
- Assisted imports follow the same limit rule (the first of each kind is exempt); staff cannot lift a feature gate.
- Files sent by the business are kept in private storage for 30 days, then deleted (Data Protection Act 2019).

### As built (I2)
- platform-admin: organization page > **Bring in records** (`/organizations/:id/imports`). API under
  `/platform-admin/organizations/:orgId/imports` (kinds with the business's branches, templates, list, run, undo, file),
  each call also logged to `PlatformAuditLog`. It runs as the business (RLS on its organization) with the actor
  `platform:<adminId>`, so the tenant `audit_log` has no user id and carries `externalActor` and `by: "ZARODA staff <name>"`.
- platform-admin has no permission levels yet, so every active platform admin can run assisted imports. Add a support
  permission when platform-admin roles land.
- Owners are told by **email only** (active OWNER users with an email); users have no phone number to SMS. The email
  links to the business's own import page on its domain (`CONSTRUCTION_DOMAIN`, `SHAMBA_DOMAIN`, `RENTALS_DOMAIN`,
  otherwise `BACKOFFICE_BASE_URL`). A failed email never fails the import.
- The kept file is the file staff uploaded, in `data_import_files` (tenant table, FORCE RLS), with `deleteAfter` 30 days
  on. Both the business (Past imports > File) and staff can download it until then. `ImportFilePurgeService` deletes
  expired files every 6 hours (`IMPORT_FILE_PURGE=off` to stop it); it finds the businesses from `PlatformAuditLog`
  so it never reads across tenants. Undo does not delete the file early.

## Audit
- One audit entry per import (kind, file name, rows, counts created, `importId`, exempt or not, who) and one per undo.
- Records that are money or compliance records (openings, treatments with withdrawal, permits/licences with expiry)
  also get their own audit entry each, as when typed in.

## Screens
- **Bring in your records:** the business type's kinds as an ordered checklist; each with Download template, Upload,
  its last import, and a one-line purpose. Locked kinds show the plan that has them.
- **Preview:** counts of what will be created, the limit panel (exempt / over), and the problem table (row, column,
  message), downloadable to fix in the spreadsheet. Import only when there are no problems.
- **Past imports:** list with who (or "by ZARODA"), counts, Undo.
- Brand colours of each app only. Mobile-first layout, desk-first templates.

## Phases
| Phase | Scope |
|---|---|
| I1 Core | `data_imports`, `importId` on core tables, manifest `importKinds`, templates, preview, undo, audit, the four core kinds (products/stock via `CatalogImportService`, customers and suppliers sharing `src/qb-import` checks, opening supplier bills), limit exemption, back-office screens |
| I2 Assisted (built) | platform-admin screens and routes, notifications, private file store with 30-day deletion |
| I3 Farm | Shamba kinds (docs/farm/07-data-import.md) |
| I4 Rentals | Rentals kinds |
| I5 Construction | Construction kinds |
| I6 Other business types | Restaurant, Salon, Hotel, Service, Manufacturing, Uniform maker, School supplier kinds |

Each phase ends with: migration, rls.sql rules, seed data for that app's demo business (an imported batch), tests
(each check failing on one row, all-or-nothing, duplicate file caught, exempt then over-limit, opening on statement
and in the ledger, undo allowed and refused, tenant isolation) and a CHANGELOG entry. Database steps run before merging.
