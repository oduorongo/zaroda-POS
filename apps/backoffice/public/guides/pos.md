# Zaroda Shop: user guide

Zaroda Shop is a **POS and ERP**: one system that runs a Kenyan business (a shop, restaurant, hotel, salon and more), not just the counter: the till, stock, suppliers, customers, staff, money, tax (including KRA eTIMS) and, if you want it, an online shop with delivery by riders.
It has three parts:
- **The back office** (on a computer, tablet or phone): set up the shop, manage products and stock, see reports, run the books.
- **The till** (on any tablet or phone at the counter): sell, take M-Pesa or cash, open and close shifts, do returns.
- **The online shop** (optional): your shop on the Zaroda marketplace with its own link, where buyers order and pay by M-Pesa.

---

## Who can do what

Everyone who works in the shop is added under **Staff** with a **role**:

| Role | Where they work | What they can do |
|---|---|---|
| **Cashier** | The till (PIN); in the back office they see only Home, Sales and this guide | Sell, take payments, open and close their shift |
| **Supervisor** | The till (PIN) and the back office (email and password) | Everything a cashier does, plus approve discounts and refunds, count stock, and **process online orders**: accept, pack, hand over, and ask the Zaroda pool for a rider |
| **Manager** | Back office and till | Run the shop: products, stock, suppliers, staff, reports, money. With online orders, also cancel an order (and owe the refund), mark one as paid by hand, and send it to your own riders |
| **Owner** | Back office and till | Everything, including closing the books and settings only the owner may change |
| **Auditor** | Back office | Look at everything, including online orders, change nothing |

At the till everyone signs in with their **PIN**. In the back office they sign in with their email and password and see only the screens their role allows: the server refuses anything else, even if someone types the address.

---

## Getting started

### 1. Create your account
Sign up on **zarodashop.com** with your business name, the **kind of business** (shop, restaurant, salon, hotel, **production** such as a bakery or tree nursery, **service business** such as a garage, and others), your name, email and a password, and your first branch. You start on a **14-day free trial**; no card is needed.

### 2. Sign in to the back office
Sign in at **app.zarodashop.com** with your email and password: one sign-in for Shop, Build, Shamba and Rentals. If your email works in **more than one business** (an accountant for several shops, an owner with a shop and a farm), you are asked **Which business?**: tap the one to open. To work in another, sign out and pick it.

**Home** shows a tile for every screen you use; the top menu has the ones you use most. Every page has **← Back** at the top left.

**Install the app**: open **app.zarodashop.com/apps** and tap **Install** (on iPhone: **Share**, then **Add to Home Screen**). It installs as **ZARODA BIZZ** and opens straight from your home screen.

### 3. Set up the basics (in this order)
1. **Branches**: each shop location, with its county (needed for delivery). Each branch has its **terminals** (the tablets or phones used as tills).
2. **Tax Settings**: your VAT rates and tax classes, so every product is taxed correctly.
3. **Categories** and **Products**: what you sell (see below).
4. **Staff**: everyone who will sell, with their role and PIN.
5. **Inventory**: your opening stock in each branch.
6. **The till**: set up each tablet or phone as a till (see **The till**).
7. **M-Pesa payments** (Money menu): connect your own M-Pesa so the till's M-Pesa prompts pay straight into your account (see **M-Pesa payments** below).

### M-Pesa payments
The owner or a manager connects one of these, typing the keys themselves on their own device:
- **Tuma**: for a business with no Paybill but an **Equity Bank** account. Sign up at tuma.co.ke with the Equity account, copy the **API key** from **Developer API** in the Tuma merchant portal, then in **M-Pesa payments** choose **Tuma** and enter the Tuma email and API key. Payments go straight to the Equity account.
- **My own Paybill / Till**: on Safaricom **Daraja**, create an app, take **M-Pesa Express** live for your Paybill or Till, and copy the **consumer key**, **consumer secret** and **passkey**. In **M-Pesa payments** choose **My own Paybill / Till** and enter them with your Paybill (or store and Till) number.

Zaroda checks the keys with Tuma or Safaricom before saving, stores them encrypted and never shows them again. If you have only connected M-Pesa for the **online shop**, the till uses that until you connect here. Test it with a small sale to your own phone.

### Bring in your records
Already have your suppliers, products, customers or what you owe in a spreadsheet or a book? Bring them in instead of typing them one by one: **Bring in your records** (Stock menu; owner or manager).
1. Do them **in this order**: **Suppliers**, **Products and opening stock**, **Customers**, then **What you owe suppliers** (bills from before you started on Zaroda).
2. For each, **download the template**, fill it in on a computer (Excel or Google Sheets) and upload it (.xlsx or .csv). For products, choose the **branch** that holds the opening stock.
3. Zaroda **checks the whole file first** and lists every problem by row and column (you can download the list). Fix them and upload again. Nothing is saved until you press **Import**, and then all of the file is saved or none of it.

