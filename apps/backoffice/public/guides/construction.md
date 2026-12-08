# Zaroda Build: user guide

Zaroda Build runs a construction company: compliance, tenders, projects, site work, materials, money, wages and the company's books.
Open it at **build.zarodasolutions.app** and sign in with your email and password.
Your **job** decides what you see. If something you need is missing, ask your Director to give you the role.
If a screen says **"Upgrade to use this"**, your company's plan does not include that feature. The Director or Accounts can change the plan under **Plan**.

On a phone, the **Site** menu has the screens built for site work: muster, diary, photos, safety and store.

---

## Director / Owner
You can do everything.
- **Home** shows every open project at once: contract value, certified, cost, margin, money owed by clients, retention held, who is on site today, and anything **behind programme** (in red).
- **Waiting for approval** lists LPOs, requisitions, valuations, variations and pay runs. Open the project to approve.
- **Staff & roles**: add people by their job, and set approval limits (Settings).
- You approve pay runs. You cannot approve one you prepared yourself.
- **Reports**: all eight reports. Download any of them as Excel, or print or save them as PDF.
- **Offices & API** (Enterprise plan): branch offices, custom roles and read-only API keys.
- **Accounts**: the company books, kept for you (see **Accounts** below). Only you can close a period.
- **Bring in your records** (Settings menu; Director and managers): bring your suppliers, products with opening stock, customers and what you owe suppliers from spreadsheets instead of typing them. Download each template, fill it in and upload it. Every file is checked first and nothing is saved until **Import**; an import can be undone within 14 days.

