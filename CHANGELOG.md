# Changelog

## Plan prices taken off the public website (2026-12-15)

- zarodashop.com/pricing (now "Plans"): every plan (Basic, Standard, Business, School Supplier, School orders only) shows "Price on request" with "Ask for the price on WhatsApp" instead of its price. The figures are removed from the site's code too, so they are not in the page source. The Annual / Monthly switch and the extra-till price line are gone. The free Online Shop only plan is unchanged.
- Sign-up says "<plan> plan. Zaroda sends you the price before your trial ends" instead of a price; the "I only want school orders" box no longer gives the KES 8,500 price. Retail sign-ups from the plans page start on yearly billing (no ?billing in the link); ?billing=monthly still works.
- Guides: the school supplier guide, the shop user guide and the Team guide (/team/guide, public) no longer give the School Supplier, School orders only, extra till or extra branch prices; they say to ask ZARODA or the team leader. The Rentals guide is unchanged.
- No DB step, no API change: billing amounts on the server are unchanged.

## School suppliers: extra tills and branches (2026-12-12)

- The School Supplier plan can now have **extra tills (KES 5,000 a year each, up to 10)** and **extra branches (KES 10,000 a year each, up to 5, each with one till)**. Platform admin adds or removes them on the business page (**Extra tills and branches**). The unpaid term instalments are repriced at once, and next year's schedule includes them.
- Adding a branch or till beyond the plan now says which extra to ask for and its price. Removing an extra is refused while that branch or till is still in use.
- The back office Subscription page shows the extras in the yearly price. School supplier, POS and Team guides explain the prices and how to set up a new branch and till.
- **Database step:** run migration `20270215100000_school_extra_tills_branches` before merging.

## School orders only plan (2026-12-12)

- New plan **School orders only**: KES 8,500 a year in 2 termly instalments of KES 4,250, for a school supplier or uniform maker that keeps its other POS at the counter. Everything for selling to schools, but **no till**: sign-up makes no till, a till cannot be added, the back office hides **Open the till**, and the server refuses till sales on this plan, with a message to move to the School Supplier plan.
- Sign up on it from zarodashop.com (pricing card, or tick **I already have a POS and only want school orders**), from the Team app (**School orders only** box) or from platform admin.
- Platform admin can now move a business between School Supplier and School orders only (**Change plan**). Unpaid term instalments take the new plan's price.
- The school supplier, POS and Team guides explain both school plans. The school guide now says 2 termly instalments, not 3.
- **Database step:** run migration `20270214100000_school_orders_plan` (adds the plan row) before merging.

## School suppliers: "General school supplies" category (2026-12-12)

- New marketplace category **General school supplies**. Choosing **School supplier** at sign-up (zarodashop.com, the Team app, platform admin) now fills it in instead of Books & stationery. The owner can still change it under Online Shop.
- No migration: the category is plain text. School suppliers already set to Books & stationery keep it.

## Back office deploys again (2026-12-12)