- Rows with the same product name become **options** of one product. The tax class must already exist under **Tax Settings**.
<!-- for: SCHOOL_SUPPLIER UNIFORM_MAKER -->
- **School prices:** put your counter (walk-in) price under **price** and what schools pay under **school_price**. A row with a school price goes on your **School price list**. Already brought them in with the school price as the price? Fix it in one go on the School price list (**Keep all as school prices**), which can also set your counter prices a percentage lower than the school prices.
- Your **first import of each kind** is not stopped by your plan's limits.
- **Undo**: within 14 days you can undo an import, with a reason, as long as nothing has been recorded against it since (Zaroda lists what is in the way).
- Not sure how? Zaroda's staff can bring the records in for you. You get an email saying what was brought in, it shows under **Past imports** marked **(by ZARODA)**, and you can undo it within 14 days.

<!-- not: HOTEL RESTAURANT SALON SERVICE -->
### Coming from QuickBooks POS
If your shop used **QuickBooks Desktop Point of Sale**, bring your lists across instead of typing them again: **Stock → Switch from QuickBooks** (owner or manager).
1. **Get the files out of QuickBooks POS.** On the shop computer, export the **Vendor List**, **Item List** and **Customer List** (File → Utilities → Export, or Print/Export on the list; the menu names differ a little between versions). For the Item List, show the columns Item Number, Item Name, Attribute, Size, Department, UPC, Regular Price, Average Unit Cost, Tax Code and On-Hand Qty. If a file opens in Excel, save it straight away as **CSV (Comma delimited)**: Excel can spoil long barcodes if you edit them.
2. **Import them in this order**: suppliers, then products and stock, then customers. Upload each file. Zaroda finds the columns by their QuickBooks names; if one was not found, pick it from the list. For products, choose the Zaroda **tax class** for each QuickBooks tax code (add the tax classes under **Tax Settings** first) and the branch that holds the stock.
3. **Check, then import.** Zaroda checks the whole file first and lists every problem by row and column. Nothing is saved until you press **Import**, and then all of the file is saved or none of it.

What to expect:
- Items with the same name become **options** of one product (attribute and size name the option). The **quantity on hand** becomes opening stock in the branch you choose.
- **Negative stock** in QuickBooks starts at 0 here, and **barcodes spoilt by Excel** (like 6.16E+12) are left out. Both are listed as notes: count those items after the import.
- Customers and suppliers you already have are **skipped**, so you can import a file again safely. Phone numbers are saved in the 2547... form M-Pesa uses.
- **Customer balances and store credit are not brought over.** Zaroda shows their totals: print the list from QuickBooks and follow them up.
- **Sales history** stays in QuickBooks. Keep QuickBooks POS (or its reports) for looking up old sales.
- One branch per items file. For your other branches, do a **Stock count** after the import.

---

## Products and categories

### Add a product
On **Products**, tap **New product** and enter:
- the **name**, **category** and **tax class** (VAT rate);
- whether it is **sold by count** (pieces) or **sold by weight/volume** (kg, litres, with decimals);
- the **selling price** and the **cost** (what you pay for it). The cost is used for your profit; it updates by itself to the average price paid when you enter the price while receiving stock;
- its **barcode**, if it has one.

### Services (installation, fitting, labour)
If you also charge for work, such as hanging curtains or fitting sockets, add it as a product and tick **This is a service**. A service:
- is never counted as stock;
- goes to KRA eTIMS as a service, not goods;
- is kept apart from your goods in the books, as **Installation and service income**, so you can see what each side earns.

<!-- not: HOTEL SALON SERVICE -->
### Options (sizes, packs, colours)
A product can have several **options**, each with its own name (*500 ml*, *1 litre*; *Single*, *Carton of 12*), price, cost, barcode and stock. At the till each option shows by its readable name.

<!-- not: HOTEL SALON RESTAURANT -->
### Barcodes and labels
- Scan or type a product's barcode on the product. Two products cannot share a barcode.
- **Barcode labels**: choose the products and how many labels of each, then print. A product with no barcode (bread, repacked goods, food you make) can be given one of your own. In the print window choose your label printer, set margins to **None** and scale to **100%**.

### Export
**Export CSV** downloads your product list as a spreadsheet.

---

## Stock (inventory)

### Stock levels
**Inventory** shows the stock of every product in each branch. Choose the branch at the top.

