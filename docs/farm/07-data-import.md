# 07 — Zaroda Shamba: Bringing In a Farm's Existing Records

A farm that signs up usually already has records: a herd register, a milk book, a flock card, buyers who owe money,
feed and drugs in the store. This spec lets the farm bring them in from a spreadsheet after sign up, instead of
typing every record by hand. Phase **F8 Data import** (= I3 in docs/imports/00-data-import.md).

Shamba is one user of the shared import feature for all business types (docs/imports/). The core gives the import
table, templates, preview, all-or-nothing writing, plan-limit exemption, undo, audit and assisted import by ZARODA staff;
this file lists only the Shamba kinds and their farm rules. Where the two differ, the core wins.

## Principles
- **Same rules as typing it in.** Every imported row goes through the same checks as the screen that records it
  (unique tags, a dam is female and of the same species, no future dates, head counts never below zero, plan limits).
  An import is a faster way in, never a back door.
- **Check first, then save.** Every upload is checked in full first (a dry run) and the farm sees every problem with
  its row number and column. Nothing is saved until the file has no problems and the farm presses Import.
- **All or nothing.** The real import writes the whole file in ONE transaction. Half a file is never saved.
- **History is history.** Past records (milk, eggs, weights, breeding, health) are kept for reports and trends. They
  never move stock, never create a sale and never post to the ledger. Only opening figures (stock on hand, what buyers
  owe) affect today's books, and they go in as proper opening entries.
- **Traceable and undoable.** Every row carries the `importId` it came from. A whole import can be undone (see Undo).
- Reuse the core import (`apps/api/src/data-import/`) and, for stock, the POS product import (`CatalogImportService`).
  Do NOT build a second import for the farm.

## Who and where
- FARM_OWNER and FARM_MANAGER only, checked with `@FarmRoles()`. Available on every plan (it is how a farm starts).
- Back office: **Settings > Bring in your records**, also offered on the dashboard during a farm's first 30 days
  ("Already have records? Bring them in").
- Desk work: the page works on a phone, but the templates are meant to be filled in on a computer.

## What can be imported, and in what order
Each kind is its own template and its own upload. The page lists them in this order, because later ones refer to
earlier ones by name or tag; a kind whose prerequisite is missing says so.

| # | Kind | Creates | Refers to |
|---|---|---|---|
| 1 | Farm layout | `farm_units` (with parent), `farm_enterprises` | branches by name |
| 2 | Animals | `farm_animals` | units, enterprises, dam/sire by tag (same file or already on the farm) |
| 3 | Flocks and groups | `farm_groups` + one `farm_group_counts` PLACED row | units, enterprises |
| 4 | Stock on hand | products/variants + opening stock — **through the POS product import** | branch |
| 5 | Buyers and what they owe | `farm_buyers` + one opening balance each | — |
| 6 | Milk history | `farm_milk_records` | animals by tag, or groups by name |
| 7 | Egg history | `farm_egg_records` | flocks by name |
| 8 | Weights | `farm_weights` | animals by tag, groups by name |
| 9 | Breeding history | `farm_breeding_events` | animals by tag, sire by tag or AI code |
| 10 | Health and vaccination history | `farm_health_events` | animals by tag, groups by name, drugs by name |

Not imported (entered in the screens, or start fresh): crop seasons and activities, feed batches and rations, workers
and wage runs, past sales and deliveries one by one. A buyer's past is brought in as one opening balance.

## Templates
- Downloaded as `.xlsx` (built with `exceljs`, already in the API): one sheet with the fixed column headers and one
  example row, plus a **Help** sheet listing each column, whether it is required, and the allowed values (species,
  sex, unit kinds, sessions...). A filled-in `.csv` is accepted too.
- Upload: `.xlsx` (first sheet) or `.csv` (UTF-8), parsed on the server. Headers are matched case-insensitively;
  unknown columns are reported, not ignored silently.
- Dates `YYYY-MM-DD` or `DD/MM/YYYY`. Money in KES (two decimals at most). Quantities up to three decimals.
- At most 5,000 rows per file. Bigger history is split across files (e.g. a year of milk per file).

### Key columns
| Kind | Required | Optional |
|---|---|---|
| Farm layout | kind, name | parent, code, acres, capacity, branch, enterprise kind + name |
| Animals | tag, species, sex | name, breed, birth date, birth estimated (yes/no), dam tag, sire tag, sire code, source (BORN/BOUGHT), bought on, bought price, unit, enterprise, group, status (default ACTIVE), status date |
| Flocks and groups | name, species, head count, placed on | breed, unit, enterprise, purpose |
| Buyers | name | kind, phone, email, KRA PIN, member no, credit limit, terms days, owed (KES), owed as at |
| Milk history | date, session (AM/NOON/PM), litres, tag **or** group | use (SOLD/CALVES/HOME/DISCARDED, default SOLD), withheld (yes/no) |
| Egg history | date, flock, good eggs | cracked, small, feed kg, deaths |
| Weights | date, kg, tag **or** group | body condition |
| Breeding | date, tag, kind | sire tag, sire code, inseminator |
| Health | date, kind, tag **or** group | diagnosis, drug, dose, vet name, cost |

## Checks (the same as the screens, plus)
- **Animals:** tag unique within the farm and within the file; species and sex from the allowed list; dam female and
  sire male, same species, born before the offspring; birth date not in the future; bought on not before birth;
  status other than ACTIVE needs a status date.