## Contracts Manager
- Same overview on **Home** as the Director.
- Approve requisitions, LPOs (up to your limit), variations and valuations (then send them to the client's QS).
- Invite the client and consultants to the **Portal** (project → Portal tab).
- Reports: all eight, for every project.

## Project Manager
- Your projects only. Each project opens on its **Dashboard**: programme against time used, who is on site today, the day's diary, what waits for you, safety and money.
- Approve the site diary, requisitions and LPOs up to your limit. Record site instructions and DOSHS reports.
- Invite the client and consultants to the portal for your project.
- Reports cover your projects only.

## Quantity Surveyor (QS)
- BQ: import from Excel or type it in.
- Valuations: prepare each one from the BQ. The Contracts Manager approves it and sends it to the client's QS. Once certified, it is locked; a mistake is corrected with a reversing certificate.
- Variations, retention and subcontract accounts.
- Reports: cost against budget, cash flow, IPC & retention, materials, NCA.

## Accountant
- Invoice certified IPCs through eTIMS, and record payments and withholding certificates.
- **Payroll**: work out pay from the muster for a period. Someone else approves it. Then pay by M-Pesa, record cash, or record an M-Pesa payment made by hand. Workers get a payslip by SMS.
- Set the company's M-Pesa payout account under **Settings → Wages by M-Pesa**.
- Pay for the Zaroda plan, extra project slots, SMS bundles and the monthly payout-fee invoice (Plan).
- Keep the **Accounts** (below): statements, the VAT return, what is owed to KRA and the statutory bodies, and month-end closing.
- Tax rates (VAT, withholding, NSSF, SHIF, Housing Levy, PAYE): add a new rate with the date it starts; old rates stay for past work.

## Procurement Officer
- Raise LPOs from approved requisitions. Register plant, and record hire and fuel.
- Supplier bills: enter the VAT and the supplier's **eTIMS invoice number** from their invoice, so the VAT can be claimed (see **VAT on purchases**).
- Reports: materials, compliance.

## Compliance Officer
- **Compliance** vault: NCA registration, licences, tax compliance certificate, insurance and permits, each with its expiry date. Alerts come 60, 30 and 7 days before anything expires.
- Staff NCA accreditation cards.
- Reports: compliance expiries, safety, NCA category use.

## Safety (SHE) Officer
- Safety registers on every project: toolbox talks, PPE, permits to work, incidents. A lost-time or fatal incident must be reported to DOSHS: the app reminds you before the deadline.
- Reports: safety statistics, compliance.

## Site Engineer and Site Supervisor (phone)
- **Site → Diary**: write the day's diary, add photos (the phone adds the location), then submit to the PM.
- **Site → Muster**: mark everyone present, half day or absent. It works with no signal and sends when the phone is back online.
- Raise requisitions for materials, and record safety talks, PPE and incidents.
- A Site Supervisor needs a valid NCA accreditation card.

## Storekeeper (phone)
- **Site → Store**: receive deliveries against LPOs (part deliveries are fine; record damaged items), issue materials to the works, and see stock on site.
- You see your project, but not the contract money or the client.

## Timekeeper (phone)
- **Site → Muster** and the worker register for your projects.

---

## Accounts (the company books)
Open **Accounts** in the top menu (Director and office managers; an auditor can read them). The books are **double-entry** and **keep themselves**: every few minutes everything the company does is posted, so nobody types the same figures twice. **Post now** does it at once.

**What is posted for you**
| What happens | Where it goes in the books |
|---|---|
| An IPC is certified and invoiced through eTIMS | **Contract revenue (certified work)**, VAT owed to KRA, and what the client owes; the client's retention goes to **Retention held by clients** |
| The client pays, or sends a withholding certificate | Into the bank or M-Pesa; a withholding certificate is a credit with KRA, not money |
| A reversing certificate (credit note) | **Certified work reversed**, taken off what the client owes |
| Retention is released | From retention held into what the client owes, then paid |
| A pay run is paid | **Site labour** as a cost of the job; NSSF, SHIF, Housing Levy and PAYE are held as owed until paid |
| Materials are issued to site (or wasted) | **Materials used on site** at cost (wastage as a loss), out of stock |
| A subcontractor's valuation is approved and paid | **Subcontractor costs**, with the retention you hold from them |
| Supplier bills, credit notes and payments | Stock or cost, claimable VAT, and what you owe the supplier |
| Expenses, and Zaroda's own charges | Their cost accounts |

Every construction entry names its **project**, so each job has its own profit.

**Statements** (each one downloads as a spreadsheet)
- **Profit and loss**: for the whole company or **one project**, between any two dates. Site labour, materials and subcontractors are the cost of the job, so the gross profit is the job's profit.
- **Balance sheet** and **trial balance** on any date.
- **Cash flow**: where the money came from and went (trading, equipment and other long-term buys, the owner's money and loans), from the cash at the start to the cash at the end.
- **Aged debtors**: who owes you, by how late: IPCs (due 30 days after certification), retention held by clients, and other invoices.
- **Aged creditors**: who you owe, by how late: supplier bills, approved subcontractor valuations, and the retention you hold from subcontractors.
- **VAT return** for a month: VAT on certified work and sales by VAT class, credit notes, VAT you can claim on purchases, withholding VAT certificates, and what to pay KRA (or the credit carried forward). It also gives the **purchases list for iTax** to download.

Each list is compared with the books, so a gap shows at once.

**VAT on purchases**
KRA only lets you claim VAT on a purchase backed by the supplier's **eTIMS invoice** to your PIN. So VAT counts as claimable only when the bill or expense has the supplier's **KRA PIN** and the **eTIMS invoice number**, or is **linked to the invoice KRA holds** (Settings → eTIMS → Purchases: download the invoices from KRA and link each to its bill or expense; KRA's VAT figure is then used). VAT entered without them is treated as a cost. The VAT return warns you about KRA invoices you have not entered yet, and about sales KRA has not confirmed.

**What you owe** (Accounts → Money owed)
VAT, PAYE, NSSF, SHIF, Housing Levy and tips held, as the books stand. Record a payment to KRA or the fund here and it comes off what is owed (paying VAT also uses up the VAT you can claim).

**Your own entries and month-end**
- **Journals**: opening balances when you start, and any correction. A journal must balance; an automatic entry is never edited, only reversed.
- **Chart of accounts**: add your own accounts, or rename one.
- **Account ledger**: every movement on one account, with the running balance.
- **Close a period** (Director only): nothing can be posted on or before the closing date; anything recorded late goes on the first open day.

---

## Petty cash (office and site)
Open **Petty cash** in the top menu (Director and office managers). Keep a small cash box for the office or each site, apart from the bank: fuel for the pickup, a boda to the hardware, airtime, small tools.
- **Set up a box** per office or site with its **float** (e.g. KES 10,000), who keeps it (often the site supervisor or storekeeper), and where the float came from (cash, M-Pesa or the bank).
- **Pay out**: every payment gets a **voucher (PCV-)** with what it was for and who took the money. It cannot be more than the box holds. Each voucher is also a company **expense**, so it is in the books and the profit and loss; add the VAT, KRA PIN and eTIMS invoice number when there is an eTIMS receipt.
- **Top up** back to the float from M-Pesa or the bank; **count** the box now and then (a shortage is a cost, a surplus other income).
- **Petty cash book**: every voucher, top-up and count with the running balance; print it to sign off. A wrong entry is **voided** with a reason, never edited.

Petty cash vouchers are company running costs. Materials for a project still go through **requisitions and purchases** so they reach the project's costs.

---

## Power lines (electrical contractors)
For line extensions such as REREC and KPLC jobs, choose **Electrical & mechanical** as the works class and enter the **line voltage (kV)** on the tender or project.
- **EPRA licence**: the Compliance Officer uploads the company's EPRA electrical contractor licence as a compliance document and picks its class. Under **EPRA licence classes** on the Compliance page, set the highest voltage each class covers (confirm the limits with EPRA). A tender or project whose voltage is not covered by a valid licence is refused; only the Director can override it, with a reason.
- **Electricians' licences**: on **Staff**, use **Add EPRA licence** under each person. Expiry alerts come at 60, 30 and 7 days.
- **Power line tab** on the project: the Project Manager adds the line's **sections** (from km to km) with targets for poles, stays, conductor, transformers and services. Progress shows per section and for the whole line.
- **Wayleaves**: each landowner, parcel, chainage, compensation and status (pending, agreed, refused, paid), with the signed consent attached. **Crossings**: road, rail, river, pipeline or power-line crossings, with the authority's approval, its expiry and the file.
- **Client-supplied materials** (free issue): poles, conductor and transformers the client hands over are kept apart from your own stock. Record what is received, issued to a section, returned or damaged; you cannot issue more than is on hand.
- **As-built register**: every pole, stay, transformer and service with its tag, serial number and GPS. Download it as CSV for handover.
- **On the phone**: the site supervisor opens **Site > Line work** to record today's progress, record a pole while standing at it (tap **Use my position**), and log client materials.

---

## Reports
Open **Reports** in the top bar. Pick a report, then a project (or all your projects) and dates if you want.
- **Excel** downloads a spreadsheet. **Print / PDF** opens a printable page; choose "Save as PDF" in the print window.
- Mjengo and Fundi plans have the basic reports on screen. Cash flow, labour cost, NCA use and Excel/PDF exports need the Contractor plan or higher.
- If your plan has lapsed, the account is read-only, but you can still open and export every report.

| Report | What it shows |
|---|---|
| Project cost vs BQ budget | Materials delivered, labour, plant and subcontracts so far, against the budget and what is certified |
| Cash flow | Money in from IPCs and out on wages, subcontractors, materials and plant, month by month |
| IPC & retention | Certified, invoiced, received, withholding, outstanding and retention per project |
| Material reconciliation | BQ allowance, ordered, delivered, used, wasted, on site, and anything unaccounted for |
| Labour cost | Worker-days, labour cost, what is paid and still owed (no worker personal details) |
| Compliance expiries | Every document, licence, permit and card, soonest expiry first |
| Safety statistics | Incidents by type, DOSHS reports, toolbox talks, PPE, permits and the lost-time injury rate |
| NCA category use | Your NCA categories and caps against your biggest open contracts and tenders |

## Portal (clients, consultants, subcontractors)
People outside the company use **/portal**. They sign in with their email and a 6-digit code, and need no password. They are free and do not count as users.
- **Client**: progress, milestones, site photos, IPCs, variations and instructions.
- **Client's QS**: certifies valuations the company has sent.
- **Client's architect**: approves or rejects variations and issues site instructions (the engineer can issue instructions too).
- **Subcontractor**: their own subcontract and payments, and submits their valuations.

They only see projects they were invited to, and never see workers, materials, payroll or the company's costs.