### Adjusting stock
Record a change with its reason: **adjustment** (found or lost stock), **transfer** (moved between branches), **stock take** or **return**. Type the change as a plus or minus number (decimals are fine for items sold by weight). When stock comes in, enter the **price paid** too and the product's cost updates.

<!-- not: HOTEL SALON SERVICE -->
### Batches and expiry
Products with expiry dates (food, medicine) can be kept in **batches**, each with its expiry date. The till picks the batch to sell from.

### Stock count
**Stock count** is for counting your shelves: walk round, **scan** each item (each scan counts one more; with a scanner gun you can just keep scanning), and when you finish, any difference between what you counted and what the system expected is corrected in your stock.

<!-- not: HOTEL RESTAURANT SALON SERVICE -->
### Repackaging (breaking bulk)
**Repackaging** turns bulk stock into sellable units: for example a 50 kg sack of sugar into fifty 1 kg packets. The bulk stock goes down and the packets go up.

### Waste
**Waste** writes off damaged or expired stock, with the reason. It comes out of stock and shows in your reports and profit.

### Oversells
If a till sold more than the system thought you had (for example while offline), it shows under **stock conflicts** on Inventory so you can check and correct it.

---

## Buying from suppliers

### Suppliers
On **Suppliers**, add each supplier with their contacts, **payment terms** (how many days you have to pay) and **KRA PIN** (so their eTIMS invoices can be matched to them).

### Purchase orders
1. **Purchase Orders → New purchase order**: choose the supplier and branch and add the items with quantities and prices.
2. When the goods arrive, open the order and **receive** them: enter what actually came (part deliveries are fine) and anything **damaged**. Received goods go into stock at the price paid.
3. Tick **Record what we now owe** to make the **supplier bill** at the same time, with the supplier's invoice number, the **VAT** on it and its **eTIMS invoice number**.
4. **Forgot to tick it, or the invoice came later?** Open the delivery under **Goods received** (or tap **Record bill** next to it) and use **Record the bill for this delivery**. The total comes from the prices you received the goods at; if a line had no price, type the total on the supplier's invoice. Managers and owners only, one bill per delivery.

Every delivery gets a **goods received note** you can print (**Goods received**).

### Supplier bills
**Supplier bills** shows what you owe each supplier and how late it is. Record a **payment** (cash, M-Pesa, bank or cheque) or a **credit note** (damaged goods, a price correction). **Add a bill** only for an invoice that did not come with a delivery (transport, repairs). For goods you received, record the bill from the delivery (above): a bill typed in here would count that stock in your books a second time.

To claim the VAT on a bill from KRA, it needs the supplier's **KRA PIN** and the **eTIMS invoice number**, or to be linked to the invoice KRA holds (see **KRA eTIMS**). Otherwise the VAT is treated as a cost.

---

## The till

### Set up a till (once per device)
Open the till app on the tablet or phone, choose **Set up this till**, sign in with an owner or manager email (if it works in more than one business, pick which one this till is for), and choose which **terminal** this device is. From then on, staff sign in with their PIN.

Set the till up again after adding **services**, so it knows which items are services (see **Work done later**).

If the device still holds **sales it never sent**, setting it up again shows them (amount, time and why they were not accepted) with two choices: **Go back to the old till and send them** (best: connect to the internet and let them send), or **Remove them from this till** (asks first; a removed sale is lost from Zaroda).

### Start a shift
"**Who's selling?**": the cashier taps their **PIN**. If no shift is open on this till, they open one with the **opening float** (the cash in the drawer at the start).

### Make a sale
1. **Search** a product by name or code, or **scan** its barcode. Tap to add it to the **cart**; change quantities there (weighed items take decimals). If the product has batches, choose the batch. On a **phone**, the till shows the products first: tap the gold **Cart** bar at the bottom to see the cart and charge, and **Add items** to go back. On a laptop or tablet the cart sits beside the products in large print, so the customer can follow from where they stand.
2. Add the **customer** if you like (search by name or phone, or add a new one) so they earn **loyalty points** and the sale is on their record. A **wholesale** customer pays your wholesale prices. They can **redeem points** to pay part of the sale.
3. A **discount** needs a supervisor (or above) to approve it on the till.
4. **Payment**:
   - **Cash**: enter the amount tendered and the till shows the change.
   - **M-Pesa**: enter the customer's Safaricom number and an M-Pesa prompt goes to their phone. When they enter their PIN the sale completes by itself ("M-Pesa payment confirmed"). If nothing comes, ask them to check their phone or try again.
<!-- for: HOTEL RESTAURANT -->
   - **Charge to room** (hotels): the amount goes on the guest's bill, paid at check-out.