- The back office build failed on Vercel from the installations change (#301) onward because of straight quote marks in page text, so #301 and #303 were not live. Fixed. No database step.

## Team: a shop sign-up link (2026-12-12)

- The Team app's **Home** page (and **Shops**) now shows each member's own **ZARODA POS link**, next to their ZARODA Build and Shamba links, with **Share** and **Copy link**. It opens zarodashop.com/signup with `?agent=`, so a shop that signs up through it is credited to that member.
- The shop sign-up page at zarodashop.com now reads that link and sends it with the sign-up. Without a link the owner can type the member's phone or email, as on the Build and Shamba sign-up pages.
- Team guide updated. No database step.

## Till: a clear cart on phones and laptops (2026-12-09)

- **Phones:** the till shows one side at a time. The products come first, full width, with a gold **Cart · N items · KES total** bar at the bottom. The cart comes with **Add items** to go back, and it returns to the products after each sale. The header buttons scroll sideways instead of squeezing the screen.
- **Laptops and tablets:** the cart takes 44% of the screen in large print. Each line is one row (name, count, quantity buttons, line total), and the newest item scrolls into view, so the customer can follow from where they stand. Attach customer and Apply discount sit side by side.
- Prices on the product tiles and the Charge button are gold, readable on the dark screen.
- No DB step.

## Installations: how to start a job (2026-12-09)

- The Installations page explains how a job starts: add the work as a product ticked "This is a service", sell it at the till with "Fit later" ticked, and it appears under To do; Mark done when the work is finished. Links to Products and the till. The steps open by themselves while nothing is waiting.
- Guide: the same steps, and the section now sits after the sale steps instead of splitting the numbered list.
- No DB step.

## Wholesale customers: wholesale prices at the till and online (2026-12-09)

- Each product option can have a **wholesale price** (`product_variants.wholesalePrice`, null = the normal price): set on Products, or in bulk through the School price list's download and upload (new "Wholesale price" column).
- A customer can be marked **wholesale** (`customers.isWholesale`), owners and managers only, audited. At the till, a sale for a wholesale customer charges each item's wholesale price where it has one. The server prices it (`SalesService`), and the till shows the same and now refreshes its product list whenever it is online.
- Online: `POST /customers/:id/wholesale-link` (owner/manager) makes a private link (`/s/<slug>/wholesale?k=…`), valid once for 14 days, with only its hash stored. A signed-in shopper who opens it is linked (`customers.buyerId`, `POST /buyer/wholesale/claim`). That shopper then gets wholesale prices on the shop (`GET /buyer/wholesale/:slug`) and is charged them on their orders. Unticking wholesale unlinks them.
- Wholesale prices never appear on the public shop catalog or the school portal.
- **DB step:** migration `20270213100000_wholesale_prices` (new columns, two unique indexes, a foreign key). No RLS change: customers stay tenant-scoped, and buyers read them only inside the shop's tenant context.

## School ordering: the total stays at the top (2026-12-09)

- A school's new order shows a bar above the price list, which stays in view while it scrolls: the total, the number of items, the VAT, and **Review and send**, which jumps to the LPO and Send order box.
- School price list: says that nothing changes until **Save changes** is tapped. The guide says the same, and that schools only ever see the school price.
- No DB step.

## School price list: big lists save, and Save at the top (2026-12-09)

- Fix: **Keep all as school prices** on a large catalogue (1,243 items) failed with "Internal server error". Each batch of 400 was saved one item at a time, plus an audit row for every changed counter price, and ran past the 15-second transaction limit. A batch is now one UPDATE plus one audit insert: 500 items save in about a tenth of a second. Saving is unchanged otherwise: what an entry leaves out stays as it was, a school price sent as null clears it, and each changed counter price is audited.
- The price list shows **Save changes** at the top as well whenever there are unsaved changes, so a long list need not be scrolled. The bottom bar no longer sits under the alerts bell on phones.
- No DB step.

## Schools: hand the sign-in to a new contact person (2026-12-09)

- New public endpoint `POST /school-auth/hand-over` `{ phone, accounts: [{ slug, pin }], contactName, newPhone, newPin }`: for each supplier whose own PIN is right, the school's phone, contact name and PIN change to the new ones. A wrong PIN counts against that account like a wrong sign-in, so one supplier cannot use the PIN it issued to move the school's accounts at others. A supplier that already has the new phone on another school is skipped. Each result is `moved`, `wrong-pin`, `locked` or `taken`. Throttled like sign-in.
- The old phone gets a text (and the school an email) saying who now holds the sign-in, and the supplier's owner and managers get an email, so a handover nobody asked for is noticed.
- Used by **Hand over to a new contact** on the Supplies page of the ZARODA SCHOOL app. Guides updated.
- No DB step.

## Schools: find every supplier at once from the ZARODA SCHOOL app (2026-12-09)

- New public endpoint `POST /school-auth/find-suppliers` `{ phone, pin }`: every supplier on Zaroda (live school portal) that has registered that phone as a school, as `{ slug, name, school, pending }`. The PIN of any one of those suppliers proves the phone; a wrong PIN counts against each of those accounts and locks them like a wrong sign-in, and an unknown phone gets the same answer as a wrong PIN. Suspended schools are left out. Throttled like sign-in.
- Used by **Find my suppliers** on the Supplies page of the ZARODA SCHOOL app, so a school added by its suppliers no longer needs each supplier's link.
- School supplier and team guides: Find my suppliers, register schools with the phone they use elsewhere, and what to do when a school's contact person is transferred (change the phone, give a new PIN).
- No DB step.

## Online Shop only plan: selling online, not the whole back office (2026-12-09)

- The free **Online Shop only** plan now covers what selling online needs: products and stock, stock sync with the shop's other POS, receiving stock (without a supplier), online orders and riders, sales and sales reports, and KRA eTIMS for online sales.
- On paid plans only: **suppliers, purchase orders and supplier bills; Lipa polepole; roster and payroll; accounts (books), expenses, petty cash and QuickBooks**. The API refuses them to a free shop (`403`, `code: PLAN_UPGRADE`, `@PaidPlan()` on those controllers) and the back office shows a padlock in the menu and an upgrade screen on those pages. Receiving stock against a supplier, an order or a bill is refused the same way.
- Nothing is deleted: a shop that moves to a paid plan finds everything it entered. Paid plans are unchanged.
- `GET /organizations/me` now returns the plan (`tier`, `name`).
- Pricing page, sign-up, POS guide and team guide say what the free plan includes. No DB step.

## Online orders: auditors can view; guides say who processes orders (2026-12-09)

- **Auditors** now see **Online Orders** (every order and its delivery) without being able to accept, complete, cancel or call a rider. The server allows them to read only.
- The POS guide's roles table was wrong: it said cashiers and supervisors never sign in to the back office. It now says what each role sees there, and that supervisors process online orders.
- The online orders section now says who does what: supervisors and up accept, pack and hand over; only managers and owners cancel, mark as paid by hand or use their own riders; cashiers have no access, so a packer should be a Supervisor, not a Manager.
- No DB step.

## Online shop: shoppers download their receipt (2026-12-09)

- A **Download receipt** button on a paid order opens a receipt laid out for the printer or "save as PDF" from the phone. Signed-in shoppers and guests (private link) both have it.
- It shows the business name, phone, KRA PIN and location; the order number, date, customer and delivery or pickup; each item with quantity and price; the convenience fee or tip; the total paid and the M-Pesa receipt number.
- Once KRA has signed the sale it adds the CU invoice number, the time KRA signed it and the KRA QR code (or the shop's own KRA invoice number if its other till reported the sale). A cancelled paid order's receipt says it was cancelled and refunded.
- Not offered before payment. New endpoints: `GET /buyer/orders/:id/receipt` and `GET /public/orders/:id/receipt?k=`.
- No DB step.

## Marketplace: filter shops by what they sell (2026-12-09)

- A business chooses **what it sells** (13 categories, among them supermarket, minimart & general shop; fashion; phones & electronics; hardware; food, drinks & bakery; agrovet, seeds & seedlings; furniture, household & cleaning) when it signs up: on the sign-up page, in the Team app and from platform admin. Restaurants, salons, school suppliers, uniform makers and farms get their usual category filled in; a retail shop must choose. A production business chooses by what it makes (bread under food, soap under household, seedlings under agrovet), with a hint on the form.
- Shops already on Zaroda choose it under **Online Shop → What do you sell?**; until they do, a reminder shows there and the shop is missing from category filters (it still shows under All shops and in search).
- The marketplace shows a row of category chips with the number of shops in each. A chip combines with the search box ("hardware" + "Kisumu"), and each shop card shows its category.
- DB step: one new nullable column, `organizations.businessCategory` (migration `20270212100000_business_category`). No RLS change.

## Team members: fix a wrong name, email or phone (2026-12-08)

- **Edit** on each person, both on the team leader's **Members** page (their own members only) and on the platform admin's team page (anyone): name, email (their sign-in) and phone.
- The email must be free. A person who has not signed in yet never got a usable welcome message, so saving a new email sends a new temporary password to it (shown once, as when adding). A person who already set their password keeps it and simply signs in with the new email.
- The platform admin's changes are written to the platform audit log.
- No DB step.

## Online shop: convenience fee capped at KES 1,230 (2026-12-08)

- The shopper's convenience fee is now 3% of the items or KES 1,230, whichever is lower. It never goes above KES 1,230, and never above 3% even for a shop with a higher rate set; a shop with a lower rate keeps it.
- Charged on the server at checkout and shown the same way in the cart and at checkout. Once the cap is reached the line reads "Convenience fee (3%, capped at KES 1,230)".
- Orders already placed keep the fee they were charged.
- Guides, pricing page and sign-up page say "at most KES 1,230".
- No DB step.

## School orders: schools type in items not on the price list (2026-12-08)

- **School portal → New order → Type in an item**: a school describes an item and how many it needs, with no price. An order can be typed-in items only.
- **School orders** (back office): typed-in items show under **Typed in by the school**. For each, the supplier adds **one of its products** at a price for the school, or makes **a new product** right there (name, counter price, VAT; it goes on the school price list), or marks it **Can't supply** with a reason. **Undo** takes an answer back while the order is new.
- The order cannot be confirmed until every typed-in item is answered. Confirming an order with priced typed-in items sends it to the new status **School to accept prices** (filter on School orders), and the school gets an SMS or email.
- **School portal → My orders**: the school sees the prices and can lower the quantity of any line to fit its money (0 leaves it out, never above what the supplier confirmed). The order total (before VAT, VAT, total, and the change from the supplier's total) updates as it types, and an optional **Money you have for this order** shows what is left or how much it is over. It taps **Accept** with its name; the order is then confirmed with those quantities and can be delivered, and the supplier gets an email listing confirmed against taken. It can still withdraw the order instead.
- Guides: school supplier and team guides.
- **DB step:** migration `20270210100000_school_typed_items` (new table `school_order_requests`, new order status `AWAITING_SCHOOL`, two columns on `school_orders`), then re-run `rls.sql` (row-level security for the new table).

## School price list: counter prices lower than school prices (2026-12-08)

- **Keep all as school prices** can now set counter (walk-in) prices a percentage **lower** than the school prices, the usual case for a school supplier, as well as higher. Rounded to the shilling; check, then **Save changes**.
- Guides: the school price changes merged in the previous release missed the shop, uniform maker and team guides; they are in this one. The school supplier, uniform maker, shop (**Bring in your records**) and team guides all explain the lower option.
- No DB step, no API change.

## School price list: keep prices as school prices, edit in a spreadsheet, fits a phone (2026-12-08)

- **Keep all as school prices** (School price list): the counter prices of the products shown become their school prices and the products go on the list, for a supplier whose imported prices were school prices. A percentage can raise the counter (walk-in) prices at the same time, rounded to the shilling. Changes show for checking before **Save changes**.
- **Download the list (CSV)** and **Upload the filled-in list**: code, product, category, VAT, counter price, school price and on the list. Rows are matched by code; codes not found and prices that are not numbers are listed. A counter price changed this way is written to the audit log (`catalog.counter_price_changed`).
- The list fits a phone: each product is a card with its counter and school price, instead of a table cut off at the side.
- **Bring in your records**: the products template for school suppliers and uniform makers has a **school_price** column; a row with one goes on the school price list. Other business types do not see the column.
- Guides: school supplier, uniform maker, the shop guide's **Bring in your records** (school suppliers and uniform makers only) and the team guide explain the new tools.
- No DB step.

## Guides: where to find the own-till setting (2026-12-08)

- Shop guide and eTIMS explained: **My other till system reports my online sales to KRA** is the first box under **Money → KRA eTIMS**, greyed out until the online shop is switched on under **Online Shop**. The shop guide now names the eTIMS page **Money → KRA eTIMS** everywhere, as the menu does.
- Text only. No DB step, no API change.

## eTIMS: the own-till setting shows for every business (2026-12-08)

- **My other till system reports my online sales to KRA** is now always on the eTIMS page, so it can be found. Without the online shop it is greyed out, with a note to switch the online shop on first (Online Shop). A business that already has it on can still untick it.
- Text and layout only. No DB step, no API change.
## Online shop switched on by the shop, riders without Zaroda approval, uniform maker flyer (2026-12-08)

- **Online Shop is a free add-on the business switches on itself**: owners and managers tap **Switch on my Online Shop** under Online Shop (`POST /online-store/me/activate`, audit-logged). Not offered to rentals, construction or farms. A shop Zaroda switched off stays off until Zaroda turns it back on. Once on, the shop adds its own riders and drivers (Online Shop > Riders), active at once.
- **No Zaroda approval for riders**: a rider who signs up is active once their name, phone and vehicle are filled in; riders signed up by a sales team are active at once. Zaroda can still suspend a rider and re-activate one (Platform Admin > Riders). Wording updated in the rider portal, Team app, Platform Admin and guides.
- **Flyers and pages**: new flyer 16 for school uniform makers (tailor jobs, hand-ins, tailor pay, uniform sets, schools) with its page at /industries/school-uniforms; sign-up link `?plan=school-supplier&type=uniforms` picks School uniforms. All POS flyers now show the Online Shop as a free add-on with your own riders and drivers.
- **Flyers page** in the ZARODA Team app (/team/flyers) and **Marketing** in Platform Admin: every flyer, the WhatsApp status pictures and the door sticker, with Share, Save and PDF.
- **School invoices & payments on a phone**: the tab row scrolls sideways instead of widening the page (which made the phone zoom out), amounts stay on the right of each school, receipt numbers no longer break, and the "did not clear" form uses the full width.
- DB step: data migration `20270208100000_riders_without_approval` activates riders already waiting with a complete profile. No schema change.

## Guides: own-till eTIMS, bills for received goods, bounced cheques (2026-12-08)

- Shop guide: **Your other till reports your online sales** (KRA eTIMS), a pointer from Online orders, and recording the bill for a delivery already received (**Record the bill for this delivery**), with why goods bills should not be typed in on Supplier bills.
- eTIMS explained: the two ways for a shop with another till system (its own till reports online sales, or Zaroda sends them once approved).
- School supplier: **When a cheque bounces** (bank charge, fee to the school, message, warning) and that walk-in customers pay the shop price.
- Team guide: the own-till option for Online shop only shops, in the objections table and the eTIMS tips.
- Text only. No DB step, no API change.

## Online sales reported by the shop's own till (2026-12-08)

- New eTIMS setting for a shop that already has another till system with eTIMS: **My other till system reports my online sales to KRA**. Zaroda then sends none of the online shop's sales to KRA, and it cannot be on while Zaroda sends sales, so KRA never gets a sale twice.
- **Online orders to report** (eTIMS settings): each online order with its items, prices with VAT, discounts and KRA tax type, to put through the till one invoice per order. Save the KRA invoice number on each order, or download the list, fill in the numbers and upload it back. Look up any day, too.
- Owners and managers get a warning each morning while orders from earlier days still have no KRA number. The customer sees the KRA invoice number on their order page.
- DB step: two columns on `etims_settings` and three on `online_orders` (migration `20270206100000_own_till_online_sales`).

## Record the bill for a delivery already received (2026-12-07)

- A goods receipt saved without ticking "Record what we now owe this supplier" can now get its bill afterwards: **Record the bill for this delivery** on the receipt's page (/goods-receipts/<id>; "Record bill" in the Goods received list). Managers and owners. New endpoint `POST /goods-receipts/:id/bill`.
- The total comes from the receipt's prices for the good stock; when a line was received without a price, the invoice total is entered instead. A receipt with no supplier asks for one and keeps it. Invoice number (delivery note number if empty), date, VAT and eTIMS number as when receiving.
- The bill is linked to the receipt, so the books clear what the delivery is owed instead of adding the stock again, which a bill typed in on Supplier bills would do. One bill per delivery; a voided one can be replaced. Written to the audit log.
- No DB step.

## Bounced cheques: the bank's charge, a fee to the school, a message and a warning (2026-12-08)

- "Did not clear" on a school's receipt (Invoices & payments > Payments received) now opens a short form: why, what the bank charged you, and an optional fee to charge the school.
- The bank's charge is recorded under Expenses as "M-Pesa and bank charges", linked to the cheque. The fee is added to the school's account as its own invoice ("Bounced cheque fee" on the invoice list and the statement): owed like any invoice, but not a sale (nothing to KRA, no stock), and booked as other income.
- The school is sent a message (SMS or email) that the cheque was returned unpaid, the amount is owing again, and any fee added.
- Marking a cheque bounced is now written to the audit log (reason, invoices reopened, bank charge, fee).
- Receiving a cheque from a school whose cheques have bounced before shows a warning; the Schools list returns `bouncedCheques`.
- **DB step:** migration `20270205100000_bounced_cheque_costs` (two nullable columns: `supplier_invoices.bouncedPaymentId`, `supplier_payments.bounceExpenseId`). No new tables, so rls.sql is unchanged.

## Import templates match the business type (2026-12-08)

- **Bring in your records**: each business type gets its own template examples and wording, with the same columns and checks. A farm's products template has fresh milk, eggs and maize bags ("Farm products and opening stock"), its customers are **Buyers** (the co-op, hotels); a contractor brings in **Materials** (cement, Y12 steel, ballast) and **Clients**; a pharmacy, restaurant, hotel, salon, production business, garage, school supplier, uniform maker and landlord each get their own examples. A general shop keeps groceries. Each template has several example rows.
- Unknown types fall back to the shop examples. Test: templates-by-type.spec.ts (every type's example products pass the product checks).
- No DB step.

## Guides brought up to date (2026-12-08)

- Shop guide: **Bring in your records** (order, templates, checks, first import exempt from plan limits, undo within 14 days, imports done by ZARODA staff), unsent sales when setting a till up again, **Waiting for KRA? Use KRA's eTIMS app** (switch, till button, Open the eTIMS app, QR code, KRA app steps, R# number), **Posters for your door**, and three new common questions.
- Salon: Stylists & chairs and the booking poster. Hotel: room booking poster. School supplier: joining poster and **Bring in past balances**.
- eTIMS explained: using KRA's eTIMS app while approval waits. Team guide: Bring in your records in the answers and the first-day steps, KRA's app before approval, two self-check questions.
- Rentals, Build and Shamba (page and docs/farm/USER-GUIDE.md): Bring in your records.
- Text only. No DB step, no API change.

## eTIMS: QR code to carry a sale from the computer to the phone (2026-12-08)

- On a computer, the KRA-app screen shows a QR code in place of the Open the eTIMS app button. Scanning it with an Android phone opens the same sale there, with the button that opens KRA's eTIMS app.
- If the phone is not signed in to ZARODA, signing in goes straight back to that sale (only this screen; any other address is ignored).

## eTIMS: Open the eTIMS app button (2026-12-08)

- On Android phones, the KRA-app screen has an **Open the eTIMS app** button that opens KRA's eTIMS app (ke.go.kra.etims.app), or its Play Store page if it is not installed. The Play Store link now goes straight to KRA's app instead of a search.

## eTIMS on KRA's phone app: receipt numbers (R#) and discount in % (2026-12-07)

- The KRA-app screen now accepts KRA's short receipt numbers (R# 1, 2, ...) and no longer refuses a number used on another sale, because each phone or branch on KRA's app counts its own receipts from 1.
- Step 1 lists the phone app's own steps (Sales, Search Item, Quantity, customer PIN, Payment, Finished Print Journal) from KRA's e-CLIENT guide.
- Discounts show as a percentage, as KRA's app asks, beside the shilling amount.
- The "Open KRA eTIMS website" button is gone (the website opened with an empty menu). The screen links to KRA's eTIMS app on the Play Store and App Store instead.

## Assisted import: ZARODA staff bring records in for a business (2026-12-07)

- platform-admin: on a business's page, **Bring in records** opens the same checklist the business has (templates, check, import, undo), run on the business's behalf. Same checks and the same plan-limit rule (first import of each kind exempt); staff cannot lift feature gates.
- Every assisted import and undo is in the business's audit log as "by ZARODA staff <name>" and in the platform audit log. The business owner is emailed with what was brought in and a link to their import page, sees it in Past imports marked "(by ZARODA)", and can undo it within 14 days.
- The uploaded file is kept privately for 30 days (downloadable by the business and by staff), then deleted automatically.
- Every platform admin can do this for now (platform-admin has no permission levels yet). Owners are told by email only.
- Database: migration `20270204100000_data_import_files` (new table `data_import_files`), then `apply-rls`. Spec: docs/imports/00-data-import.md (phase I2).

## Bring in your records: import from spreadsheets for every business type (2026-12-07)

- New back-office page **Bring in your records** (/import; in the menu of the shop apps, ZARODA RENTALS, Zaroda Build and Zaroda Shamba, owners and managers only). Download a template per kind of record, fill it in, upload it (.xlsx or .csv). Every file is checked first with each problem shown by row and column (downloadable); nothing is saved until Import, and an import saves all of its rows or none.
- Kinds in this first phase, for every business type: **Suppliers**, **Products and opening stock** (opening stock counted into the chosen branch as stock movements), **Customers**, and **What you owe suppliers** (opening bills, owed but not a purchase). Rentals do not see products or customers. Business types add their own kinds later (docs/imports/01-kinds-by-business-type.md).
- A business's first import of each kind is exempt from the plan's count limits and keeps everything it brought in; later imports are checked like the screens. Feature gates always apply.
- **Undo** within 14 days, with a reason, as long as nothing has been recorded since against what the import brought in (the blocking records are listed). Every import and undo is in the audit log.
- Same rules as before for the product and opening-balance imports: they now share their checks with this page.
- Spec: docs/imports/00-data-import.md (phase I1 of 6). Next: I2 assisted import by ZARODA staff, then Shamba, Rentals, Construction and the other business types.
- Database: migration `20270203100000_data_imports` (new table `data_imports`, column `importId` on products, product_variants, customers, suppliers and supplier_bills), then `apply-rls`. The demo seed now includes one finished import.

## Marketplace up front on ZARODA BIZZ; first visitors asked to get the app; schools keep suppliers in the ZARODA SCHOOL app (2026-12-06)

- ZARODA BIZZ (/apps): the Marketplace is now a featured card straight under "Sign in to my business" (Start shopping, Get the app), before the business apps. Riders stay at the bottom under "Delivering".
- Marketplace: a first-time visitor gets a "Get the Zaroda Marketplace app" sheet after 1.5 seconds: Download the app where the browser offers it, otherwise the steps for iPhone, WhatsApp/Facebook in-app browsers and other browsers. "Continue in the browser" closes it for good; after that the small install bar shows as before. Not shown inside the installed app or over checkout, table ordering, reservations, rider, tenant and tender pages. `?app=1` (BIZZ's "Get the app") shows it again.
- School ordering pages (/schools/<supplier>): instead of another app, a live supplier link offers "Add to ZARODA SCHOOL app", which saves the supplier under the new Supplies card in the ZARODA SCHOOL app (zaroda-main, same branch). Hidden after adding, after "Not now", when opened from the School app (`?in=school-app`) and on printouts. New storefront env `NEXT_PUBLIC_SCHOOL_APP_URL` (default https://zarodaschool.com).
- No DB step, no API change.

## Till setup: clearer unsent-sale warning, real logo, readable buttons in light mode (2026-12-07)

- Setting a till up again while it still holds sales it never sent now shows those sales (amount, time, why they were not accepted) with two choices: go back to the old till so they send, or remove them from the till (asks first). Before, the setup was simply refused with a message, and a sale the server had refused could block the till for good.
- The setup screen shows the ZARODA mark instead of a plain Z.
- In light mode, text on the dark brand buttons was dark on dark and could not be read (setup, payments, tables, salon, discounts, kitchen screen); it is white now.
- Removed the grey box on every till receipt that read "eTIMS QR pending KRA integration" and "Control unit invoice #: not yet assigned - eTIMS sync is not configured". It looked like a broken tax receipt to customers. KRA receipts with a real QR come from the KRA receipt page once a sale is signed.

## eTIMS invoices on KRA's own app while the direct link waits for approval (2026-12-06)

- Settings > KRA eTIMS has a new switch, **Issue eTIMS invoices on KRA's app or website**. It cannot be on while sales are sent to KRA from ZARODA, so no sale reaches KRA twice.
- Till: when it is on, the receipt screen has **Customer wants an eTIMS invoice** (customer's KRA PIN and name). It is saved against the sale's till reference, so it works even before an offline sale has uploaded.
- Back office: each sale has an **eTIMS invoice (KRA's app)** page, built for phones: the customer, then every item with quantity, VAT-inclusive unit price, discount and KRA tax type (A-E) with Copy buttons, and the totals KRA's should match. Type KRA's invoice number to record it, then WhatsApp or text it to the customer. Changing a recorded number is for owners and managers; a number can only be on one sale.
- Sales shows **eTIMS invoices waiting**, opening a Waiting / Issued list. Every request, issue and correction is in the audit log.
- Database: migration `20270202100000_etims_kra_app` (new table `etims_kra_app_invoices`, column `etims_settings.kraAppMode`), then `apply-rls`.

## Salon booking poster: phone number and "nothing to book" warning (2026-12-06)

- The salon booking poster now shows "Call <business phone>" beside the booking link, like the menu, hotel and pharmacy posters.
- The poster page warns when the chosen branch has no stylists or chairs, because the code would open a booking page with nothing to book.
- Bookings (/bookings) has a new **Stylists & chairs** section: see the branch's bookable stylists, chairs and rooms, and add new ones (supervisors, managers and owners). Until now there was no screen to add them.
- On phones the poster previews (shop, menu, booking, pharmacy, hotel and school joining posters) were a little wider than the screen; they now fit. Printing is unchanged.
- No DB step.

## Hotel room booking poster (2026-12-06)

- Hotels now get a **Room booking poster** (/settings/online-shop/poster; "Print a room booking poster" on Rooms & housekeeping). Its QR code opens the hotel's page on the marketplace's Hotels list (/hotels/<shop link>), where guests see the rooms, prices and free dates and book with M-Pesa. One A4 page, same layout as the other posters.
- The page warns when the code would open nothing: no room type ticked "Show on the marketplace's Hotels page", or ZARODA has taken the hotel off the Hotels page (with the reason). The usual "shop not live yet" warning applies too.
- A restaurant with rooms shown on the Hotels page can choose between its menu poster and the room booking poster.
- No DB step.

## Online shop posters print whole; pharmacy poster switched on (2026-12-06)

- The shop, menu and booking posters (/settings/online-shop/poster) printed the app's bottom "Powered by" bar across the poster and spilled onto a blank second page. The bar, floating buttons and page padding are now left out when printing, like the school joining poster.
- Their content was also taller than A4 (by up to 74mm), so the bottom of each poster (steps, contact line, footer band) was cut off. Spacing, headline sizes and the QR code (still 46-80mm, well above what phones need) were tightened so each fits one A4 page; the gold line under the header no longer gets squeezed away.
- Pharmacies now get their poster ("Order from our pharmacy", pointing at their online shop). It was designed but no business type opened it, so pharmacies saw "not available". Hotels still get none: their guests book rooms on the hotels page, which needs its own poster.
- No DB step.

## School joining poster; past balances brought in (2026-12-06)

- New **School joining poster** (/schools/poster, owner/manager; "Print a poster for your door" on the Schools page): an A4 poster with a QR code to the supplier's joining link, for the shop door or counter. Print or save as PDF, or download the QR code only.
- The joining form now checks the school's name as soon as it is typed (same matching as before: "St. Mary's Girls Sec. Sch." = "Saint Marys Girls Secondary School"). A school already with the supplier is told to sign in, or that it is still waiting for approval, and cannot send the form again. Adding a school by hand checks the name too: a school with the same name is refused unless the supplier ticks that it is a different school (`sameNameOk`). Before, only the phone number was checked there.
- New **Bring in past balances** (/schools/opening; also from Supplier bills, for any business): what schools owed the business and what it owed its suppliers on the day it started on Zaroda. Upload a CSV (template provided) or type the rows; everything is checked first with problems shown by row, then saved in one go. Schools and suppliers already on the books are matched by name, however it is spelled ("Ltd" = "Limited"); new schools need a phone number and get a PIN, shown once (and downloadable); new suppliers are added.
- Each balance is an opening invoice (OB-<old number>, or OB-2026-0001...) or an opening bill (its own number, or OPENING-1...), flagged `isOpening`. They are owed, aged, chased and paid like any invoice or bill, and the statement shows "Balance brought forward". They are not sales or purchases: no sale, no eTIMS, no stock, no VAT claim, left out of the profit report. In the books: Customers who owe us / Suppliers we owe against Opening balances (3100), dated on the original date but never before the books start. A mistake is voided as usual.
- API: POST /school-supplier/opening-balances and POST /supplier-bills/opening ({ asOf, dryRun, rows }, at most 2,000 rows); GET /school-supplier/schools/name-check; public GET /school-auth/portal/:slug/name-check (20 a minute). Audit log: school.created, school_invoice.opening_balance, supplier.created, supplier_bill.opening_balance. Ledger postings OPENING_INVOICE and OPENING_BILL. Tests: opening-balances.util.spec.ts, ledger-posting.util.spec.ts, school-name.util.spec.ts, and test/opening-balances.e2e-spec.ts (real Postgres with RLS).
- DB step BEFORE merge: `prisma migrate deploy` (20270201100000_opening_balances: column isOpening on supplier_invoices and supplier_bills). No new tables, so rls.sql is unchanged.

## QuickBooks test mode sends to Intuit's test companies (2026-12-06)

- With `QBO_ENVIRONMENT=sandbox`, a QuickBooks company not in KES (Intuit's test companies never are) shows an amber test-mode warning instead of blocking, so the full send can be tried. Real (production) companies must still use KES.
- Fix: every day failed with "You cannot enter more than 50 characters in the request_id field"; the request id sent to QuickBooks is now a 40-character code made from the same parts.

## QuickBooks Online link; QuickBooks guides (2026-12-04)

- New back office screen **Money → QuickBooks Online** (/settings/quickbooks; owner/manager set it up, auditors can see it). The business connects its QuickBooks Online company with Intuit's sign-in (OAuth 2.0; Zaroda never sees the password), chooses the first day to send, and matches each Zaroda ledger account to a QuickBooks account (Zaroda guesses by name and kind; only accounts of the same kind can be chosen).
- Each closed day of the Zaroda books (every account's debits less credits, from journal_lines) goes to QuickBooks as one journal entry, ZR-YYYYMMDD, within the hour. A day whose books change later is updated in QuickBooks (re-read and retried if it was edited there, made again if it was deleted); a day that comes to nothing is removed. Days using an unmatched account wait ("Waiting for accounts") and go once it is matched. Debtor and creditor lines carry the QuickBooks customer "Zaroda POS customers" / vendor "Zaroda POS suppliers", made on first use. Only a company that keeps its books in KES can receive. "What was sent" lists each day; Send now and Send again.
- API: GET /quickbooks, POST /quickbooks/connect/start, POST/DELETE /quickbooks/connect, GET /quickbooks/accounts, PUT /quickbooks/settings, POST /quickbooks/sync, POST /quickbooks/days/:day/resend. Hourly sender in the API process (QBO_SCHEDULER=off turns it off); one sender per business at a time. Tokens encrypted with SECRETS_ENCRYPTION_KEY. Audit log: quickbooks.connect, .disconnect, .settings, .day.sent, .day.updated, .day.removed, .day.resend. Tests in qbo.util.spec.ts.
- Needs QBO_CLIENT_ID, QBO_CLIENT_SECRET and QBO_REDIRECT_URI (Zaroda's Intuit app; see .env.example). Without them the screen says the link is not switched on.
- Guides: the shop user guide has **Coming from QuickBooks POS** (Getting started) and **QuickBooks Online (for your accountant)** (Money and reports), plus two common questions. The team guide has a QuickBooks POS answer in "I already have a POS" and a new **Shops on QuickBooks** section.
- DB step BEFORE merge: `prisma migrate deploy` (20270129100000_quickbooks_online: new tables qbo_connections and qbo_day_syncs), then apply-rls (both new tables have FORCE ROW LEVEL SECURITY in rls.sql).

## Switch from QuickBooks POS (2026-12-04)

- New back office screen **Stock → Switch from QuickBooks** (/import/quickbooks, owner/manager) for shops moving off QuickBooks Desktop Point of Sale (discontinued by Intuit in 2023). Three steps, in order: Vendor List → suppliers, Item List → products with opening stock, Customer List → customers. Each file (CSV saved from QuickBooks or Excel) is checked first, with every problem listed by row and column, and an import saves all of its rows or none.
- Columns are found by their QuickBooks names (Item Number, Item Name, Attribute, Size, Department, UPC, Regular Price, Average Unit Cost, Tax Code, On-Hand Qty, ...); any column can be picked by hand. Each QuickBooks tax code is matched to a Zaroda tax class.
- Items go through the existing product import (same checks, one transaction, opening stock as stock movements). Same-named items become options of one product; attribute/size name the option. Negative QuickBooks stock starts at 0 and barcodes spoilt by Excel are left out, both with a note. A shop with one branch need not choose it.
- Customers: Kenyan phones stored as 2547..., KRA PINs checked; customers and suppliers already here are skipped, so a file can be imported again. QuickBooks account balances and store credit are not brought over: their totals are shown (and kept in the audit log) so the shop can follow them up.
- API: POST /imports/quickbooks-pos/items, /customers, /vendors (dryRun defaults to true). Audit log: catalog.import, customers.import.qbpos, suppliers.import.qbpos. Tests in qbpos-import.util.spec.ts.
- No DB step.

## eTIMS guide: X and Z reports explained (2026-12-04)

- /guide/etims part 7 has a new "X and Z reports" section: what each is (a table), "X looks, Z closes", that a Z cannot be undone and starts the next X from zero, how to use them in Zaroda (KRA eTIMS → X, Z and item reports), and the PLU and closing stock reports. The manager's row in "Who does what" includes the X and Z reports. Text only. No DB step, no API change.

## eTIMS explained, for owners and managers (2026-12-04)

- New public page **/guide/etims** (public/guides/etims.md): the team guide's eTIMS part rewritten for owners and managers. What eTIMS is, who must use it, eTIMS vs VAT and the KES 5 million VAT threshold, an example, how it helps the business, asking suppliers for eTIMS invoices (and Purchases in Zaroda), setting up eTIMS in Zaroda step by step (OSCU, PIN, branch ID and device serial, KRA's lists, products, Send sales to KRA, test then live, online-shop-only), every day with eTIMS, who does what, common worries, what never to do, and the Kiswahili line.
- Linked from the Help menu (owners and managers), the KRA eTIMS screen ("eTIMS explained"), the shop user guide's KRA eTIMS section, and the team guide (so members can show owners the page without signing in).
- Both guides say plainly that each business applies for OSCU with its own KRA PIN, then enters its branch ID and device serial in Zaroda.
- Text and links only. No DB step, no API change.

## Team: selling the online shop to WhatsApp and Facebook sellers; Online shop only from the Team app (2026-12-03)

- Team guide part 6: new section "Businesses already selling on WhatsApp status and Facebook": how they sell today, the pains to listen for, what changes with a shop link (table), what it costs, what to say, their objections and how to start them the same day. The online shop section now explains both ways (add-on for a Zaroda shop, and free Online shop only for a retail shop that keeps its other POS). "I already have a POS and I am happy with it" answer, sign-up table row, earnings line (convenience fees) and two self-check questions.
- Team app, Shops → Sign up a shop: "Online shop only (free)" for General retail, so a shop with another POS can be signed up and credited to the member (before, only zarodashop.com/signup?plan=online offered it, credited to nobody). The shop list shows it as free instead of a "Paid until" date.
- API: the Team onboarding takes planTier ONLINE_ONLY (retail only; no price, tills or billing choice), using the existing platform onboarding of that plan. Subscription view adds `free`. Test in sales-portal.spec.ts.
- No DB step.

## Till M-Pesa goes to the business's own account (2026-12-03)

- The till's STK push now goes through the business's OWN M-Pesa: its Tuma account (money straight to an Equity Bank account, for a business with no Paybill) or its own Paybill/Till through Safaricom Daraja. Before, every till push used Zaroda's single Daraja app from env.
- Order: the till's own settings, else the online shop's connected M-Pesa, else Zaroda's env Daraja app as before (no change for anyone who has connected nothing).
- New back office screen **Money → M-Pesa payments** (/settings/mpesa, owner/manager), with a dashboard tile; it reuses the rentals M-Pesa panel. API: GET /payments/mpesa/settings, POST/DELETE /payments/mpesa/tuma and /payments/mpesa/daraja, POST /payments/mpesa/gateway. Keys are checked with Tuma/Safaricom, stored encrypted, never returned.
- Own Daraja pushes settle as before: the callback is only a hint and Safaricom's STK query (with the business's keys) decides. Tuma pushes call back on a secret per-request address and only a complete, matching success settles; otherwise a paid Tuma status check, at most twice per push.
- When nothing is connected and Zaroda's env keys are missing, the till now says to connect M-Pesa in the back office instead of a server error.
- Team guide and shop user guide point to Money → M-Pesa payments.
- DB step BEFORE merge: `prisma migrate deploy` (20270128100000_pos_payment_settings: new `pos_payment_settings` table, `mpesa_stk_requests.gateway` defaulting to PLATFORM), then apply-rls (new table pos_payment_settings). Needs `PUBLIC_API_BASE_URL` and `SECRETS_ENCRYPTION_KEY` on the API (already used by the online shop and rentals).

## Team guide: setting up M-Pesa STK push (2026-12-03)

- /team/guide part 8 has a new section, "Setting up M-Pesa STK push": what an STK push is, which way fits the business (a Paybill through Safaricom Daraja, or TUMA straight to an Equity Bank account when there is no Paybill), the steps for each, where the settings are in Zaroda, that the owner types the keys on their own device, and a test sale. STK push, Paybill, Daraja and TUMA added to the word list; M-Pesa setup added to "Help them start", the do-and-do-not table and two self-check questions.
- Text only. No DB step, no API change.

## Web pages brand Zaroda Shop as a POS & ERP (2026-12-03)

- Marketing site (zarodashop.com): one name, "Zaroda Shop", described as a POS & ERP instead of "Zaroda POS". Site title, description, keywords and social cards; home page headline ("the POS & ERP that runs your whole business") and intro; the capability grid is now "More than a till: a full business system (ERP)" with three new cards (Buying & Suppliers, Staff & Payroll, Accounts That Keep Themselves); features page intro and three new sections for the same; industries page title and intro; nav, footer (now © Zaroda Solutions), "Choose your app", tools and pricing/sign-up page titles.
- The eTIMS text on the home page and capability grid no longer says "ready for eTIMS submission as your KRA integration goes live": every sale is sent to KRA eTIMS and supplier eTIMS invoices are matched for VAT claims.
- Back office: browser title "ZARODA BIZZ — POS & ERP"; the ZARODA BIZZ apps page's Shop card; sign-in page footer; the user guide's header and opening line call it Zaroda Shop, a POS and ERP.
- Text only. No DB step, no API change.

## Team guide: Zaroda is an ERP, not just a POS (2026-12-03)

- /team/guide has a new part 2, "More than a till: Zaroda is an ERP": what a POS is and what an ERP is in simple words, what Zaroda does beyond the till (stock, buying, customers, staff and payroll, money, the books, tax, branches, online, industry screens), "one sale moves everything", who uses which part, how to explain it to an owner, and answers to "I already have a POS / I use Excel / my accountant does my books / too expensive for a POS". Later parts renumbered and cross-references updated; ERP added to the word list; the visit workflow's demo step now shows more than the till; two more self-check questions.
- Part "The problems Zaroda solves": the customer row now describes lipa polepole (pay in parts) instead of a general "who owes what" list, which only school suppliers have.
- Team landing page: the ZARODA Shop card says it is a full business system (ERP), not just a till. No DB step.

## Build and Shamba sign-ups credited to the team member automatically (2026-12-03)

- API: POST /auth/register takes an optional `salesRef` (a team member's id from their link, or their phone or email). The business is credited to that member if they are active; otherwise, or with no `salesRef`, to the self sign-up member as before. A typed phone or email that matches no member is refused with a clear message, so credit is never lost silently; a stale link just falls back. New `signupAgent` in sales-teams/self-signups.ts (tests in self-signups.spec.ts); `phoneKey` moved there and is still exported from school-sales.ts.
- ZARODA Build and ZARODA Shamba sign-up pages read `?agent=` from the address. Without it they show an optional "ZARODA team member's phone or email" box.
- Team app, Shops page: each member's own ZARODA Build and ZARODA Shamba sign-up links (Share, Copy link). Contractors and farms in the list are marked ZARODA Build / ZARODA Shamba.
- Team guide: Build and Shamba are signed up with the member's own links and credited automatically; members visit businesses on their own (Day 4 and 5 rewritten; the leader no longer goes along on first visits).
- No DB step: uses the existing organization sales team and member fields.

## Team guide: school online ordering, Build and Shamba sign-up (2026-12-03)

- /team/guide part 5: school supplier now explains the school's side of online ordering (joining link and own PIN, sign in with phone and PIN, new order from the school price list with LPO, accepting quotations, following orders and confirming receipt, invoices and statement, tender adverts). Uniform maker points to the same flow for school orders of pieces and sets.
- Build and Shamba are marked as separate apps on their own websites: recruits sign them up there on the owner's device and send their leader the business name and owner's email the same day so the business is credited to them. A table shows where each business type is signed up. Two more self-check questions. No DB step.

## Team guide: each type of business, step by step (2026-12-03)

- /team/guide has a new part 5 explaining, in simple English, how each business type works before recruits practise on its training account: retail shop (and pharmacy), online shop, school supplier, uniform maker, restaurant, hotel, salon, production, service business, rentals, school, construction, farm and riders. Each has what the business does, its flow step by step with what Zaroda does at each step, what to show in a demo and the pains to listen for. Later parts renumbered; Day 2 of the first week points to part 5; four more self-check questions. No DB step.

## Vercel skip rule: never fails a deployment (2026-12-03)

- When an app's last successful deployment was older than the history Vercel clones, `git diff` exited 128 and Vercel marked the deployment failed (marketing, platform-admin, terminal-pwa and storefront on the #248 merge). The skip rule now exits only 0 (skip) or 1 (build), building whenever it cannot tell. No DB step.

## Vercel: fewer builds per day (2026-12-03)

- All five Vercel apps (backoffice, marketing, platform-admin, storefront, terminal-pwa): pushes to branches other than main no longer create a Vercel deployment at all (git.deploymentEnabled), instead of creating one that the skip rule then cancelled. Cancelled deployments still counted toward the daily limit.
- The skip rule on main now compares against the app's last successful deployment (VERCEL_GIT_PREVIOUS_SHA) instead of only the previous commit, so an app whose build was rate-limited or failed is rebuilt on the next push instead of being skipped while still out of date. If that commit is unknown, it builds.
- No DB step.

## Team app new member guide (2026-12-02)

- New /team/guide (public/guides/team.md), open before and after sign-in: what Zaroda is, words you will hear, a team member's role and golden rules, the problems each app solves, the first week step by step, the workflow from first visit to getting paid, how earnings work, the Team app screen by screen, a dedicated eTIMS explainer (eTIMS is not VAT, the VAT threshold, why eTIMS wins big buyers, answers to owners' objections, what never to say), do's and don'ts, help and a self-check quiz. Written in simple English for recruits who have never used a business system.
- Linked from the Team landing page (hero button and a "Learn" step) and from the signed-in Team ribbon ("Guide"). No DB step.

## Team app Share button (2026-12-02)

- "Share" on the Team landing page's top bar and in the Team ribbon (signed in) sends the Team app link (TEAM_DOMAIN's front page when NEXT_PUBLIC_TEAM_DOMAIN is set and matches, else /team/welcome) through the phone's share sheet (WhatsApp, SMS...); on a computer it copies the link. No DB step.

## Team app stops offering to install itself once installed (2026-12-02)

- The Team app treated itself as "not installed" whenever it opened without ?app=team (phone reopening it where it was left, a link opening into it, or apps installed before 1 Dec with the old start address), so the Install bar, ribbon link and card came back. Now any app window counts as the Team app unless it is the ZARODA BIZZ app's window (marked when BIZZ opens on /apps), and once the Team app is installed or opened on a device every Team install offer stays hidden there, in Chrome too. iPhone Safari cannot see home-screen apps, so it still shows the offer until "Not now". No DB step.

## Team: businesses sign up on the owner's own device (2026-12-02)

- Team app: the Shops page, the sign-up form, the team home page's terms and the landing page now say that signing up a business is done only on the owner's own phone or computer, never on a team member's device (owner chooses their own password; sign out of the Team app there afterwards). Wording only, nothing is blocked. No DB step.

## ZARODA BIZZ front page in orange (2026-12-02)

- /apps (ZARODA BIZZ): orange is now the accent on navy - ribbon line, tagline, app names and card outline - so it looks different from ZARODA SCHOOL, which uses gold. No DB step.

## Team landing page: fixed ribbon, join request message (2026-12-02)

- The landing page's top ribbon stays put while scrolling.
- "Want to join a team?" shows the details to send to join as a team member (name, phone, email, county and town, leader's name if any) and "Send on WhatsApp" opens WhatsApp with that message already typed.
- No DB step.

## Team app landing page (2026-12-02)

- New /team/welcome: the ZARODA Team app's front page before sign-in - how it works (practise, sign up, earn, track), the apps a team sells, how earnings work (team rates stay behind sign-in), Install, and "Want to join a team?" with WhatsApp. Anyone already signed in goes straight to their team home.
- TEAM_DOMAIN's front page now opens the landing page (/login still opens sign-in); team pages opened while signed out go to the landing page; the sign-in page links back to it.
- No DB step.

## Services and installations kept apart from goods (2026-12-01)

- Products: tick "This is a service" (installation, fitting, labour). Services never count as stock, go to eTIMS as a service (item type 3) and post to a new "Installation and service income" account (4020) instead of Sales.
- Till: a service line can be ticked "Fit later". Its fee is held as "Installations paid, not yet done" (2230) until it is marked done on the new Installations screen (back office, supervisors and up); then it becomes service income. Cancelling moves it to income too; pay the customer back with a refund on the sale. Voiding the sale cancels it.
- New expense category "Installation and service costs" (5050). The Profit screen shows goods and services side by side, each with its own costs; services no longer count as "no cost entered".
- Tills set up before this need Set up again for the "Fit later" tick to show.
- DB step BEFORE merge: `prisma migrate deploy` (20270127100000_service_items), then apply-rls (new installations table).

## Team app on its own address; visitor counts with Cloudflare (2026-12-01)

- Team app: when TEAM_DOMAIN is set (e.g. team.zarodasolutions.app), /team pages on other addresses redirect there, so the Team app is a separate, installable app instead of part of the installed ZARODA app.
- Cloudflare Web Analytics on the back office (app / Build / Shamba / Rentals / Team), the Marketplace and zarodashop.com: set NEXT_PUBLIC_CF_ANALYTICS_TOKEN (one token, or host=token,host=token) on each Vercel project and redeploy. Nothing loads until it is set.
- No DB step.

## Yearly payers earn the team bonus at once; Team app install from inside the ZARODA app (2026-12-01)

- Team bonus: a yearly (or instalment) plan payment in Build, Shamba or Rentals now earns the sign-up bonus on that first payment, as shop plans already did. Monthly payers still earn it on the second payment. Screens now say so.
- Team app: when the team pages are open inside the installed ZARODA app (no browser menu there), the install button explains it and offers "Open in Chrome"; instructions now cover Android, computer and iPhone Chrome. team.webmanifest start_url is /team?app=team so the Team app knows it is itself.
- No DB step.

## Self sign-ups go to a chosen team member (2026-12-01)

- Platform admin > Marketing teams > Self sign-ups: businesses (Shop, Build, Shamba, Rentals) and schools that sign up with no team member are credited to one chosen person (set to ODWUOR ONGO, TEAM ONGO). Schools with an unknown marketer go there too. "Give them" hands existing unassigned real businesses over, credited from their sign-up date.
- Move: any business or school can be moved to another member from the team page ("Move"), and businesses also from the business page. The new member earns only on payments from then on.
- Zaroda School (feat/send-all-schools): the sales sync now sends every school, empty marketer = self sign-up.
- DB step BEFORE merge: prisma migrate deploy (20270126100000_self_signups_to_team). No new table, so no apply-rls. Merge the POS first, then the School branch.

## Trial end for every business, team app install, apps page ribbon (2026-12-01)

- Platform admin > a business: new Trial box sets the last day of the trial (date, +7/+14/+30 days, End today) for shops (till plan), Build and Shamba alike. Only while on a trial; up to a year ahead; audit-logged.
- Team practice accounts: opening the team page (or the admin team page) now creates any practice business the team is missing, so the Shamba farm arrives without pressing a button. New passwords show to the leader only.
- ZARODA Team app: install offer caught as soon as the page opens, a pop-up "Install" bar on every team page ("Not now" hides it for a week), and "Install app" in the team ribbon with the steps when the browser gives no button.
- /apps: the top ribbon stays put while scrolling and carries "Biashara yako, mkononi mwako".
- No DB step.

## Shamba practice farm for sales teams, shareable apps page (2026-12-01)

- Every sales team now gets a ninth practice business: "Mavuno Dairy & Poultry Farm" (ZARODA Shamba) with the demo farm's cows, goats, flocks, two weeks of milk and eggs, crops, feed, workers, buyers and valuation. Commercial plan to 2099, no phone numbers and no SMS credits, never counted in farm billing. Existing teams press the button that creates missing practice accounts.
- The demo farm's sample data now lives in apps/api/src/farm/farm-sample-data.ts, used by both seed:farm and the practice farms.
- /apps (ZARODA apps) is shareable: a Share button (phone share sheet, or copies the link), "Share on WhatsApp", and a picture, title and description when the link is pasted into WhatsApp, Facebook or X. It opens for anyone, signed in or not.
- No DB step.

## eTIMS for shops that only sell online with Zaroda (2026-11-29)

- Online sales carry their VAT: a taxed item’s VAT is taken out of what the shopper paid (KES 290 = 250 + 80 VAT), so KRA and the books see it instead of zero.
- Settings > eTIMS: “Send only my online shop’s sales” for a business whose shop uses another till system. Only online orders go to KRA, with no stock reports (no stock movement numbers used), and no stock changes are reported; switching it back off reports stock changes from that moment.
- Settings > eTIMS shows how many online sales of the last 30 days KRA has not been sent, and downloads a month’s online sales as CSV (item, price before VAT, VAT, total, sent to KRA; VAT worked out for older sales). Owners and managers also see the reminder on Online Orders.
- DB step BEFORE merge: prisma migrate deploy (20270125100000_etims_online_sales_only). No new table, so no apply-rls.

## Shamba plan limits, yearly by default, install the app (2026-11-27)

- Shamba plan limits: Kienyeji 5 livestock, 200 birds, 2 acres, 2 users; Mkulima 20, 1,000, 5, 5; Farmer 100, 3,000, 10, 8; Commercial 300, 6,000, 20, 20 (Estate unlimited). A farm already over a new limit keeps what it has; the farm home shows "Over your plan" and adding more asks for an upgrade.
- Yearly payment is the default: the Shamba pricing page opens on Yearly (with Monthly), the Plan page and platform-admin farm payments start on yearly.
- Install the app: the back office (shop, Build, Rentals, Shamba) and the till now offer "Install" (Chrome/Edge on Android, Windows, Mac) or "Share > Add to Home Screen" (iPhone), named for the app in use. The online shop and team app already had theirs.
- DB step BEFORE merge: prisma migrate deploy (20270124100000_shamba_plan_limits). No new table, so no apply-rls.

## Shamba: farm inputs apart from farm products (2026-11-27)

- New Production > Farm inputs screen for what comes into the farm: seed, fertiliser, sprays, vet drugs, bought feed and feed ingredients. Add each with its unit and cost; "Received" records a delivery as a goods-received note (stock in at the price paid, owed to the supplier until their bill). Items already added as products can be moved in (and back).
- "Products & prices" is now "Farm products & prices" for farms and lists only what the farm produces (milk, eggs, harvests, home-mixed feed). Field work and spraying pick from farm inputs; harvests, milk, eggs, other produce and buyer deliveries pick from farm products; feed rations can use both.
- Inputs stay POS products underneath (stock, cost, deliveries, books unchanged); farm_inputs marks them. Existing farms: the products already used for spraying, fertiliser, planting, vet drugs and ration ingredients become inputs by themselves.
- Guide: new step 5 "Farm inputs and farm products" (in-app) and a section in docs/farm/USER-GUIDE.md.
- DB step BEFORE merge: prisma migrate deploy (20270123100000_farm_inputs), then apply-rls (new table farm_inputs). Checks: scripts/e2e-shamba-inputs.js (10 pass).

## Livestock value in the books the same day (2026-11-26)

- Today's livestock entry is re-worked on every books pass, so a new market price per kg, a new weight or a change in the herd reaches Livestock (1300) at once (the old entry is reversed and a new one posted; past days stay as they were). Saving the rates on the Valuation screen posts to the books straight away.
- No DB step.

## Stock on the balance sheet (2026-11-26)

- The Stock account now matches what is on the shelves (quantity x cost) for every business. Before, only supplier bills put stock into the books while every sale took it out, so balance sheets showed too little stock (the demo farm showed minus KES 109,374 against KES 193,370 on its shelves).
- Once per business, the stock already on the shelves is booked as owner's capital.
- Goods received on a delivery note are booked as stock owed to the supplier ("Goods received, not yet billed", 2005). The bill for that delivery clears it instead of adding the stock again; a price difference goes to stock.
- Each day the stock is brought up to the shelves for everything else (farm produce, goods returned to the shelf, manual stock-ins, corrections, new costs) through "Stock adjustments and own produce" (5120, in cost of sales).
- Livestock valuation now follows IAS 41: a weighed animal at fair value (weight x market price per kg, less costs to sell, 5% to start), else at cost (bought or born value, feed, vet), less a drop past prime age (at most half). Milk, eggs and young are income and no longer raise an animal's value; they are shown apart as profitability ("Is it paying its way?", profit so far). The asking price is the market value, never below cost + margin.
- Farms carry their livestock in the books: Livestock (1300, asset) kept equal to the herd's value each day; the herd on the farm at the start is owner's capital, later changes go to Change in livestock value (4300, income).
- DB step BEFORE merge: prisma migrate deploy (20270122100000_stock_in_books, 20270122110000_livestock_value). No new table, so no apply-rls. Checks: farm-valuation.util.spec (7), scripts/e2e-shamba-valuation.js (13 pass). Checks: ledger-posting.util.spec (4 new), local passes on the demo farm and builder (books = shelves, balance sheets balance).
## Shamba: PDF reports and statements, animal valuation (2026-11-26)

- Download PDF and Print on every farm report, buyer statement, pay run and sales by enterprise, and on every Accounts statement (profit and loss, balance sheet, trial balance, cash flow, aged debtors and creditors, VAT return, account statement) for every business type. Each PDF has the farm's (or business's) name as its title, the report and period, who prepared it and when, and page numbers. /organizations/me now returns the signed-in user's name for this.
- Valuation: a suggested selling price for every animal and flock: the higher of cost to date (bought price or born value, feed, vet) plus the farm's margin and last weight x the market price per kg, plus the last 30 days' milk or eggs x price x production days, less a yearly drop past prime age (never below the weight value). Missing weights and feed are flagged. Money > Valuation screen with the rates editor (farm managers), a price card on each animal and flock page, and a new "Animal valuation and suggested prices" report (basic reports).
- DB step BEFORE merge: prisma migrate deploy (20270121100000_farm_valuation), then apply-rls (new table farm_valuation_rates). Checks: farm-valuation.util.spec (7), scripts/e2e-shamba-valuation.js (12 pass), scripts/e2e-shamba-reports.js (19 pass).

## New plan pricing (2026-11-25)

- Plans: Basic KES 1,000 a month / 10,000 a year / 3 x 3,500 (1 device, 1 branch); Standard 3,500 / 35,000 / 3 x 12,000 (3 devices); new Business 7,500 / 75,000 / 4 x 19,500 (10 devices, 3 branches); School Supplier 12,000 a year in 2 termly instalments of 6,000 (2 devices). Extra till KES 500 a month or 5,000 a year on any plan.
- Billing choice per business (monthly, yearly, or yearly in instalments): set on the business's page in platform admin; a payment moves the paid-up date by one month, one year or one instalment. MRR counts each the same way.
- Paying Basic and Standard businesses keep what they pay now (their price is kept as their agreed price) until they switch plan or billing. Trials get the new prices. Premium businesses with up to 3 branches move to Business; Premium comes off sale (larger Premium businesses stay on it).
- School Supplier: half in Term 1, half by Term 2; next school year's untouched instalments are re-cut into the two halves, this year's stay as they are.
- Website: new pricing section (Annual/Monthly toggle); Start free trial opens sign-up with the plan and billing, and the trial starts on that plan.
- DB step BEFORE merge: prisma migrate deploy (20270120100000_new_plan_pricing). No new tables, so no apply-rls.

## Zaroda Shamba billing: plan payments, SMS credits, payout fees, commission (2026-11-25)

- Plan & billing (/shamba/plan, owners and farm managers, works while a plan has lapsed): choose a plan monthly or yearly and pay by M-Pesa through ZARODA's Tuma account (Build's flow: callback first, "I have paid - check" as backup). A plan the farm does not fit is refused with what does not fit; Estate is by quote; the free plan is switched to at once. Paying early adds the period on to the current end.
- SMS credits: farms start with 50; payslips and farm reminders now use one credit per text (two for long ones) and stop when credits run out; a text that fails gives its credits back. Bundles are bought by M-Pesa from Build's SMS bundle price list.
- ZARODA's payout fee: each farm wage paid by M-Pesa B2C is charged once from Build's payout fee bands; each finished month becomes a fee invoice paid by M-Pesa. A charge that arrives after its month was paid goes on the current month.
- Platform admin > Shamba: edit plan prices (monthly and yearly), limits and on-sale; farms with plan, status, paid-to date, SMS credits, fees owed and MRR; extend a trial; record a bank, cheque, cash or M-Pesa payment.
- Sales team commission: farm plan payments earn the subscription rate and farm fee invoices the commission rate, same as Build and Rentals ("Shamba" on earnings screens). SMS bundles never count.
- Books: farm payments to ZARODA post to the farm's books as ZARODA fees and to ZARODA's books as income (new account 4065 Zaroda Shamba plans; SMS and payout fees to their existing accounts).
- Fix (farms and Build): when M-Pesa results for several workers in one pay run arrived together, the run could stay "Approved" with everyone paid; the run is now checked again after each result is saved.
- DB: migration 20270119100000_shamba_billing (3 tables, 3 columns on farm_subscriptions), then apply-rls. Run BOTH before merging. Checks: scripts/e2e-shamba-billing.js (19 pass with mock Tuma and mock Daraja B2C).

## Zaroda Shamba F7: reports and books (2026-11-25)

- Reports (farm managers and auditors) at /shamba/reports: profit per enterprise (income from till sales of tagged products, credit deliveries and animals sold, less feed, vet and drugs, muster-roll labour, field inputs and work, and animals bought); cost per litre of milk, per egg, per kg and per acre; herd register; breeding calendar; health and withdrawal register; crop report; wages by worker; buyers who owe. The registers come with basic reports; profit, wages, debtors and downloads with full reports.
- Excel download of any report (same branded sheet as Build) and Print / save as PDF.
- Books: paid wage runs (farm labour against PAYE, NSSF, SHIF, Housing Levy and the money paid), credit deliveries (debtors and sales, with the stock's cost), buyer payments, feed fed and field inputs used now post to the farm's general ledger by themselves; voids are reversed. Farms get three accounts: Feed used (5400), Seed, fertiliser and chemicals used (5410), Farm labour (5420). Accounts (books) and Reports are in the farm menu.
- Hardening: the row-level security coverage check now knows farm_plans and app_income_receipts are platform tables by design (both documented in rls.sql), so it passes in full.
- Full user guide: docs/farm/USER-GUIDE.md.
- No DB step (no new tables; the farm accounts are created by the books on their next pass). Checks: scripts/e2e-shamba-reports.js (19 pass).

## Zaroda Shamba F6: labour and sales (2026-11-25)

- Workers & wages (Farmer plan and up): casual workers with their M-Pesa number and pay a day (never users, never counted toward the user limit); the daily muster roll (present, half day, absent, task); pay runs from the muster with NSSF, SHIF, Housing Levy and PAYE from the shared statutory settings in force at the end of the period (Build's defaults are filled in the first time). A run is prepared by one person and approved by another (the owner may approve their own only when nobody else can), then paid by M-Pesa B2C from the farm's own payout account, by hand-made M-Pesa with its code, or in cash; payslips by SMS. Paid days are fixed; only drafts can be deleted.
- Buyers & credit (Mkulima and up): co-ops, processors, hotels, schools and regular customers with a credit limit, payment days, member number and KRA PIN. Deliveries on credit (milk to the co-op with its session and slip number) leave stock; going past a limit needs a farm manager and is marked. Payments by M-Pesa, bank, cheque (reference required) or cash. What each buyer owes by age (0-30, 31-60, 61-90, over 90; payments clear the oldest first), and a printable statement with balance brought forward.
- Withdrawal at the till: for farms, milk and eggs cannot be sold at the till, online or on credit beyond the fit-for-sale stock (withheld milk and eggs never enter stock), through the inventory.beforeDecrement hook; other businesses are not affected (their type is remembered, no extra database trip).
- Enterprise tags: each product counts toward an enterprise (Fresh milk to Dairy herd); sales by enterprise shows till sales and credit deliveries.
- Voids keep the record and reverse stock and balances. Everything audit-logged. Screens: Workers & wages, Buyers & credit, buyer statement.
- Demo farm: four workers on the muster roll (last week paid in cash), a dairy co-op taking 20 L every morning, a hotel and a school taking eggs on credit, payments, and enterprise tags.
- Still to come: ZARODA's per-payout fee for farm wages (Build charges one), and SMS credits for farm payslips (sent free when SMS is set up).
- DB: migration 20270118100000_shamba_labour_sales (9 tables), then apply-rls. Run BOTH before merging. Checks: scripts/e2e-shamba-labour-sales.js (31 pass on a freshly seeded farm).

## Zaroda Shamba F5: feed (2026-11-25)

- Rations (Mkulima plan and up): a recipe of stock ingredients per batch, the kg a batch makes, species and stage, and its finished feed product (per kg; made automatically when not chosen). Shows the expected cost per kg.
- Mixing batches (Mkulima and up): the feed miller records what went in (the recipe times the batches, or the real amounts) and the kg weighed out, numbered FB-YYYYMMDD-n for tracing (KEBS). Nothing moves until a farm manager approves it; then the ingredients leave stock and the feed comes in at its actual cost per kg, averaged into the feed product's cost. Approved batches are fixed: a mistake is reversed (ingredients back, feed out); a pending one is turned down.
- Feeding (every plan): a day's feeding per flock, group or animal from per-kg feed in stock, costed at the feed's cost; herdsmen record only where they work; managers void (feed goes back).
- Figures: feed cost over 30 days, per litre of milk, per egg and per tray, per head per day for each group and animal, and each feed's stock, daily use and days left. A feed with under 7 days left is flagged on the Feed page and the farm home.
- Everything audit-logged. Demo farm: ingredients, dairy meal mixed and approved 12 days ago and fed to the three cows (about 6 days left, flagged), bought layers mash fed to both flocks, and a layers mash batch waiting for approval.
- DB: migration 20270117100000_shamba_feed (5 tables), then apply-rls. Run BOTH before merging. Checks: scripts/e2e-shamba-feed.js (24 pass on a freshly seeded farm).

## Zaroda Shamba F4: crops (2026-11-25)

- Crop seasons: a crop in a field for a season, with variety, acres (never more than the field), planting and expected harvest dates, enterprise, and the seed supplier and lot number (KEPHIS). Planned -> growing (on planting) -> harvesting (on the first harvest) -> closed (managers).
- Field work: land preparation, planting, weeding, top dressing, spraying, irrigation, scouting. Fertiliser, seed or chemical used comes straight off stock and is costed at the stock item's cost (or a cost typed in); workers and labour cost are kept.
- Spraying (Pest Control Products Board): the chemical, rate, who sprayed and the pre-harvest interval from the label are required. Harvest before the interval ends is refused with the chemical, spray date and first allowed day; the season shows "no harvest until ...".
- Harvests in kg, 90 or 50 kg bags, tonnes, or crates/bunches with kg per unit; into stock when a product is chosen (as kg for products sold per kg). Yield and cost per acre and per kg on every season.
- Voids keep the record and reverse its stock (inputs back in, harvest out). Crops officers and managers record; only managers void and close; a crops officer limited to some fields sees only those. Everything audit-logged.
- Screens: Crops (season cards with harvest, cost and per-kg cost) and each season (figures, field work or spray, harvest, lists). Farm home and guide updated.
- Demo farm: DAP, CAN and Duduthrin in stock; maize on 6 acres sprayed 5 days ago (harvest blocked 9 more days); beans on 2 acres with 720 kg harvested into stock.
- DB: migration 20270116100000_shamba_crops (3 tables), then apply-rls. Run BOTH before merging. Checks: scripts/e2e-shamba-crops.js (27 pass on a freshly seeded farm).

## Address routing runs on every page (2026-11-25)

- The back office routing (middleware.ts) only ran on "/": its page pattern had a single backslash, so every address ending in letters (/shamba, /login, /construction/...) skipped it. POS_DOMAIN, product addresses and the other-product redirects therefore had no effect on live. The backslash is doubled; the routing now runs on every page except Next's files, the favicon and files with an extension.
- With POS_DOMAIN set on Vercel, sign-in and working screens on build., rentals. and shamba. now move to the main address; their welcome, pricing, guide and sign-up pages (and the construction client portal) stay.
- No DB step.

## Shamba: selling produce from the farm menu (2026-11-25)

- The Shamba menu has a Selling section: Sales, Products & prices (owners and managers), Stock, Buyers and Open the till. The shared screens are titled ZARODA SHAMBA for farms.
- The farm home has a "Ready to sell" card: milk and eggs in stock with their prices, Open the till, Sales, Change prices and Stock.
- The produce settings now return what is in stock (inStock) for milk and eggs.
- Demo farm seed gives the farm a till ("Farm gate till"), like a real sign-up. Checked: a farm manager signs in on the till by PIN and sells 2.5 L of milk for KES 150; milk stock drops by 2.5 L.
- Still to come in F6: blocking the till from selling produce under withdrawal, credit buyers and statements.
- No DB step.

## Each product on its own address (2026-11-24)

- Until POS_DOMAIN is set, a page of another product opened on a product address moves to that product's own address: a farm opened on build.zarodasolutions.app goes to shamba.zarodasolutions.app (and Build and Rentals the same way). Once POS_DOMAIN is set, everything still moves to the main address as before.
- Signing in on the wrong product address hands the session to the right one through /auth/callback, so nobody signs in twice.
- The farm dashboard links to Milk, Eggs and Yields, and no longer says milk and eggs are coming.
- No DB step.

## Rentals only for rental businesses (2026-11-24)

- The Rentals server now refuses any business that is not a rental business (like Build already does): properties, tenants, rent, adverts, short stays, M-Pesa settings and the Rentals plan. A farm, shop or contractor gets "This is only for rental businesses (ZARODA RENTALS)." The business type is remembered for a minute, so this adds no database trip to most requests.
- Public pages (houses to let, short-stay booking), the tenant portal and payment callbacks are unchanged.
- The Rentals screen sends another kind of business to its own home (a farm to Shamba) instead of the shop Sales page.
- No DB step.

## Zaroda Shamba F3: milk, eggs and other produce (2026-11-24)

- Milk: a milking sheet for phones. Pick the day and milking (morning, midday, evening), type each cow's (or group's) litres and what it was for: for sale, calves, home or poured away. Each milking can be recorded once per cow; corrections are voids that keep the record.
- Eggs: each flock's day (good, cracked and small eggs, feed eaten, birds died), with lay %. Deaths come off the flock's count; voiding gives them back.
- Produce becomes POS stock: milk for sale and good eggs (as trays) go into the stock of the chosen branch as PRODUCTION movements, so the till sells them. "Make milk and egg products" creates Fresh milk (per litre) and Eggs (tray of 30) for a new farm.
- Withdrawal blocks sale: milk or eggs from an animal or flock under a treatment withdrawal are saved as withheld and never reach stock, even if marked for sale.
- Other produce (honey, manure, fish...) is recorded and, when a product is chosen, put into stock.
- Yields & produce: milk, eggs, lay %, feed and deaths by day (30), week (12) and month (12), with bars, and each cow's litres a day over 30 days.
- All records and voids are audit-logged. Herdsmen and managers record; only managers void or change the settings; people limited to some units see only their animals and flocks.
- Demo farm: two weeks of milkings and egg records (the treated cow's milk withheld), 12 kg of honey, and the produce in stock.
- DB: migration 20270115100000_shamba_production (4 tables), then apply-rls. Run BOTH before merging. Checks: scripts/e2e-shamba-production.js (27 pass on a freshly seeded farm).

## Password reset options (2026-11-24)

- "Forgot password?" on the sign-in page: a 6-digit code goes to the account's email (15 minutes, 5 tries, works once, 3 codes an hour). The page answers the same whether or not the email has an account.
- "My password" at the bottom of every sidebar (shops, Build, Rentals, Shamba): change your own password with the current one.
- Staff > "Set password": an owner can set the password of anyone but an owner; a manager can set it for staff below manager. Refused for someone who also works for another business (they use Forgot password).
- Every change is written to the audit log of each business the person belongs to.
- DB: migration 20270114100000_password_reset_codes (new table, no tenant RLS like users). Run migrate deploy BEFORE merging; apply-rls only adds a comment.

## KRA eTIMS in the platform admin (2026-11-24)

- New platform admin page "KRA eTIMS": save ZARODA's GavaConnect consumer key and secret for test and live (secret stored encrypted, never shown again), with "Save and test" and "Test connection" asking KRA's gateway for a token. Saved keys replace the ETIMS_*_CONSUMER_* server settings within a minute; those stay as the fallback.
- Every business with eTIMS listed: on/off, test or live, PIN, each branch device's status and last error, and documents sent / waiting / refused / needing a person.
- "Allow live" per business (after KRA certification). The business then sees "Switch to live" on its eTIMS page; switching needs every branch disconnected first, because each device key belongs to one KRA system. Live can only be withdrawn while the business is back on test. All admin actions are audit-logged.
- DB: migration 20270113100000_etims_platform_admin, then apply-rls (adds a read-only platform policy on etims_settings). Run BOTH before merging.

## One sign-in and a role-based sidebar (2026-11-23)

- One sign-in for everyone at the main address (zarodashop.com/login opens it): shops, hotels, Build, Rentals and Shamba. Each person lands on their own home. The Build, Rentals and Shamba addresses keep their welcome, pricing, guide and sign-up pages. Their sign-in and working screens move to the main address once POS_DOMAIN is set; sign-up hands the new session over without asking for the password again.
- A scrollable left sidebar (a slide-out drawer on phones) replaces the top menus. It lists only what the person's role and business type allow (lib/menu.ts), grouped (Main, Your business, Stock, Customers, People, Money, Help). Home tiles follow the same list.
- Supervisors and cashiers can now sign in on the web. Supervisors see Sales, Shifts, Reports, Inventory, Stock count, Waste, Customers, Lipa polepole, Roster, Online orders and their business screens. Cashiers see Home, Sales (their own sales only, enforced by the API) and Guide. Any other address sends them home. Construction and farms keep their own role lists.
- No DB step. Set POS_DOMAIN=app.zarodashop.com on the back office (Vercel) to move sign-in onto the main address.

## Zaroda Shamba F2: livestock and husbandry (2026-11-22)

- Animals one by one (ear tag unique per farm, breed, sex, birth, mother/father or semen code, bought or born) and groups/flocks with a head count and its history (born, bought, died, sold, slaughtered, culled, moved out, corrections; never below zero). Head and bird limits now count toward the plan, refused with an upgrade message.
- Drugs with milk/meat/egg withdrawal days (prescription-only ones recorded by the vet or farm manager). Health records (sick, treated, vaccinated, dewormed, dipped, checked) set withdrawal dates: the animal or flock shows "Withheld", and selling or slaughtering it is refused until the meat withdrawal ends. Wrong entries are voided with a reason, never deleted.
- Vaccination/deworming/dipping programmes (Mkulima and up): every animal and flock of that kind gets its dose on the due list; recording the dose schedules the next. Daily SMS then email reminders 7, 3 and 1 days before, on the day and once when overdue (FARM_REMINDERS=off turns them off).
- Breeding: heat, service/AI (expected birth by species; drying off 60 days before for cows), pregnancy checks, drying off, births registering each young one with its mother and sire, abortions. Weights and body condition. Moves between units; sold/died/slaughtered/culled/lost with amount, buyer and permit. Unit-limited staff (e.g. the herdsman) see and record only their pens. Everything audit-logged.
- Back office (mobile-first): /shamba/animals, /shamba/animals/[id], /shamba/groups/[id], /shamba/health; dashboard tiles for overdue, due this week, births in 30 days and withheld produce.
- Migration 20270112100000_shamba_livestock (9 tables, 7 enums) + rls.sql (9 farm tables): run migrate deploy then apply-rls BEFORE merging. Demo farm seed adds a herd, flocks, drugs, programmes, a cow under withdrawal and a cow in calf. Tests: src/farm/farm-livestock.util.spec.ts (11), scripts/e2e-shamba-livestock.js (26 checks).

## Zaroda Shamba F1: farm management foundation (2026-11-22)

- New business type FARM (Zaroda Shamba, docs/farm). Plans in farm_plans seeded from 05-pricing-plans.md (Kienyeji free, Mkulima 1,000, Farmer 2,500, Commercial 6,500, Estate quote); new farms get a 14-day Farmer trial; read-only once lapsed.
- FarmGuard + @FarmRoles/@FarmFeature; acres (fields and paddocks) and users (people with a farm role) limits refuse with an upgrade message. Farm settings, layout units (blocks, fields, paddocks, pens, poultry houses, ponds, stores, feed mill), enterprises and farm roles (owner, manager, herdsman, vet, crops officer, feed miller, storekeeper, sales, auditor; optionally limited to units). Everything audit-logged.
- Back office: SHAMBA_DOMAIN routing (shamba.zarodasolutions.app; ?product=shamba locally), Shamba welcome, pricing, guide, sign-up and sign-in, and /shamba, /shamba/layout, /shamba/enterprises, /shamba/staff. FARM businesses signing in on the POS address are sent to Shamba. Team members can sign up farms.
- Migration 20270111100000_shamba_foundation (6 tables, 4 enums, plans) + rls.sql (5 farm tables): run migrate deploy then apply-rls BEFORE merging. Demo farm: pnpm --filter api seed:farm (owner@shamba.demo / password123). Tests: src/farm/farm-plans.util.spec.ts, scripts/e2e-shamba.js (14 checks).

## Petty cash, for businesses and for ZARODA (2026-11-19)

- Businesses (every type): /petty-cash. Boxes per branch with a float and a keeper; vouchers (PCV-) that are also Expenses paid with PETTY_CASH (so profit, the VAT return and the books include them), refused above what the box holds; top-ups from the till, M-Pesa or bank (default: back to the float); counts (shortage = cost, surplus = other income); voids with a reason (a voucher's expense is removed; a top-up only while unspent); a printable petty cash book with balances brought and carried forward. Petty-cash expenses cannot be changed or deleted on Expenses. Audit-logged.
- Books: new account 1005 Petty cash (counts as money in the cash flow); top-ups and counts post as source PETTY_CASH; voided ones are reversed.
- ZARODA: Petty cash tab in ZARODA's books: vouchers (ZPCV-) charged to any ZARODA cost account except income tax, top-ups, counts, a float setting, the book; each posted at once as an automatic entry (cannot be reversed by hand), voiding reverses it. Platform-admin audit log.
- Migration 20270106100000_petty_cash (3 tables, an enum, platform_ledger_settings.pettyCashFloat); run `prisma migrate deploy` then `apply-rls` BEFORE merging. Test: scripts/e2e-petty-cash.js (42 checks).

## ZARODA's books: tax and tithe before net profit (2026-11-19)

- ZARODA's profit and loss now runs: income, less expenses = profit before tax; less income tax (new account 6800) = profit after tax; less the tithe (20% of the profit after tax, nothing in a loss) = net profit. The rate is a setting on the books page (0-100%).
- The tithe is worked out from the books, not posted. The balance sheet shows it owed under 2200 Tithe set aside, not yet given (and keeps it out of the owners' profit); giving it is a journal (debit 2200, credit the bank or M-Pesa).
- Migration 20270105100000_platform_tithe (platform_ledger_settings.titheRate, default 20). No RLS step. e2e-ledger.js now 179 checks.

## School uniforms: a business type that makes uniforms with tailors (2026-11-18)

- New business type at sign-up: "School uniforms" (`UNIFORM_MAKER`). It has every school supplier screen (schools, price list, orders, invoices, quotes, tenders, school-term plans) plus **Tailoring**.
- Tailoring: tailors (not staff logins); jobs (TJ- numbers) give a tailor N pieces of one size, and the materials (the piece's recipe x N) leave stock at once, refused if short; hand-ins of good and rejected pieces put good pieces into stock at materials share + pay per piece (weighted into the piece's cost) and earn the tailor the rate; close a job early with a reason, or cancel one nothing came back on (materials return); tailor payments (cash, M-Pesa, bank; voided, never edited), balances, advances and statements. Everything audit-logged.
- Books: work handed in posts Stock / Owed to tailors (new account 2160); payments post Owed to tailors / cash, M-Pesa or bank; a voided payment is reversed.
- "Made in advance" (`madeAhead`) on items: the recipe is then a bill of materials used when the item is made, and a sale takes the item itself. Recipes on everything else are used at sale as before. Sets are items whose recipe is finished pieces: the till, the online shop and school deliveries take the pieces (and a delivered set is costed from them; the order screen shows how many complete sets the pieces make). Items made by production orders are marked made in advance too, which stops a sale of a finished good also taking its raw materials.
- Fix: school order, delivery note, invoice, credit note, receipt, quote and contract numbers were unique across ALL businesses while each business numbers from 0001, so a second school supplier's first document failed. They are now unique per business.
- Sales team training businesses gain "Vazi Bora Uniforms": materials, shirts and shorts by size with their materials and tailor rates, a full set, two tailors (a finished job with a reject, partly paid; a job still open), and two weeks of till sales. Teams get it by pressing "Create training accounts" again.
- Migrations 20270104100000_uniform_maker (5 new tables, enum values, variant columns) and 20270104110000_school_numbers_per_business; run `prisma migrate deploy` then `apply-rls` BEFORE merging. Test: scripts/e2e-uniform-maker.js (62 checks).

## School joining link (2026-11-17)

- A school supplier shares a joining link (`/schools/<slug>/join`, copy / WhatsApp / text / email on Schools). The school fills in its details and chooses its own PIN; it waits as PENDING (no sign-in, no orders) until the supplier approves or turns it down. The supplier is emailed; the school is texted/emailed on approval. "Stop new schools joining" switches the link off.
- A school can join any number of suppliers with the same email and phone; each supplier keeps its own record, PIN and credit terms.
- The joining form refuses a school already registered (or waiting) with that supplier by phone or by name; names are compared ignoring case, punctuation, "the", "school" and short forms (Sec., Sch., Pri., St.).
- Migration 20270103100000_school_join_link (enum value SchoolStatus PENDING, school_portals.joinEnabled). No new tables. Test: scripts/e2e-school-join.js (27 checks).

## Online shop for training (demo) shops; user guide (2026-11-17)

- Training businesses are hidden from the tenant list, so their Online Shop could not be switched on. The sales team page in the platform admin now has "Switch on online shop" / "switch off" beside each practice shop (not rentals or construction). It uses the same switch as a real tenant.
- Practice shops never appear in the public shop directory or the hotels list, so real shoppers cannot order from them. They open from their own link for demos once their payments are set up (Tuma or M-Pesa), like any shop.
- User guide (POS): where the shop is (estate + map pin), how far it delivers (km / counties / all Kenya), and how shoppers order now (no account needed, private order link, remembered details, location check, Buy again). No DB step.

## Shops placed by estate and map pin; delivery by distance, county or all Kenya (2026-11-17)

- A shop sets its shopping centre or estate (shown and searchable) and a map pin ("Use my location" while standing in the shop) under Online shop settings, and chooses how far it delivers: within N km of the pin (boda riders), whole counties (as before, the default), or anywhere in Kenya (hardware and big items by vehicle).
- Shoppers tap "Use my location" (kept on the phone) or pick a county: shops are listed nearest first with the distance, and each card says whether it delivers to them. Checkout for a km-based shop asks for the shopper's location; the server checks the distance again (straight line), and a km shop without a pin yet falls back to its counties. A Kenya-wide shop offers all 47 counties.
- The shopper's location is stored on a delivery order (`deliveryLat/deliveryLng`) only when they shared it.
- Migration `20270102100000_shop_location_reach` (columns only, no RLS change): migrate deploy BEFORE merge.

## Shorter online checkout (2026-11-17)

- No account needed to order: a shopper gives only their M-Pesa number and pays. The M-Pesa prompt proves the phone is theirs. They follow the order through a private link (`/orders/<id>?k=...`, only a hash kept, page sends no referrer), also saved on that phone under My orders, including choosing a rider and the delivery code. New public endpoints under `/public/orders` (create, view, pay again, check, cancel, delivery, choose rider), throttled per address; a number gets at most 3 unpaid guest orders per shop at a time. Guest orders are never joined to an account by phone number (accounts are not phone-verified), so a guest's address can't leak to someone who registered their number.
- One short checkout screen: pick-up/delivery as two buttons, the M-Pesa number and name shown as text with "Change" once known, note hidden behind "+ Add a note", far-pickup tick box replaced by a warning line. The phone remembers name, number, pick-up/delivery, county and address; signed-in shoppers' name is saved to their account.
- "Buy again" on finished orders puts the same items back in the cart at today's prices (sold-out items left out) and opens checkout.
- No DB step.

## Zaroda School subscriptions in ZARODA's books (2027-01-01 migration)

- Zaroda School now reports every school's successful subscription payment (marketer or not) to `POST /sales-sync/school` (`receipts`). They are stored in `school_subscription_receipts` and posted to ZARODA's own books (platform admin > Accounts) as money in "M-Pesa and Tuma" and income in the new account 4090 "Zaroda School subscriptions" (source "Zaroda School subscription", memo shows the school and M-Pesa receipt). Payments before the books' start date are not posted, like every other source.
- Migration `20270101100000_school_subscription_receipts` (platform-level, no RLS policy, on the RLS exclusion list): migrate deploy BEFORE merge. Merge this BEFORE the Zaroda School change that sends receipts (the POS refuses unknown fields).

## School commission is yearly (2026-11-16)

- Schools pay a year at a time, so a team member earns the team's subscription share, all at once, on a school's first year only: its first payment plus any streams added in the 10 months after it. The renewal earns nothing and schools give no onboarding bonus. The earning window starts at the first payment, so a long free period never costs the member.
- Fix: a school is credited from its sign-up date, not from when the POS first heard of it, so payments made before the first sync still earn. No DB step.

## Shareable team sign-in card (2026-11-16)

- When a team leader or member is added, or their password is reset (platform admin team page, and a leader's Members page), the sign-in card shows the full Team app sign-in link with the email and temporary password. Each has its own Copy button, plus Copy all and Share (phone share menu; WhatsApp on a computer). Shared `CredentialsCard` in @zaroda/ui. No DB step.

## Sales teams earn on Zaroda School (2026-11-16)

- Team members get a Zaroda School sign-up link (Team app > Schools, `SCHOOL_APP_URL/auth/signup?agent=<member id>`). A school that signs up through it, or names the member's phone/email as marketer, is credited to that member for good.
- Zaroda School reports those schools and their subscription payments to `POST /sales-sync/school` (header `x-sales-sync-key` = `SCHOOL_SALES_SYNC_KEY`, 24+ chars). Repeat-safe: a school is never moved, a payment is stored once.
- The earnings engine treats each school like a business: same team rates, leader override, bonus on the second payment, earning window and cap; nothing earned while the school is suspended. Earnings show app "School" in the Team app and platform admin.
- Migration `20261231100000_school_sales_teams` (tables `sales_schools`, `sales_school_payments`; platform-level, no RLS policy, on the RLS exclusion list). Run migrate deploy BEFORE merge. The Zaroda School side (sending the reports) is a separate change in that repo.

## Gold lines on the ribbons (2026-11-10)

- Every app's top ribbon has a gold line along its bottom edge and the bottom "Powered by" ribbon one along its top edge, dividing them from the page (shared TopRibbon/BottomRibbon, plus the Construction headers). No DB step.

## School supplier price shown per year (2026-11-09)

- The school supplier plan is KES 12,000 a year. The pricing page showed it as "School Supplier (per term) ... /365d", which read as 12,000 each term. Plan renamed "School Supplier" (migration `20261230100000_school_supplier_plan_name`, data only), price shown "/year" with its own tagline; platform admin labels say "/year". The year's fee is still split 50/30/20 across terms (Term 1 / 2 / 3), unchanged.

## ZARODA Team app (2026-11-09)

- The team portal is an installable app, "ZARODA Team" (own icon: gold Z with an orange TEAM badge, full screen, theme navy): Install button on the sign-in and home pages (Android/desktop prompt; iPhone gets the Add to Home Screen steps). public/team.webmanifest (scope /team), public/team-sw.js (caches app files only, never API calls).
- Optional own address: set TEAM_DOMAIN (e.g. team.zarodashop.com) on the back office and point the domain at it; its / and /login open the team app. Platform admin forwards old links to NEXT_PUBLIC_TEAM_URL when set, else NEXT_PUBLIC_BACKOFFICE_URL.
- The "Sales team" card is not on the public zarodashop.com page; members get the link from their leader or the platform admin.
- Adding a leader or member (platform admin or team leader), and resetting their password, now emails them the sign-in link and temporary password (Resend), and texts it too when they have a phone (Africa's Talking). The link is `TEAM_APP_URL/login` when set on the API, else `BACKOFFICE_BASE_URL/team/login`. The screen says whether it went by email/text; the password is still shown once as a fallback. No DB step.

- Sales team leaders and members now sign in at the back office (`/team/login` on app.zarodashop.com) instead of the platform admin. Same pages: home with training accounts, shops, riders, earnings, setup fees, members. Tab title "ZARODA Team".
- The platform admin's old `/team/...` addresses forward to the same page on the back office when `NEXT_PUBLIC_BACKOFFICE_URL` is set on the platform admin; the team page's "sign in at" hint uses it too.

## Sales team training accounts (2026-11-09)

- Every new sales team gets 8 training businesses, one per business type (Retail, Restaurant, Pharmacy, Salon, Hotel, School supplier, Property rentals, Construction), with sample data: products with stock, customers and two weeks of cash and M-Pesa sales for the shop types; tables (restaurant), rooms (hotel), chairs (salon), schools as customers with school prices (supplier), 2 properties / 10 units / 7 tenants on leases (rentals), and 2 projects on an active Contractor plan (construction).
- One owner login per training business, shared by the team (`<type>.<team>@training.zarodasolutions.app`). Passwords are shown once when made; the platform owner and the team leader can issue a new one. Members see the logins on their portal home page; the leader resets.
- Training businesses are marked `isDemo`: plans paid up to 2099 (never billed), not attributed to the team (no commission), left out of platform analytics, construction MRR and the main business list. Made-up customers and tenants have no phone numbers, so no text can reach a real number.
- Teams that existed before get a "Create training accounts" button on their admin page.
- Migration `20261229100000_team_training_accounts` (`organizations.isDemo`, table `sales_team_training_accounts`, platform-level like sales_teams) then apply-rls.

## Online shop for shops on another POS, plan limits, team setup fees (2026-11-03)

- Plan limits are now enforced: adding a till or branch beyond the plan is refused with an upgrade message (the system's own online-shop, front-desk, school and construction terminals do not count; what exists keeps working). The free Online Shop only plan has no tills, and its self sign-up no longer makes one. Unpaid plans are still only a warning label.
- Platform admin can change a business's plan (business page): onto a free plan nothing falls due; free to paid starts a 14-day trial; paid to paid keeps the paid-up date. Audited.
- Update stock from another POS (back office, /stock-update): upload the other system's stock list as CSV (SKU or barcode, stock and/or price; common column names such as item_code, qty and selling_price understood), preview, then apply in one go. Stock changes are stock-count movements; price changes are audited.
- Automatic sync: an owner makes a sync key (shown once, hash kept, can be switched off) and the other POS sends `PUT /stock-sync` with up to 5,000 rows; applies at once unless dryRun. New table `stock_sync_keys` (RLS, with a prefix-only lookup like construction API keys).
- Online stock buffer (Online shop settings): hold back N of each item online so it stops selling online before the other POS sells the last one. Sold-out items were already hidden from checkout.
- Team setup fees: members record the one-off setup fee they charged a business they set up and kept in cash (one per business, receipt number SF-YYYY-XXXXXX), within the range the platform owner sets per size (small / medium / large) and optionally per business type. Not an earning, never paid out. Admin page Teams > Setup fees (ranges, totals per member, void with reason); members' portal page Setup fees (leaders see the team's).
- Migration `20261228100000_stock_sync_setup_fees` (starting ranges KES 1,000-3,000 / 3,000-10,000 / 10,000-30,000) then apply-rls. Local checks: scripts/e2e-online-only.mjs (24) and e2e-online-only-admin.js (10).

## Free "Online Shop only" plan (2026-11-03)

- New plan `ONLINE_ONLY` (KES 0, no tills, 1 branch) for a shop that sells in-store on another POS: never falls due (paid-up 2099, not a trial), recording a payment on it is refused, and its online shop add-on is switched on at sign-up. ZARODA earns the 3% shopper convenience fee; sales teams earn their commission rate on those fee invoices as usual.
- Sign-up page: "I already have a POS and only want the online shop" (preset by `/signup?plan=online`); admin and sales-team onboarding can pick the plan (no tills are created). Pricing page: "Already have a POS? Online Shop only: KES 0".
- My subscription shows the free plan; the AI Business Analyser stays for paid plans only. Plan editor accepts KES 0 and 0 tills.
- Migration `20261227100000_online_only_plan` (adds the plan row; no RLS change).

## Sales team commission across every app (2026-11-02)

- Marketing teams now earn from construction and ZARODA RENTALS as well as POS and the online shop, with the same team rates everywhere: the subscription rate on each plan payment (construction plans and extra projects, rentals subscriptions) and the commission rate on each paid fee (construction payout fees, rent collection fees). Adverts and SMS bundles do not count.
- Each app is stopped only by its own unpaid plan (an unpaid POS plan no longer blocks construction earnings); the onboarding bonus is paid on the second plan payment in any app; the payout cap covers all the business's apps together.
- Every earning records its app (`sales_earnings.sourceApp`, existing rows backfilled). Team earnings admin page: app filter and earnings per app this month; members see the app on each line.
- Migration `20261226100000_sales_earning_app` (no RLS change).
- Demo team: `pnpm --filter api seed:sales-demo` makes "Demo Sales Team" with a leader and a member (fresh passwords printed each run) and assigns them Demo Retail Co and Uriri Builders Ltd.

## ZARODA RENTALS: short stays (Airbnb-style lets) (2026-11-02)

- A vacant unit can be let by the night: nightly and Friday/Saturday rates, cleaning fee, fewest nights, most guests, check-in/out times, directions, door code (encrypted), cleaner, and an owner when managed for someone else. While on, it cannot take a lease or a Houses to let advert. Comes with Starter and Pay-as-you-collect.
- Bookings direct or from Airbnb / Booking.com / other sites (their price, fee and confirmation code typed as shown). No double bookings: clashes with other bookings, hand-made blocks and booking-site calendars are refused. Check in, check out (early check-out moves the cleaning), change dates, no-show, cancel. Payments and refunds with receipt numbers, voided not deleted; payouts from the booking sites.
- Calendar sync both ways by iCal: each unit reads its Airbnb / Booking.com calendars every hour (booking sites' addresses only, https, redirects checked) and offers its own calendar link per site (busy dates only, no guest details; a new link cuts off the old).
- Night-by-night calendar for all units, cleaning list (made with each booking, due on check-out day, marked done by the caretaker or cleaner), owners with commission and monthly owner statements (nights shared across months, booking-site fees, commission, unit expenses, payable; CSV).
- Guest messages for direct bookings (confirmation, directions and door code the day before, thank-you) and a text to the cleaner at check-out: text when switched on, else email; each sent once.
- Caretakers work the calendar, bookings, payments and cleaning for their properties only. New Short stays tab in Rentals; rentals guide, welcome page and POS marketing advert updated.
- Migration `20261225100000_rental_short_stays` then apply-rls. e2e-rental-stays 69 checks.

## Construction C9: power-line contractors (2026-11-02)

- EPRA licences: the company's EPRA electrical contractor licence is a compliance document with its class (A1, A2, B, C1, C2). The highest line voltage each class covers is a company setting on the Compliance page (confirm with EPRA). Electrical tenders and projects take the line voltage; saving one without a valid EPRA licence that covers it is refused, unless the Director overrides with a reason (like the NCA cap). Electricians' EPRA licences are recorded per person on Staff, with expiry alerts at 60/30/7 days.
- Free-issue (client-supplied) materials per project: items, received / issued / returned / damaged moves, balances on hand; issuing more than is on hand is refused. Kept apart from the company's own stock. CSV download.
- Line sections (chainage from-to km) with targets for poles, stays, conductor km, transformers and services, and daily progress per section with percentages per section and for the whole line.
- Wayleaves (landowner, parcel, chainage, compensation, status, signed consent file), crossings (road, rail, river, pipeline, power line; authority approvals with expiry alerts and file), and the as-built asset register (poles, stays, transformers, switchgear, services with tag, serial and GPS; CSV for handover).
- Project page gains a "Power line" tab; the site screens gain "Line work" for phones (today's progress, record a pole with the phone's GPS, client materials). All writes audited; tables carry RLS.
- Migration `20261224100000_construction_power_lines` then apply-rls. Demo: Uriri Builders gets the Rongo-Kamagambo 11 kV REREC line. e2e-con-powerlines 55 checks.

## VAT on purchases follows eTIMS (2026-11-01)

- KRA only allows VAT on purchases to be claimed from the supplier's eTIMS invoice. VAT on a bill or expense now counts as claimable only with the supplier's KRA PIN and the eTIMS invoice number, or when the bill or expense is linked to the invoice KRA holds (then KRA's VAT figure is used and it is marked "checked with KRA"). Without them the VAT is a cost, in the books and on the VAT return.
- Expenses take the supplier's KRA PIN, name and eTIMS invoice number; bills take the eTIMS invoice number (the PIN comes from the supplier) and gain "VAT details" to add them later.
- Purchases and KRA: each supplier invoice downloaded from eTIMS shows its VAT and can be linked to its bill or expense (suggested by PIN or same amount); accepting an invoice for a delivery links that delivery's bill. Links and unlinks are audited.
- VAT return: the purchases list for iTax (supplier PIN, name, date, invoice number, value, VAT; CSV), VAT not claimable and why, KRA invoices to you not yet entered, and a warning when sales have not yet been confirmed by eTIMS.
- Merged the eTIMS purchases and stock movements work (`feat/etims-purchases-stock`) into this branch. Migration `20261221100000_vat_claims`. e2e-ledger 167 checks, e2e-etims 219.

## Accounts: cash flow, aged debtors and creditors, VAT return (2026-11-01)

- Statements gain four tabs: Cash flow (money in and out by trading / investing / financing, reconciled to cash at the start and end), Aged debtors (school invoices, construction IPCs due 30 days after certification, retention, rent) and Aged creditors (supplier bills, approved subcontractor valuations, retention we hold), each compared with the books, and the VAT return for a month (output VAT by VAT class, refunds, input VAT, withholding VAT certificates, what to pay KRA or carry forward). All download as CSV.
- Supplier bills, bills made when goods are received, and expenses can carry the VAT on their invoice or receipt. That VAT goes to a new account "VAT paid on purchases (claimable)" (1165) and not to stock or cost. "What you owe" shows VAT less what is claimable, and paying VAT uses up the claimable VAT.
- Migration `20261220100000_vat_on_purchases` (existing bills and expenses: no VAT). The new account is added to every business's chart on first use. e2e-ledger now 141 checks.

## Construction C8: add-ons, construction in the general ledger, Enterprise (2026-11-01)

- Extra project slots bought by M-Pesa from the Plan page (and offered right where a project is refused for the limit, on plans that sell them): the first period is pro-rated to the paid-up date, then slots renew with the plan. Slots can be given back while open projects still fit. Buying add-ons never moves the plan's paid-up date.
- SMS credit (100 to start): payslips and expiry alerts use one text each (two for long ones); a text that fails is given back; when credit runs out texting stops and the Director gets a notice. SMS bundles bought by M-Pesa.
- ZARODA payout fee on every M-Pesa wage payout (Daraja cost + markup, by amount band), shown on the pay run; each finished month's fees become an invoice paid by M-Pesa from the Plan page. Accounts or the Director pay add-ons.
- ZARODA admin: Construction > Price lists edits the SMS bundles and the payout fee bands (placeholder figures to replace); the billing report shows fees owed.
- General ledger: certified IPC invoices with retention held by the client in its own account, IPC payments and withholding certificates (tax credits), retention release, paid site pay runs (wages, NSSF / SHIF / Housing Levy / PAYE owed), subcontractor work approved and paid (with retention we hold), materials issued to site (at cost; wastage as a loss), and every payment to ZARODA. Site wages, materials used and subcontractors are cost of sales, so gross profit is the job's profit. Every construction entry (IPC invoices included) names its project, and the profit and loss can be run for one project. Accounts is now in the construction menu (owner and office managers). ZARODA's own books record plan, SMS and payout-fee income.
- Enterprise: branch offices (office staff see only their office's projects; new projects belong to the creator's office), custom roles made from company jobs with their own approval limit, and read-only API keys (projects, certified IPCs, reports as JSON; hash stored only, revocable, 60 requests a minute) at `/construction-api/v1`. Director only, all audited; new "Offices & API" screen.
- Fix: recording a staff member's NCA card expiry was always refused (date check was broken).
- Migrations `20261218100000_construction_addons` (+ `rls.sql`) and `20261219100000_ledger_projects` (project on journal entries; other businesses' postings are unchanged); seed adds 500 texts bought, last month's payout-fee invoice (unpaid) and a Kisumu office (used once on Enterprise). e2e now 642 checks; unit 1569.

## Construction C7: reports, dashboards and hardening (2026-11-01)

- Reports screen with eight reports: project cost vs BQ budget, cash flow, IPC & retention, material reconciliation, labour cost, compliance expiries, safety statistics (with LTIFR) and NCA category utilisation. Each can be filtered by project and dates, downloaded as Excel and printed / saved as PDF. Basic reports are on every plan; cash flow, labour, NCA and exports need Contractor or higher (402 with an upgrade prompt). A read-only (lapsed) account can still run and export them.
- Who sees what follows docs/construction/02: Director and company-wide roles see every project, project roles only their own projects. Worker personal details are never in a report.
- Director / Contracts Manager overview on Home (all open projects: certified, cost, margin, owed, retention, on site today, behind programme, approvals waiting). Project Manager dashboard as the first tab of each project. Site staff see it without the money.
- Super-admin billing report: MRR, tenants per plan by status, trials ending in 7 days, grace and suspended tenants, and sales-agent commissions (15% of first-year plan payments by default, a per-team setting, payable after the second payment).
- Hardening: a permission test checks every construction endpoint against the 02 matrix (exceptions listed with reasons), plan features against 05, audit-log coverage of every write, validation of every request field, and that only global tables bypass the tenant. Storekeepers and timekeepers no longer see contract sums, the client or consultant contacts. Paging (`take`/`skip`) on the long lists; query values (dates, GPS, project filters) are validated. New indexes on project, tenant, date and foreign-key columns.
- e2e: reports cross-checked against the database, role refusals per area, and a database-level check that no construction table shows another business's rows.
- Plain-English guide per role: `docs/construction/USER-GUIDE.md`.
- Migration `20261217100000_construction_reports` (indexes + `sales_teams.conCommissionRate`); seed adds a second, late-running project "Oyani Market Sheds".

## Construction C6: casual payroll and the external portal (2026-10-31)

- Pay runs per project and period, worked out from the muster roll (days present x daily rate, half days count half). NSSF (up to the ceiling), SHIF (with its minimum), Housing Levy and PAYE bands with personal relief all come from `con_tax_settings` in force on the last day, scaled to the pay period. New settings keys: PAYE_BAND_1-5, PERSONAL_RELIEF; NSSF and SHIF now carry their ceiling / minimum. Missing keys are added automatically for existing businesses.
- Accounts prepares, someone else approves (never the preparer). Paid by M-Pesa B2C from the business's **own** Daraja account (saved encrypted under Settings), or marked paid in cash / by an M-Pesa payment made by hand. Safaricom's results settle each line; failures are shown and can be paid again. Payslip by SMS after payment. Overlapping pay periods are refused.
- Core: `MpesaB2cClient.sendFrom()` pays from a given account (commission payouts unchanged); `MPESA_B2C_BASE_URL` points it at a test double. `AuditLogService` names non-staff actors (`portal:<id>`, `system:mpesa`) in the entry instead of `actorId`.
- External portal at `/portal` on CONSTRUCTION_DOMAIN: clients, client's QS / architect / engineer and subcontractors sign in with an emailed code (no password, free, never counted as users). They see only projects they were given. Client: progress, milestones, photos, IPCs, variations, instructions. Client's QS: certifies submitted valuations in their own name. Architect: approves or rejects variations and issues site instructions (engineer: instructions). Subcontractor: their own subcontract, valuations and payments, and submits valuations. No worker data, materials, plant, payroll or internal costs are ever returned.
- Staff (Contracts Manager, Project Manager for their projects, Director) invite and remove portal users from the project's Portal tab. New project tabs: Payroll, Portal.
- Migration `20261216100000_construction_payroll_portal` (+ `rls.sql`, with a narrow email-only read rule for portal sign-in), seed: PAY-001 paid for 15 workers, a plumbing subcontract with a paid valuation, and portal users client@, cqs@, arch@ and sub@uriri.demo. Test double `scripts/mock-daraja-b2c.js`; e2e now 470 checks.

## Construction C5: commercial - variations, valuations, IPCs, retention (2026-10-31)

- Variations register (VO-001...) linked to site instructions; priced, then approved or rejected by the Contracts Manager / Director (never by whoever raised it). Approved variations update the revised contract sum.
- Valuations against the BQ (quantity to date per item), approved variations and materials on site; retention at the project rate capped at the project limit (5% of the contract sum), advance recovery, less everything certified before = net due. Flow DRAFT (QS) → approved and sent (Contracts Manager, not the preparer) → CERTIFIED (client's QS name, ref, date) → PAID. Certified IPCs are locked; a mistake is corrected with a reversing certificate, then a fresh valuation.
- Retention ledger: deductions per IPC, release at practical completion (any share) and at the end of the defects period.
- Certified IPC → invoice through the existing eTIMS sales (sale on account, VAT from `con_tax_settings` at the certificate date). Reversing an invoiced IPC credits it (refund → eTIMS credit note).
- Money received: payments plus WHT and WHT-VAT certificates; expected withholding shown from tax settings; overpayment refused; settled IPCs become PAID.
- Subcontracts (Pro plan): each with its own valuations, retention (rate and cap), approval and payment.
- Commercial tab on each project, valuation editor/detail screen, printable IPC (print / save as PDF). Valuation maths unit-tested.
- Migration `20261215100000_construction_commercial` (+ `rls.sql`), seed: VO-001 and two certified IPCs on the demo project (IPC 1 invoiced and paid with withholding certificates, IPC 2 waiting to be invoiced); e2e now 389 checks.

## Construction C4: materials, procurement, plant (2026-10-31)

- Each project gets its own site store (a branch on the shared inventory), created the first time materials go to it. No second inventory: LPOs are purchase orders to that branch, deliveries are goods received notes, and site stock is the normal stock ledger.
- Requisition (site) → approval (Project Manager / Contracts Manager; never by whoever raised it) → LPO (procurement; a DRAFT purchase order until approved). LPO approval follows the role approval limits (Project Manager KES 500,000, Contracts Manager KES 5M, Director unlimited; off on plans without approval limits) and the creator can never approve. Printable LPO in the brand colours (print / save as PDF).
- Deliveries by the storekeeper, part deliveries welcome; damaged items stay owed; over-delivery refused. Issues from the site store to a BQ item, or as wastage (new SITE_ISSUE stock movement; WASTE for wastage); never more than is on site.
- Material reconciliation per project: BQ allowance vs ordered, delivered, used, wasted, on site, wastage % and anything unaccounted for.
- Plant register (owned or hired, per day or per hour), daily logs of hours and fuel (one per machine per day), plant cost per project.
- Phone "Store" screen on the Site menu (receive, issue, request); Materials and Plant tabs on each project; Plant register.
- Core: `PurchaseOrdersService.createInTx` can create a DRAFT order; the new tables count as product history (a product used there is archived, not deleted).
- Migration `20261214100000_construction_materials_plant` (+ `rls.sql`), seed: cement / steel / ballast flow on the demo project (REQ-001 → LPO-001 with two deliveries → issues; LPO-002 awaiting approval; excavator and mixer logs); e2e now 294 checks.

## Construction C3: site diary, labour, safety (2026-10-30)

- Site diary, one per project per day (weather, works done, delays, visitors, plant, labour from the muster): written on site, submitted, approved and locked by the Project Manager.
- Geo-tagged site photos from the phone camera (shrunk before upload, private storage, GPS when the phone allows); site instructions register (SI-001...).
- Worker register with NCA card no. and expiry (expired cards highlighted); a worker marked supervisor needs a valid card. ID numbers and phones are masked in every list and in the audit log; full only for Director, Accounts and Compliance. Active workers count toward the plan limit.
- Phone muster roll: big Present / Half / Absent buttons, mark everyone present, works with no signal (marks queue on the phone and send by themselves; safe to resend).
- Safety: toolbox talks with attendees, PPE issue register, permits-to-work (max 7 days), incident register; lost-time and fatal incidents get a DOSHS deadline (7 days / 24 hours) with due and overdue alerts. Worker NCA cards join the expiry alerts.
- Who sees workers: company-wide labour roles see all; site staff only the workers on their projects.
- Migration `20261213100000_construction_site_labour_safety` (+ `rls.sql`), seed: 15 workers and 7 days of diaries, muster and safety records on "Uriri Day Secondary Classrooms"; e2e now 231 checks.

## Construction C2: tenders, projects, permits, BQ, programme (2026-10-30)

- Tender register (Preparing → Submitted → Won/Lost/Withdrawn) with the NCA category cap check: above the cap only a Director can go ahead, with a reason that is kept. Submitting warns about an expired KRA TCC, NCA licence, bid bond or closing date.
- A won tender becomes a project (client created from the procuring entity). Projects: code, client, works class, contract sum, form of contract, dates, defects period, retention, county, site location and GPS.
- Project status flow Planning → Active → Practical completion → Defects period → Closed. Going Active is blocked without an approved NCA project registration (a Director can make it a warning) and warns about county plans, building permit, NEMA, DOSHS, WIBA cover, the client and the BQ total; closing warns without an occupancy certificate.
- Parties (client, architect, QS, engineer, subcontractor), project team with project roles; a Site Supervisor needs a valid NCA accreditation card (warning within 30 days of expiry). Site staff see only their projects.
- Permit checklist per project with private files; permits and staff NCA cards join the 60/30/7-day expiry alerts.
- BQ import from Excel (.xlsx) or CSV with a preview, errors and warnings before anything is saved; manual edit of sections and items; totals against the contract sum with the difference shown.
- Milestones with percent complete and a Gantt bar view; programme progress weighted by duration. Active projects (not closed) count toward the plan limit; Mjengo asks to upgrade to Fundi.
- Migration `20261212100000_construction_projects_bq` (+ `rls.sql`), seed project "Uriri Day Secondary Classrooms" (30-line BQ, KES 10,713,000), `exceljs` added to the API, e2e now 167 checks.

## Construction C1: foundation (2026-10-30)

- New business type `CONSTRUCTION`, served at `CONSTRUCTION_DOMAIN` with its own landing, pricing, login and signup (host-based `middleware.ts`; `?product=construction` on localhost).
- Construction roles (17, company/project/external) with approval limits per role; `ConstructionGuard` + `@ConRoles()`, `@ConFeature()`, `ConProjectGuard`; owners act as Director.
- Compliance vault: NCA registrations per works class, documents with private file storage, green/amber/red expiry badges, alerts at 60/30/7 days and on expiry (in-app, email, SMS), dashboard "Compliance health" card.
- NCA category caps and tax/statutory rates (VAT, WHT, NCA levy (off), retention, SHIF, Housing Levy, NSSF) as editable settings with effective dates; NCA cap check for later tender/project phases.
- Plans as data (`con_plans`: Mjengo (KES 1,500, 1 site, no extra projects, optional KES 3,000 setup), Fundi, Contractor, Pro, Enterprise), `con_subscriptions`, `con_coupons` (PILOT50), 14-day Contractor trial on signup, M-Pesa payment via Tuma extends the paid period, 7-day grace then read-only, user limit enforced when adding staff, upgrade prompts (HTTP 402).
- Construction screens for Materials (bags, tonnes, m³... with buying price, on the shared catalogue) and adding staff by job (office / site access set for them); Cashier and Caretaker are refused for construction businesses (API-side). Light/dark switch; brand text stays readable in dark mode.
- Super-admin "Construction" screen: edit plans and coupons, MRR and tenants per plan, extend trials, apply coupons, record payments, run expiry alerts.
- Every create/update/delete is audit-logged with before/after.
- Migration `20261211100000_construction_foundation` (+ `rls.sql` policies), demo seed `prisma/seed-construction.ts` ("Uriri Builders Ltd", NCA5 Building, NCA6 Roads, Contractor plan), tests `scripts/e2e-construction.js` (98 checks).