- **Groups:** head count above zero; placed on not in the future. Name unique among the farm's active groups.
- **Dates:** never in the future. History may be any date before today, including before sign up.
- **Duplicates:** a history row that matches one already on the farm (same animal or group, date and session/kind)
  is a problem, so uploading the same file twice is caught.
- **Breeding:** a BIRTH row records the event only; offspring are NOT created automatically from history (they come in
  through the Animals file with their dam's tag). Expected births and drying-off tasks are created only for an open
  pregnancy (latest event SERVED/AI/PD_POSITIVE with expected birth in the future).
- **Health:** a treatment with a drug computes its withdrawal dates as the screen does. If a withdrawal is still running
  today, the animal is flagged not for sale exactly as if the treatment were typed in, and the preview says so.
  Prescription-only drugs need a vet name (docs/farm/04-compliance-kenya.md).
- **Plan limits:** the preview counts the head, birds and acres the farm would have after the import against the plan
  (`checkLimit` in farm-livestock.service.ts). The farm's **first** completed import of each kind (Farm layout, Animals,
  Flocks) is exempt: the preview says so and the farm keeps everything it brought in; after it, adding more is stopped
  with an upgrade prompt ("You have 140 head; Farmer allows 100. Upgrade to Commercial to add more."). Later imports of
  that kind are checked like the screens. Features are not exempt: Buyers need credit buyers on the plan (Mkulima up).

## Money and the books
- **Animals and flocks:** no posting at import. The farm's first livestock valuation already treats the herd on the
  farm as owner's capital (`livestockValueDraft` with `opening: true`), so imported animals are counted there. Bought
  price is kept for valuation at cost.
- **Stock on hand:** through the POS product import, recorded as inventory movements, with its existing postings.
- **Buyers' opening balance:** a new record `farm_buyer_openings` (buyerId, asOf, amount). It posts debit Accounts
  receivable, credit Owner's capital (opening balance), shows as the first line of the buyer's statement and counts
  toward their credit limit and aging from its "owed as at" date. One per buyer; a correction is a reversing opening.
- **History:** no postings, no stock movement, no sales. Imported milk marked SOLD does not create a sale.

## Data model (F8)
- Imports are rows of the core `data_imports` (docs/imports/00-data-import.md); no farm import table.
- `importId String?` (FK to `data_imports`) on every farm table an import writes: `farm_units`, `farm_enterprises`,
  `farm_animals`, `farm_groups`, `farm_group_counts`, `farm_buyers`, `farm_buyer_openings`, `farm_milk_records`,
  `farm_egg_records`, `farm_weights`, `farm_breeding_events`, `farm_health_events`.
- `farm_buyer_openings` (id, organizationId, buyerId, asOf, amount Decimal(14,2), reversesId, importId, createdAt).
- `farm_buyer_openings` carries `organizationId` and have FORCE ROW LEVEL SECURITY with the standard `tenant_isolation`
  policy in rls.sql.

## API
- The core routes (`/imports/kinds`, `/imports/templates/:kind`, `POST /imports/:kind`, `/imports`, `/imports/:id/undo`)
  with the farm kinds registered through the FARM module manifest (`importKinds`), each kind guarded with
  `@FarmRoles('FARM_OWNER', 'FARM_MANAGER')` and its `@FarmFeature()`.
- Stock on hand is the core Products and opening stock kind, shown as "Feed, drugs, seed and produce in the store".

## Undo
- FARM_OWNER or FARM_MANAGER can undo a whole import within 14 days, with a reason.
- Refused, with the blocking records listed, if anything has been recorded since against what it created (a new milk
  record on an imported cow, a delivery to an imported buyer, a calf with an imported dam, a sale of an imported animal).
- Undo voids every record of that import (the same void the screens use) and reverses buyer openings with reversing
  openings. Nothing is hard-deleted.

## Audit
- One audit entry per import (kind, file name, row count, counts created, `importId`) and one per undo (reason,
  counts voided). Treatments with withdrawal and buyer openings are money/compliance records and also get their own
  audit entry each, as when typed in.

## Screens
- **Bring in your records:** the ten kinds as a checklist in order, each with Download template, Upload, and its last
  import (date, who, rows). A short line under each says what it is for ("Your herd register: one row per animal").
- **Preview:** counts of what will be created, the plan-limit check, and a problem table (row, column, message) that can
  be downloaded as a file to fix in the spreadsheet. Import button only when there are no problems.
- **Past imports:** list with Undo.
- Brand colours only (navy, gold, orange; warnings in orange, never green branding). Links use `SHAMBA_DOMAIN`.

## Assisted import
- ZARODA staff can run any of these imports for a farm from platform-admin, under the core rules (audited in both
  audit logs, the farm owner notified and able to undo).

## Done when
- Core import (I1) is merged first.
- Migration (`farm_buyer_openings`, `importId` columns on farm tables) and rls.sql rules.
- Seed: a finished Animals import and a Milk history import for the demo farm "Uriri Dairy & Poultry Farm".
- Tests: each kind's checks (one failing row per rule), all-or-nothing on a bad row, duplicate upload caught, plan limit
  over/under, withdrawal still running flags the animal, buyer opening on statement and in AR, undo allowed and refused,
  tenant isolation.
- USER-GUIDE.md section "Bringing in your records" and a CHANGELOG entry.

## Decided (2026-12-07)
1. A farm's first import of each kind is exempt from plan limits; it keeps what it brought in.
2. ZARODA staff can run imports for a farm (assisted import).
3. Import is a core feature for every business type; Shamba plugs its kinds into it.