5. The receipt shows; print it or start the next sale.

<!-- not: HOTEL RESTAURANT PHARMACY -->
### Work done later (installations)
When a customer pays today for work done another day (curtains to hang next week):
1. **Once**: on **Products**, add the work as a product ticked **This is a service** (for example "Curtain fitting" at your fitting fee), or tick it on an existing product.
2. **At the till**: add the goods and the service to the cart, tick **Fit later** on the service line, add the customer, and take payment.
- The fee is held in your books as **Installations paid, not yet done**: it is not income yet.
- The job appears on **Installations** in the back office (supervisors and up), under **To do**, with the items, the customer and what they paid.
- When the work is finished, tap **Mark done**: the fee becomes income that day.
- If it will not be done, **Cancel installation** (supervisor or above) with the reason. To pay the customer back, do a **refund** on the sale.
- Voiding the sale cancels its installation by itself.

### Working offline
If the internet drops, the till keeps selling for **cash**: sales are saved on the device and sent automatically when the connection is back ("Syncing..."). M-Pesa, customer lookup and charging to a room need a connection.

### Returns
**Returns** refunds a sale: find the sale, enter the **refund amount** (up to what is left to refund) and the reason, and a **supervisor (or above) approves** it. The stock and the money are corrected.

### End a shift
**End shift** shows the live **X-report**: sales completed and the **expected cash in the drawer**. Count the cash, enter the **cash counted**, and close: the **Z-report** is recorded with any difference (variance). The back office keeps every shift under **Shifts**.

---

## Sales and customers

- **Sales**: every sale with its total and status. Open one to see its lines and payments, reprint the receipt or the KRA receipt, and see any refunds.
- **Customers & Loyalty**: customer records, their purchase history and loyalty points. A customer can have a **KRA PIN**, which is printed on their receipts and sent to KRA with their sales.

### Wholesale customers

Some customers buy in bulk at lower prices. Give each product a **wholesale price** (Products, edit an option, **Wholesale price**; leave it empty for the selling price), then on **Customers** tick **Wholesale** for each wholesale buyer. Only the owner or a manager can do either.

- **At the till**, when the cashier adds a wholesale customer to the sale, every item that has a wholesale price is charged at it. The cart shows "Wholesale prices" under the customer's name. A till picks up new prices whenever it is online.
- **Online**, tap **Online link** next to the customer and send them the link (Copy, or Send on WhatsApp). They open it and sign in to your shop, and from then on they see and pay your wholesale prices whenever they are signed in. Everyone else, and anyone not signed in, sees your normal prices. The link works once, within 14 days; make a new one if they lose it.
- Wholesale prices are never shown on your public shop or to schools. Untick **Wholesale** to stop a customer's wholesale prices, at the till and online.
<!-- not: HOTEL RESTAURANT SALON SERVICE MANUFACTURING -->
- **Lipa polepole** (layaway): a customer pays for goods in parts. **New lipa polepole** records the goods and the total; each part-payment is recorded until it is paid in full and the goods are handed over.

---

## Staff, roster and payroll

- **Staff**: **Add person** with their name, role, PIN (and email and password for back-office roles), and the branch they work in (blank for all branches).
- **Roster**: plan who works which shift, and review it.
- **Payroll**: pay runs for your staff with the statutory deductions (PAYE, NSSF, SHIF and the Housing Levy) worked out, and the payment history.

---

## Money and reports

### Reports
**Reports** shows your sales **by product**, **by branch**, **by cashier** and **by hour**, plus **waste**, for any dates.

### Profit & loss
**Profit & loss** is what you really made: sales (less the tax in them and refunds), less the cost of what you sold, waste, expenses and payroll, **by day, week or month**. Lines with no cost are flagged so you can add the cost (services need no cost).

If you sell services, a **Goods and services** box shows each side's own profit: goods (net sales less their cost) and services (installation and service income less **installation and service costs**).

### Expenses
**Expenses** records money you spend (rent, power, transport, supplies...): the category, amount, how it was paid and the date. Pay to a fundi, transport to a job and small parts used on installations go under **Installation and service costs**, so the Profit screen can show what your services really earn. If it has VAT on a supplier's eTIMS receipt, enter the VAT, their **KRA PIN** and the **eTIMS invoice number** so you can claim it.

### Petty cash
**Petty cash** is a small cash box for small costs (a boda, cleaning things, tea, a small repair), kept apart from the till's cash.
1. **Set up a box**: its name, branch, the **float** (what it is kept topped up to, e.g. KES 5,000), who keeps it, and where the float came from (the till, M-Pesa or the bank).
2. **Pay out**: each payment gets a **voucher number (PCV-)**: the amount, what it was for, the details and who took the money. A payment cannot be more than the box holds. It is also an **expense** (paid with petty cash), so it reaches Profit & loss and the books; add the VAT, KRA PIN and eTIMS invoice number if it has an eTIMS receipt.
3. **Top up**: puts money back in from the till, M-Pesa or the bank. Leave the amount as shown to bring the box back to its float. A top-up is not a cost: the money only moves.
4. **Count the box**: enter the cash in it. A shortage is recorded as a cost, a surplus as other income.
5. **The petty cash book**: every voucher, top-up and count for any dates, with the balance brought and carried forward. **Print** it to sign off.

A wrong entry is **voided** with the reason, never changed; the books are corrected by themselves. A voucher's expense can only be voided on Petty cash, not on Expenses.

### Accounts (the books)
**Accounts** is a full set of double-entry books that **keep themselves**: sales, refunds, expenses, supplier bills and payments, stock counts, waste, payroll and more are posted for you every few minutes.
- **Statements**: profit and loss (for the whole business or one branch), balance sheet, trial balance, **cash flow**, **aged debtors**, **aged creditors** and the monthly **VAT return** with the purchases list for iTax. Each downloads as a spreadsheet.
- **What you owe**: VAT, PAYE, NSSF, SHIF, the Housing Levy and staff tips held; record each payment here.
- **Journals** for opening balances and corrections, the **chart of accounts**, each **account's ledger**, and **closing a period** (owner only).

### QuickBooks Online (for your accountant)
If your accountant works in **QuickBooks Online**, Zaroda can send your books there every day: **Money → QuickBooks Online** (owner or manager; auditors can see it).
1. **Connect.** Press **Connect to QuickBooks**, sign in to QuickBooks (Intuit) and choose your company. Zaroda never sees your QuickBooks password. The QuickBooks company must keep its books in **Kenya shillings (KES)**.
2. **Choose the first day to send**: the day after the last day your accountant already has in QuickBooks, so nothing is entered twice.
3. **Match your accounts** with your accountant. For each Zaroda account (Cash on hand, M-Pesa, Sales, VAT owed to KRA, Cost of goods sold, Stock...) choose the QuickBooks account it goes to. Zaroda fills in what it can guess; check every line. Only accounts of the same kind are offered (income to income, costs to costs). Accounts you never use can stay unmatched.
4. Tick **Send each day's books to QuickBooks** and **Save**.

What happens then:
- Once a day is over, Zaroda sends it to QuickBooks within the hour as **one journal entry**, numbered **ZR-** and the date (ZR-20261203). It holds every account's total for that day: sales, VAT, cash and M-Pesa received, cost of goods sold, expenses, purchases, payroll and so on. Your accountant does not re-type anything.
- If a day changes later in Zaroda (a sale voided, a late sale from an offline till, a corrected expense), its entry in QuickBooks is **updated**. A day that comes to nothing is removed.
- **What was sent** lists every day: **Sent**, **Nothing to send**, **Waiting for accounts** (a day used an account with no match: match it and save, and the day is sent) or **Not sent** (QuickBooks refused it, with its reason). **Send now** sends straight away; **Send again** re-sends a day (for example if someone deleted its entry in QuickBooks).
- QuickBooks needs a customer or supplier on lines to its Accounts Receivable and Accounts Payable accounts, so Zaroda puts **Zaroda POS customers** or **Zaroda POS suppliers** there. The details of each debtor and creditor stay in Zaroda (aged debtors and creditors).
- For **VAT**, match **VAT owed to KRA** and **VAT paid on purchases** to ordinary liability and asset accounts in QuickBooks (for example ones your accountant names "VAT owed to KRA (Zaroda)"), not to QuickBooks' own VAT control account. File VAT from Zaroda's **VAT return** and eTIMS, as before.
- Do not change Zaroda's entries in QuickBooks: correct the sale, expense or journal in Zaroda and the day is sent again.
- **Disconnect** stops the sending; what was already sent stays in QuickBooks. If nothing has been sent for about 100 days, QuickBooks ends the connection: just press **Connect to QuickBooks** again.

---

## KRA eTIMS

New to eTIMS, or worried it means charging VAT? Read **eTIMS explained** (Help menu, or the button on the eTIMS screen). It is written for owners and managers.

Under **Money → KRA eTIMS** (once your business has its eTIMS details from KRA):
- **Connect** each branch to KRA.
- **Products and KRA**: give each product its KRA item class and register it with KRA. A sale with an unregistered product waits until it is registered.
- **Send sales**: switch it on and every sale and refund is sent to KRA by itself. **Sales sent to KRA** shows each one and anything KRA refused, with the reason. A sale's **KRA receipt** (with KRA's signature and QR code) can be printed from the sale.
- **Purchases**: download the invoices your suppliers sent you through eTIMS, match them to your products and confirm them, and **link** each to its supplier bill or expense so its VAT is claimable.
- **Reports**: the X and Z reports, items sold and closing stock, as KRA asks for.
- **From KRA**: notices, imported items, and checking a customer's KRA PIN.

### Waiting for KRA? Use KRA's eTIMS app
Until your business is connected to KRA through Zaroda, you can still give an eTIMS receipt to a customer who asks for one, using **KRA's own eTIMS app** on your phone (free on the Play Store and App Store).
1. **Switch it on once**: **Money → KRA eTIMS → Issue eTIMS invoices on KRA's app or website**. (It cannot be on while **Send sales** is on, so no sale reaches KRA twice.)
2. **At the till**: after the sale, tap **Customer wants an eTIMS invoice** on the receipt screen and type the customer's KRA PIN and name.
3. **Open the sale** in the back office (**Sales → eTIMS invoices waiting**, or the sale's **eTIMS invoice (KRA's app)** button). It lists what to type in KRA's app: the customer, each item with quantity, price (VAT included), discount % and KRA **tax type** (A Exempt, B VAT 16%, C Zero rated, D Non-VAT, E VAT 8%), and the total KRA's should match.
   - On an **Android phone**, **Open the eTIMS app** opens KRA's app straight away.
   - On a **computer**, scan the QR code with your Android phone: the sale opens on the phone with that button.
4. **In KRA's app**: Sales → green menu → **Search Item** → pick each item and type the quantity → customer's KRA PIN → **Query** → **Confirm** → green menu → **Payment** → Cash or Mobile wallet → **Confirm** → **Finished Print Journal** or **Send SMS**. First time only: add each item under **Admin Menu → Item Management** with the tax type Zaroda shows.
5. **Back in Zaroda**: type KRA's receipt number (**R#**, e.g. 12) and **Save**. You can then WhatsApp or text it to the customer.

Changing a saved number is for owners and managers. If part of the sale was refunded, issue a credit note in KRA's app too.

### Your other till reports your online sales
For a shop that already has another till system with eTIMS and sells online through Zaroda. You do not need to wait for KRA to approve Zaroda.
1. **Switch it on once**: **Money → KRA eTIMS → My other till system reports my online sales to KRA** (the first box on the page; greyed out until your online shop is switched on under **Online Shop**). Zaroda then sends none of your sales to KRA. (It cannot be on while **Send sales** is on, so no sale reaches KRA twice.)
2. **Each day**, open **Online orders to report**. **Waiting** shows every order without a KRA number; **A day** shows any day's orders. Each order lists its items with quantity, price (VAT included), discount and KRA **tax type**.
3. **On your till**, put each order through as **its own sale** (one eTIMS invoice per order, not one for the whole day).
4. **Back in Zaroda**, type the **KRA invoice number** your till printed and **Save**. Or **Download the list (CSV)**, fill in the **KRA invoice number** column and **Upload the filled-in list**: Zaroda matches each row by order number and tells you about any it could not use.

The customer then sees the KRA invoice number on their order. Owners and managers get a reminder each morning while orders from earlier days have no number. Cashiers and supervisors can save numbers; changing one already saved is for owners and managers. If part of an order was refunded, issue a credit note on your till too.

---

## Online shop (free add-on)

<!-- for: HOTEL -->
For a hotel, the online shop is how guests **book rooms on the Zaroda marketplace** and pay the deposit by M-Pesa straight to you. Set up the link, payments and location below; rooms, prices and photos come from **Rooms & housekeeping** and **Rates & rules**.

The online shop is a **free add-on**: no monthly fee. An owner or manager opens **Online Shop** and taps **Switch on my Online Shop**, then sets it up there:
1. Your **shop link** (lowercase letters, numbers and hyphens; changing it breaks links you have already shared).
<!-- not: HOTEL -->
   Choose **What do you sell?** (groceries, fashion, hardware, phones and so on). Shoppers can filter the marketplace by category, and a shop with no category does not show when they do.
2. **Payments**: connect your own M-Pesa (Tuma, or your own Paybill/Till). Buyers pay **you** directly.
3. **Where is your shop?** Type the **shopping centre or estate** (e.g. "Kondele Market, Kisumu"); shoppers see it and can search by it. Then, standing in the shop, tap **Use my location** to drop your **map pin**, and use **check it on the map** to make sure it is right.
<!-- not: HOTEL -->
4. The **branch that fulfils online orders**: online stock comes from it, and buyers collect pickup orders there.
<!-- not: HOTEL -->
5. **Pickup and delivery**, and **how far you deliver**:
<!-- not: HOTEL -->
   - **Nearby, within a distance**: type how many km (e.g. 3 or 5). Best for food, groceries and everyday items carried by boda riders. Distance is measured in a straight line, so allow for roads being longer. Needs your map pin.
<!-- not: HOTEL -->
   - **Whole counties**: tick the counties you deliver to (none ticked = your branch's own county).
<!-- not: RESTAURANT HOTEL -->
   - **Anywhere in Kenya**: for goods sent by vehicle or courier, such as hardware and big items.
<!-- not: HOTEL -->
6. Mark which **products** are online, with photos and descriptions.

<!-- not: HOTEL -->
Your shop appears on the Zaroda marketplace and at its own link. Shoppers can narrow the marketplace to one category (for example **Hardware & building**) and search within it. Shoppers who share their location see the nearest shops first, with the distance, and whether you deliver to them.

<!-- not: HOTEL -->
### How shoppers order
- **No account needed.** A shopper types their **M-Pesa number** (and an address for delivery) and taps **Pay**. The M-Pesa prompt on their phone proves the number is theirs. They follow the order through a **private link**, which is also saved on their phone under **My orders**. Shoppers can still create an account (phone number and PIN) to see all their orders anywhere.
- **One short screen.** Their phone remembers their name, number, pickup or delivery, and address, so next time they just check the total and tap Pay.
- **Delivery checks.** If you deliver within a distance, the shopper shares their location at checkout and Zaroda checks they are inside your km before taking the order. Too far away, they can choose pickup instead.
- **Buy again.** On a finished order, **Buy again** puts the same items back in the cart at today's prices (anything sold out is left out).
- **Download receipt.** Once an order is paid, the shopper taps **Download receipt** on the order page and prints it or saves it as a PDF. It shows your business name, phone, KRA PIN and location, the items, the convenience fee, the total and the M-Pesa receipt number, plus the KRA invoice number and QR code once KRA has signed the sale. Fill in your **KRA PIN** and **address** under **Settings** so they appear. A cancelled order's receipt says it was cancelled and is being refunded.

### Practice shops (sales team training)
Each sales team's training businesses can have the online shop switched on by Zaroda (platform admin: **Teams**, open the team, **Training accounts**, **Switch on online shop**). A practice shop needs no M-Pesa: publish it in **Online Shop** and open its link. It is marked **Practice shop** everywhere, checkout pretends to pay (the order is marked paid at once with a PRACTICE receipt), no money is taken, no rider is called, and it is never listed where real shoppers browse. Accept, prepare and complete the order in **Online Orders** to show the whole flow.

### Posters for your door
**Online Shop → Print a poster with a QR code** makes an A4 poster with a **QR code** customers scan with their phone camera, plus your phone number: an **order poster** for shops and pharmacies, a **menu poster** for restaurants, a **booking poster** for salons and a **room booking poster** for hotels. Print it, or save it as a PDF. The page warns you if the code would open nothing yet (shop not live, no stylists or chairs, no rooms on the marketplace's Hotels page).

<!-- not: HOTEL -->
### Online orders
**Online Orders**: **accept** a paid order, **prepare** it, and hand it over (pickup, or delivery by a rider).

**Who can do it:** supervisors, managers and owners accept, pack and hand over orders, and supervisors can ask the Zaroda pool for a rider. Only **managers and owners** can cancel an order (the shopper is owed a refund), **mark an order as paid** when the M-Pesa message came but the order did not update, send a job to your own riders, or cancel a rider request. **Auditors** see every order but cannot change any. **Cashiers** do not see Online Orders, so give your packer the **Supervisor** role, not Manager (Manager also opens money, staff and settings). If your own till system reports your online sales to KRA, see **Your other till reports your online sales** under **KRA eTIMS**. Delivery is by your own riders and drivers (add them under **Online Shop**, **Riders**: they are active at once) or riders from the Zaroda pool, who quote a delivery fee the buyer accepts and are paid cash on delivery.

<!-- not: HOTEL -->
### The shopper's convenience fee
Buyers pay a small **convenience fee** (3%, never more than KES 1,230 on an order) added at checkout; your shop pays no commission on online orders. You collect it with the payment and send the day's total to Zaroda from **Online Shop** (it is invoiced each evening). If it is not sent within 3 days your online shop is hidden until it is; the till and back office keep working.

---

<!-- general -->
## Screens for your kind of business

When you sign up you choose your kind of business, and its own screens appear on **Home** and in the top menu. When you open this guide signed in, the section on how Zaroda works for your kind of business is shown near the top.

| Business | Extra screens |
|---|---|
| **Restaurant** | Tables & Kitchen (table status, kitchen tickets on a kitchen screen), open bills, QR table ordering |
| **Hotel** | Front desk (arrivals, in-house guests, departures, check-in and check-out), rooms and housekeeping, rate plans, night audit and hotel reports; optionally the restaurant |
| **Salon** | Bookings (appointments and who does them) |
| **Production** | Production runs and recipes (bakeries, juice, soap, tree nurseries) |
| **Service business** | Job orders and their status (garages, repairs, transport) |
| **School supplier** | Schools, school price lists, school orders and deliveries, invoices and payments, quotes, tenders, contracts and cash flow |
| **School uniforms** | Everything a school supplier has, plus Tailoring: tailors, jobs with the materials handed out, finished pieces taken in, and tailor pay; uniforms sold as pieces or sets |

Landlords use **ZARODA RENTALS** and contractors use **Zaroda Build**: each has its own site and its own user guide.

---

## Your Zaroda plan

Each plan covers a number of **tills (devices)** and **branches**. After the free trial, Zaroda invoices your plan and you pay by M-Pesa. The online shop is a free add-on you switch on yourself. Ask Zaroda to change your plan.

**School suppliers** can add an **extra till** (KES 5,000 a year) or an **extra branch with its own till** (KES 10,000 a year) to the School Supplier plan. Ask ZARODA; it goes into the term instalments. Then set it up on **Branches** (**New branch**, then **+ Terminal**).

**The School orders only plan** (KES 8,500 a year, for a school supplier or uniform maker that keeps its other POS at the counter) has no till for counter cash sales until it upgrades to the School Supplier plan. It covers everything for selling to schools. See the school supplier guide.

**The free Online Shop only plan** (for a shop that keeps its other POS) has no tills and covers selling online: products and stock, stock sync with your other POS, **Inventory → Receive stock** (without a supplier), online orders and riders, sales and sales reports, and KRA eTIMS for your online sales. **Suppliers and purchases, Lipa polepole, roster and payroll, and the books of accounts** (expenses, petty cash, QuickBooks) show a padlock in the menu and open an upgrade screen. Move to a paid plan to use them; nothing you entered is lost.

---

## Common questions

**A cashier signs in to the back office but sees almost nothing.** That is on purpose: a cashier sees only Home, Sales and this guide. For someone who processes online orders, counts stock or runs shifts, use **Supervisor**; give **Manager** only to someone who should also handle money, staff and settings.

**The till says it is offline.** Keep selling for cash; the sales send themselves when the connection is back. For M-Pesa, wait for the connection.

**The M-Pesa prompt did not arrive.** Check the number, ask the customer to unlock their phone, and try again. If it still fails, take cash.

**The drawer is short or over at the end of the shift.** The Z-report records the variance. Check **Shifts** and the shift's sales.

**My profit looks wrong.** Look for products with no cost (they are flagged on Profit & loss) and add their cost. Fitting or labour charges should be ticked **This is a service** on Products: they need no cost.

**My email opens the wrong business.** If you work in more than one, sign out and pick the right one under **Which business?**.

**The till has no "Fit later" tick.** Tick **This is a service** on the product in the back office, then set the till up again.

**Stock is wrong after a busy day.** Check **stock conflicts** on Inventory, then do a **Stock count** for the items in question.

**A sale is not showing at KRA.** Open **Money → KRA eTIMS → Sales sent to KRA**: a sale waits if a product in it is not registered with KRA, and anything KRA refused shows its reason.

**QuickBooks Online shows "Waiting for accounts" for a day.** That day used a Zaroda account with no QuickBooks account matched. Match it under **Money → QuickBooks Online** and save; the day is sent within the hour (or press **Send now**).

**The totals in QuickBooks are not the same as Zaroda's.** Check that the first day to send was right, and that nobody changed Zaroda's ZR- entries in QuickBooks. Use **Send again** on a day to put Zaroda's figures back.

**Setting up a till again says it has unsent sales.** Choose **Go back to the old till and send them** and connect it to the internet so they send. Remove them only if you are sure they are not needed.

**A customer wants an eTIMS receipt but we are not connected to KRA yet.** Use KRA's eTIMS app (see **Waiting for KRA? Use KRA's eTIMS app**) and record its R# number on the sale.

**An import says some rows have problems.** Download the list of problems, fix those rows in your file and upload it again. Nothing was saved.

**Where do I get help?** Contact Zaroda Solutions from zarodashop.com.
