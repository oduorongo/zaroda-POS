export const CONTACT = {
  phone: "0781 230 805",
  whatsapp: "https://wa.me/254781230805",
  email: "support@zarodasolutions.app",
  asAt: "December 2026",
};

const POS_PLANS = [
  { name: "Basic", price: "10,000", per: "/year", alt: "or 1,000/month", feats: ["1 till device", "1 branch", "M-Pesa STK push", "Works offline"] },
  { name: "Standard", popular: true, price: "35,000", per: "/year", alt: "or 3,500/month", feats: ["Up to 3 devices", "1 branch", "M-Pesa STK push", "Works offline"] },
  { name: "Business", price: "75,000", per: "/year", alt: "or 7,500/month", feats: ["Up to 10 devices", "Up to 3 branches", "M-Pesa STK push", "Works offline"] },
  { name: "Online Shop", popular: "Free add-on", price: "0", per: "/month", alt: "Switch it on yourself · shopper pays 3%", feats: ["Sell your till stock online", "M-Pesa straight to you", "Add your own riders and drivers"] },
];
const POS_NOTE = "Pay yearly: <b>2 months free + free setup and training</b>. Or pay the year in instalments (Standard: 3 × 12,000). Extra till 500/month. <b>Free 14-day trial, no card needed.</b>";
const POS_STEPS = (third, second = ["Load your stock", "Import products from Excel, or let us do it at setup."]) => [
  ["Scan the QR", "Start your free 14-day trial in 2 minutes."],
  second,
  [third[0], third[1]],
  ["Sell and watch", "See sales, profit and stock on your phone, anywhere."],
];
const POS_URL = "https://zarodashop.com/signup";

const retail = {
  file: "01-Zaroda-POS-Retail-Supermarkets",
  web: "retail",
  eyebrow: "Zaroda POS · Supermarkets, minimarts, hardware, agrovets, wines & spirits",
  headline: "Know every shilling and every item in your shop, <em>even when you are away.</em>",
  sub: "A till that takes M-Pesa, works offline and counts your stock for you, with the reports on your phone.",
  sample: "Sinakuru Supermarket, 2 tills",
  mock: `<div class="scr"><div class="bar">Today · Tuesday <i>Back office on your phone</i></div><div class="pad">
      <div class="kpis"><div class="kpi"><small>Sales today</small><b>84,350</b><em>▲ 12% vs last Tue</em></div><div class="kpi"><small>Receipts</small><b>412</b><em>2 tills, 3 cashiers</em></div><div class="kpi"><small>Gross profit</small><b>17,920</b><em>21% margin</em></div></div>
      <div style="margin-top:2mm" class="hbar"><span>M-Pesa</span><div><i style="width:61%"></i></div><span>51,450</span></div>
      <div class="hbar"><span>Cash</span><div><i class="g" style="width:35%"></i></div><span>29,500</span></div>
      <div class="hbar"><span>Credit customers</span><div><i class="o" style="width:4%"></i></div><span>3,400</span></div>
    </div></div>
    <div class="row" style="margin-top:2.5mm"><div class="scr"><div class="bar">Best sellers today</div><table>
      <tr><th>Item</th><th class="r">Qty</th><th class="r">KES</th></tr>
      <tr><td>Sugar 2kg</td><td class="r">48</td><td class="r">15,840</td></tr>
      <tr><td>Unga 2kg</td><td class="r">61</td><td class="r">10,980</td></tr>
      <tr><td>Cooking oil 1L</td><td class="r">25</td><td class="r">8,250</td></tr>
      <tr><td>Milk 500ml</td><td class="r">120</td><td class="r">7,800</td></tr></table>
      <div class="pad" style="padding-top:0"><div class="alert bad"><b>Reorder:</b> Sugar 2kg, 6 left. Purchase order to Sinakuru Wholesalers is ready.</div></div></div>
      <div class="receipt" style="flex:none;width:44mm"><div class="c"><b>SINAKURU SUPERMARKET</b><br>Till 2 · Cashier: Achieng</div>---------------------------
      <div class="l"><span>Unga 2kg x2</span><span>360</span></div><div class="l"><span>Milk 500ml x3</span><span>195</span></div><div class="l"><span>Sugar 2kg x1</span><span>330</span></div>---------------------------
      <div class="l"><b>TOTAL</b><b>885</b></div><div class="l"><span>M-Pesa</span><span>QJK7XH2LP</span></div><div class="c" style="margin-top:1mm">KRA eTIMS invoice ✓<br>Asante! Karibu tena</div></div></div>`,
  gets: [
    "<b>Fast checkout</b> with barcodes and a PIN for every cashier",
    "<b>M-Pesa STK push</b>: the customer pays on their phone, the sale closes itself",
    "<b>Works offline</b> and catches up when the internet returns",
    "<b>Stock that counts itself</b>: receiving, transfers, stock-take, reorder alerts",
    "<b>Lipa pole pole</b> (layaways), credit customers and supplier bills",
    "<b>KRA eTIMS</b> invoices on every receipt",
    "<b>Reports</b>: daily sales, profit, shifts, best sellers, waste",
  ],
  steps: POS_STEPS(["Add your tills", "Each cashier gets a PIN. Every shilling is tied to a name."]),
  plans: POS_PLANS,
  planNote: POS_NOTE,
  url: POS_URL + "?plan=standard",
  cta: "Start your free trial",
};

const restaurant = {
  file: "02-Zaroda-POS-Restaurants-Cafes",
  web: "restaurants",
  eyebrow: "Zaroda POS · Restaurants, cafés, eateries and bars",
  headline: "Guests scan, order and pay <em>from the table.</em> The kitchen sees it at once.",
  sub: "QR table ordering, kitchen stations, M-Pesa at the table and a report that shows which dishes make you money.",
  sample: "Sinakuru Kitchen, 14 tables",
  mock: `<div class="row"><div class="phone"><div class="top">TABLE 7 · scan to order</div><div class="tt">Sinakuru Kitchen</div><div class="mut">Menu · pay with M-Pesa</div>
      <div class="it"><span>Pilau beef</span><b>450</b></div><div class="it"><span>Tilapia &amp; ugali</span><b>650</b></div><div class="it"><span>Chapati x2</span><b>100</b></div><div class="it"><span>Passion juice</span><b>150</b></div>
      <div class="it"><b>Total</b><b>1,350</b></div><div class="btn">Pay 1,350 with M-Pesa</div></div>
      <div><div class="scr"><div class="bar">Kitchen · Grill station <i>live</i></div><div class="pad" style="font-size:7.6pt;line-height:1.5">
        <div><span class="pill warn">4 min</span> <b>Table 7</b> · Tilapia &amp; ugali ×1 · Pilau beef ×1</div>
        <div><span class="pill ok">ready</span> <b>Table 3</b> · Beef stew ×2 · Chapati ×4</div>
        <div><span class="pill">new</span> <b>Takeaway #58</b> · Chicken &amp; chips ×1</div></div></div>
      <div class="scr"><div class="bar">Tables now</div><div class="pad"><div class="grid-rooms">
        <div class="occ">T1<small>2,100</small></div><div class="vac">T2<small>free</small></div><div class="occ">T3<small>1,400</small></div><div class="arr">T4<small>booked 1pm</small></div><div class="vac">T5<small>free</small></div><div class="occ">T7<small>1,350</small></div>
      </div></div></div></div></div>
    <div class="scr"><div class="bar">Menu engineering · last 30 days <i>which dishes make money</i></div><table>
      <tr><th>Dish</th><th class="r">Sold</th><th class="r">Profit each</th><th>Verdict</th></tr>
      <tr><td>Pilau beef</td><td class="r">612</td><td class="r">240</td><td><span class="pill ok">STAR</span> keep &amp; feature</td></tr>
      <tr><td>Chapati</td><td class="r">1,480</td><td class="r">20</td><td><span class="pill gold">PLOWHORSE</span> raise price</td></tr>
      <tr><td>Tilapia &amp; ugali</td><td class="r">205</td><td class="r">310</td><td><span class="pill warn">PUZZLE</span> promote it</td></tr>
      <tr><td>Fish fingers</td><td class="r">31</td><td class="r">60</td><td><span class="pill bad">DOG</span> drop it</td></tr></table></div>`,
  gets: [
    "<b>QR code on every table</b>: guests order and pay with M-Pesa (Online Shop, a free add-on you switch on yourself)",
    "<b>Orders go to kitchen stations</b> by course, no shouting",
    "<b>Table plan, takeaways and reservations</b> in one screen",
    "<b>Recipes</b>: selling a dish deducts its ingredients from stock",
    "<b>Waste and spoilage</b> recorded, not hidden",
    "<b>Menu engineering report</b>: Star, Plowhorse, Puzzle, Dog",
    "<b>Cashier PINs and shifts</b>: every bill has a name",
  ],
  steps: POS_STEPS(["Print table QR cards", "Four cards per A4, one per table. Stick them on and you are live."]),
  plans: POS_PLANS,
  planNote: POS_NOTE,
  url: POS_URL,
  cta: "Start your free trial",
};

const pharmacy = {
  file: "03-Zaroda-POS-Pharmacies-Agrovets",
  web: "pharmacies",
  eyebrow: "Zaroda POS · Pharmacies, chemists and agrovets",
  headline: "Never sell an expired drug. <em>Never lose a prescription record.</em>",
  sub: "Expiry alerts, prescription sales and a controlled-substance register, on the same till that takes M-Pesa.",
  sample: "Sinakuru Chemist",
  mock: `<div class="scr"><div class="bar">Today <i>Sinakuru Chemist</i></div><div class="pad"><div class="kpis k4">
      <div class="kpi"><small>Sales</small><b>46,200</b><em>▲ 8%</em></div><div class="kpi"><small>Prescriptions</small><b>37</b><em>all recorded</em></div>
      <div class="kpi"><small>Expiring ≤ 60 days</small><b>9</b><em class="bad">act now</em></div><div class="kpi"><small>Stock value</small><b>1.28M</b><em>at cost</em></div></div></div></div>
    <div class="scr"><div class="bar">Expiry watch</div><table>
      <tr><th>Item</th><th class="r">In stock</th><th>Expires</th><th></th></tr>
      <tr><td>Amoxicillin 500mg caps</td><td class="r">140</td><td>14 Jan 2027</td><td><span class="pill warn">37 days</span></td></tr>
      <tr><td>ORS sachets</td><td class="r">60</td><td>02 Jan 2027</td><td><span class="pill warn">25 days</span></td></tr>
      <tr><td>Albendazole 400mg</td><td class="r">12</td><td>10 Dec 2026</td><td><span class="pill bad">2 days</span></td></tr>
      <tr><td>Newcastle vaccine (poultry)</td><td class="r">8</td><td>30 Mar 2027</td><td><span class="pill ok">ok</span></td></tr></table></div>
    <div class="scr"><div class="bar">Controlled-substance register <i>auto-filled at the till</i></div><table>
      <tr><th>Date</th><th>Drug</th><th>Patient</th><th>Prescriber</th><th class="r">Qty</th></tr>
      <tr><td>08 Dec</td><td>Tramadol 50mg</td><td>J. Otieno</td><td>Dr. A. Were</td><td class="r">10</td></tr>
      <tr><td>07 Dec</td><td>Diazepam 5mg</td><td>M. Atieno</td><td>Dr. K. Odhiambo</td><td class="r">14</td></tr></table>
      <div class="pad" style="padding-top:0"><div class="alert">Till asks for the prescription before a controlled drug can be sold.</div></div></div>`,
  gets: [
    "<b>Expiry alerts</b> before stock goes bad, so you return or discount in time",
    "<b>Prescription sales</b> with patient and prescriber on record",
    "<b>Controlled-substance register</b> written for you at every sale",
    "<b>M-Pesa STK push</b>, cash and credit customers",
    "<b>Stock, buying and supplier bills</b> in one place",
    "<b>KRA eTIMS</b> invoices on every receipt",
    "<b>Agrovets too</b>: feeds, seed, vet drugs and repackaging loose stock",
  ],
  steps: POS_STEPS(["Mark your drugs", "Flag prescription-only and controlled items once."]),
  plans: POS_PLANS,
  planNote: POS_NOTE,
  url: POS_URL,
  cta: "Start your free trial",
};

const hotel = {
  file: "04-Zaroda-POS-Hotels-Lodges",
  web: "hotels",
  eyebrow: "Zaroda POS · Hotels, lodges, guest houses and resorts",
  headline: "Every room, every guest bill, <em>every night</em>, balanced before you sleep.",
  sub: "Online booking, front desk, housekeeping, room charges from the bar and restaurant, and a night audit.",
  sample: "Sinakuru Lakeside Lodge, 18 rooms",
  mock: `<div class="scr"><div class="bar">Front desk · tonight <i>tap a room</i></div><div class="pad">
      <div class="kpis k4"><div class="kpi"><small>Occupancy</small><b>78%</b><em>14 of 18</em></div><div class="kpi"><small>Average rate</small><b>4,850</b><em>per room</em></div><div class="kpi"><small>Room revenue</small><b>67,900</b><em>tonight</em></div><div class="kpi"><small>Arrivals / out</small><b>5 / 3</b><em>today</em></div></div>
      <div class="grid-rooms" style="margin-top:2mm">
        <div class="occ">101<small>Otieno</small></div><div class="occ">102<small>Wanjiku</small></div><div class="dirty">103<small>to clean</small></div><div class="occ">104<small>Mwangi</small></div><div class="arr">105<small>arr. 4pm</small></div><div class="vac">106<small>ready</small></div>
        <div class="occ">201<small>Kamau</small></div><div class="occ">202<small>Achieng</small></div><div class="arr">203<small>online</small></div><div class="occ">204<small>Njeri</small></div><div class="dirty">205<small>to clean</small></div><div class="occ">206<small>Kiprop</small></div></div>
      <div class="mini"><span class="pill">occupied</span> <span class="pill ok">ready</span> <span class="pill warn">housekeeping</span> <span class="pill gold">arriving</span></div></div></div>
    <div class="row" style="margin-top:2.5mm"><div class="scr"><div class="bar">Guest bill · Room 104</div><table>
      <tr><td>2 nights, Deluxe</td><td class="r">9,700</td></tr><tr><td>Restaurant (to room)</td><td class="r">1,850</td></tr><tr><td>Bar (to room)</td><td class="r">600</td></tr>
      <tr class="tot"><td>Total</td><td class="r">12,150</td></tr><tr><td>Paid M-Pesa</td><td class="r">−9,700</td></tr><tr class="tot"><td>Balance at check-out</td><td class="r">2,450</td></tr></table></div>
      <div class="phone"><div class="top">BOOK ONLINE</div><div class="tt">Sinakuru Lakeside Lodge</div><div class="mut">Fri 12 – Sun 14 Dec · 2 adults</div>
      <div class="it"><span>Standard</span><b>3,800</b></div><div class="it"><span>Deluxe</span><b>4,850</b></div><div class="it"><span>Family</span><b>6,500</b></div><div class="btn">Book Deluxe</div></div></div>`,
  gets: [
    "<b>Online booking page</b>: guests book from your link or QR code",
    "<b>Front desk</b>: check-in, check-out and walk-ins in a tap",
    "<b>Housekeeping board</b>: clean, dirty and ready rooms",
    "<b>Room charges</b>: restaurant and bar bills post to the guest's bill",
    "<b>Night audit</b> closes the day and posts room charges",
    "<b>Reports</b>: occupancy, average daily rate, RevPAR, takings",
    "<b>Restaurant and bar till</b> included, with M-Pesa",
  ],
  steps: POS_STEPS(["Share your booking link", "On WhatsApp, Facebook and Google. Guests book themselves."], ["Add rooms and rates", "Room types, rooms and prices per night."]),
  plans: POS_PLANS,
  planNote: POS_NOTE,
  url: POS_URL,
  cta: "Start your free trial",
};

const salon = {
  file: "05-Zaroda-POS-Salons-Spas-Barbers",
  web: "salons",
  eyebrow: "Zaroda POS · Salons, spas and barbershops",
  headline: "A full chair, no double bookings, <em>and every shilling tied to a stylist.</em>",
  sub: "Customers book themselves online. Stylists check out with M-Pesa. You see who earned what.",
  sample: "Sinakuru Beauty Spa, 3 stylists",
  mock: `<div class="row"><div><div class="scr"><div class="bar">Saturday 13 Dec <i>day sheet</i></div><table>
      <tr><th>Time</th><th>Akinyi</th><th>Wanjiru</th><th>Brenda</th></tr>
      <tr><td>09:00</td><td>Knotless braids</td><td>Wash &amp; set</td><td><span class="pill ok">free</span></td></tr>
      <tr><td>10:00</td><td>↓ continues</td><td>Manicure</td><td>Dreadlock retwist</td></tr>
      <tr><td>11:00</td><td>↓ continues</td><td><span class="pill gold">online</span> Pedicure</td><td>↓ continues</td></tr>
      <tr><td>12:00</td><td>Cornrows</td><td><span class="pill ok">free</span></td><td>Facial</td></tr>
      <tr><td>14:00</td><td><span class="pill gold">online</span> Silk press</td><td>Gel nails</td><td><span class="pill ok">free</span></td></tr></table></div>
      <div class="scr"><div class="pad"><div class="kpis"><div class="kpi"><small>Appointments</small><b>23</b><em>9 booked online</em></div><div class="kpi"><small>Walk-ins</small><b>6</b><em>fitted in</em></div><div class="kpi"><small>Takings</small><b>38,400</b><em>71% M-Pesa</em></div></div>
      <div class="hbar" style="margin-top:2mm"><span>Akinyi</span><div><i style="width:100%"></i></div><span>14,500</span></div>
      <div class="hbar"><span>Wanjiru</span><div><i class="g" style="width:62%"></i></div><span>9,000</span></div>
      <div class="hbar"><span>Brenda</span><div><i class="o" style="width:57%"></i></div><span>8,300</span></div>
      <div class="hbar"><span>Products sold</span><div><i style="width:46%"></i></div><span>6,600</span></div></div></div></div>
      <div class="phone"><div class="top">BOOK YOUR SLOT</div><div class="tt">Sinakuru Beauty Spa</div><div class="mut">Choose a service</div>
      <div class="it"><span>Knotless braids</span><b>3,500</b></div><div class="it"><span>Silk press</span><b>1,800</b></div><div class="it"><span>Pedicure</span><b>1,000</b></div>
      <div class="mut" style="padding-top:1mm">Sat 13 Dec · 14:00 · Akinyi</div><div class="btn">Confirm booking</div><div class="mut">Taken slots are hidden. No double booking.</div></div></div>`,
  gets: [
    "<b>Online booking link</b>: customers pick service, stylist and time",
    "<b>No double bookings</b>: a stylist or chair cannot be booked twice",
    "<b>Check-out turns the appointment into a sale</b>, paid by M-Pesa",
    "<b>Staff PINs</b>: every sale is tied to the person who did it",
    "<b>Retail products</b> (hair, nails, skin care) with stock counts",
    "<b>Walk-ins</b> fitted into the free slots",
    "<b>Reports</b>: takings per stylist, per service, per day",
  ],
  steps: POS_STEPS(["Share your booking link", "On WhatsApp and Instagram. Clients book themselves."], ["Add services and staff", "Prices, durations and who does what."]),
  plans: POS_PLANS,
  planNote: POS_NOTE,
  url: POS_URL,
  cta: "Start your free trial",
};

const online = {
  file: "06-Zaroda-Online-Shop",
  web: "online-shop",
  eyebrow: "Zaroda Online Shop · for any shop, supermarket, restaurant or agrovet",
  quote: true,
  headline: "&ldquo;Why must I come to your shop to see your stock, when I have <em>M-Pesa on my phone</em> and <em>riders everywhere?</em>&rdquo;",
  sub: "Your customers are already asking. <b>Answer them for KES 0 a month:</b> put the stock you already have online. They order on their phone, pay you by M-Pesa, and a rider brings it.",
  sample: "Sinakuru Supermarket online",
  stepsTitle: "HOW YOUR CUSTOMER BUYS ONLINE",
  mock: `<div class="row"><div class="phone"><div class="top">shop.zarodashop.com</div><div class="tt">Sinakuru Supermarket</div><div class="mut">Open · delivery in Sinakuru town</div>
      <div class="it"><span>Unga 2kg ×2</span><b>360</b></div><div class="it"><span>Sugar 2kg ×1</span><b>330</b></div><div class="it"><span>Cooking oil 1L ×1</span><b>330</b></div>
      <div class="it"><span>Goods</span><b>1,020</b></div><div class="it"><span>Convenience fee 3%</span><b>31</b></div><div class="it"><b>Pay now</b><b>1,051</b></div>
      <div class="btn">Pay with M-Pesa</div><div class="mut">Rider fee paid to the rider on delivery.</div></div>
      <div><div class="scr"><div class="bar">Online orders <i>back office</i></div><table>
        <tr><th>#</th><th>Customer</th><th class="r">KES</th><th>Status</th></tr>
        <tr><td>1043</td><td>Mary A., Sinakuru</td><td class="r">1,051</td><td><span class="pill ok">paid</span> packing</td></tr>
        <tr><td>1042</td><td>Tom O., Awendo</td><td class="r">2,884</td><td><span class="pill gold">rider</span> on the way</td></tr>
        <tr><td>1041</td><td>Lucy W.</td><td class="r">640</td><td><span class="pill">pickup</span> ready</td></tr>
        <tr><td>1040</td><td>Peter K.</td><td class="r">4,120</td><td><span class="pill ok">delivered</span> code ✓</td></tr></table></div>
        <div class="scr"><div class="bar">Riders quoting for #1042</div><table>
          <tr><td>Boda · Kevin</td><td class="r">150</td><td><span class="pill ok">chosen</span></td></tr><tr><td>Tuk tuk · Moses</td><td class="r">250</td><td></td></tr><tr><td>Your own rider</td><td class="r">100</td><td></td></tr></table></div>
        <div class="alert ok">Delivery code <b>4 8 1 7</b>: the customer gives it to the rider only after receiving the goods.</div></div></div>`,
  gets: [
    "<b>Your own shop link</b> and QR code, plus the Zaroda Marketplace",
    "<b>Same stock as your till</b>: sell online, stock goes down once",
    "<b>Paid straight to you</b> by M-Pesa (your Paybill, Till or Tuma). Zaroda never holds your money",
    "<b>Pickup or delivery</b>: add your own riders and drivers (no waiting for Zaroda), or use the Zaroda pool",
    "<b>4-digit delivery code</b>: no code, no completed delivery",
    "<b>Online orders show as normal sales</b> in your reports",
    "<b>No commission</b> on your prices or on delivery fees",
  ],
  steps: [
    ["Open your shop", "From your link, your QR code or the Zaroda Marketplace."],
    ["Pick items", "Choose pickup, or delivery to their door."],
    ["Pay with M-Pesa", "A prompt on their phone. The money comes to you."],
    ["Receive and confirm", "They give the rider the 4-digit code. Done."],
  ],
  plans: [
    { name: "Online Shop only", popular: "Free", price: "0", per: "/month", alt: "Keep your current till", feats: ["Add products and prices", "Shop live from day one", "No tills, no monthly fee"] },
    { name: "Zaroda POS + Online Shop", price: "10,000", per: "/year", alt: "Basic plan; the shop is a free add-on", feats: ["Switch the shop on yourself", "Till and online share stock", "Online orders in your reports"] },
    { name: "Convenience fee", price: "3%", per: " shopper pays", alt: "on top of the order", feats: ["Nothing taken from your price", "You send the day's total by M-Pesa", "Reminders sent for you"] },
    { name: "Delivery", price: "0%", per: " commission", alt: "riders quote per job", feats: ["Boda, tuk tuk or vehicle", "Shopper picks the rider", "Pays the rider on delivery"] },
  ],
  planNote: "<b>How you start:</b> sign up, add products and photos in the back office, switch the shop live, then print your shop QR code for the counter, the door and WhatsApp. If a monthly fee invoice stays unpaid, only the online shop pauses; your till keeps working.",
  url: POS_URL + "?plan=online",
  cta: "Open your shop free",
};

const supplier = {
  file: "07-Zaroda-POS-School-Suppliers",
  web: "school-suppliers",
  eyebrow: "Zaroda POS · School suppliers: books, uniforms, food, stationery",
  headline: "Find school tenders, deliver against LPOs, <em>and know which school owes you.</em>",
  sub: "No more writing delivery notes, invoices and receipts by hand. The system makes them, and both you and the school print them.",
  sample: "Sinakuru Stationers & Uniforms",
  mock: `<div class="scr"><div class="pad"><div class="kpis">
      <div class="kpi"><small>Open LPOs</small><b>7</b><em>3 to deliver this week</em></div><div class="kpi"><small>Owed by schools</small><b>186,400</b><em class="bad">2 over 60 days</em></div><div class="kpi"><small>Delivered this term</small><b>23</b><em>all signed for</em></div></div></div></div>
    <div class="scr"><div class="bar">Tender adverts from schools</div><table>
      <tr><th>School</th><th>Wants</th><th>Closes</th><th></th></tr>
      <tr><td>Sinakuru Junior School</td><td>Exercise books, chalk</td><td>15 Dec</td><td><span class="pill gold">quote</span></td></tr>
      <tr><td>Oyani Mixed Secondary</td><td>Uniforms, 120 sets</td><td>19 Dec</td><td><span class="pill gold">quote</span></td></tr>
</table></div>
    <div class="scr"><div class="bar">LPO-0219 · Sinakuru Junior School <i>✓ received and checked by the school</i></div><table>
      <tr><th>Item</th><th class="r">Ordered</th><th class="r">Delivered</th><th class="r">KES</th></tr>
      <tr><td>Exercise books A4 96pg</td><td class="r">600</td><td class="r">600</td><td class="r">33,000</td></tr>
      <tr><td>Chalk, white (box)</td><td class="r">40</td><td class="r">40</td><td class="r">4,800</td></tr>
      <tr class="tot"><td>Total</td><td></td><td></td><td class="r">37,800</td></tr><tr><td colspan="3">Paid by cheque No. 004512, Equity Bank, 20 Dec</td><td class="r"><span class="pill ok">cleared</span></td></tr></table>
      <div class="pad" style="padding-top:1mm;font-size:7.4pt;line-height:1.65"><b style="color:var(--navy)">Made by the system, nothing handwritten:</b><br>
        <span class="pill ok">✓ Quote</span> <span class="pill ok">✓ Delivery note</span> <span class="pill ok">✓ Invoice</span> <span class="pill ok">✓ Receipt</span> <span class="pill ok">✓ Credit note</span><br>
        <span class="pill gold">🖨 Supplier prints</span> <span class="pill gold">🖨 School prints the same copy</span></div></div>`,
  gets: [
    "<b>Tender adverts from schools</b> come to you; reply with a quote",
    "<b>School price list</b> apart from shop prices; <b>a contract per school</b>: used, left, profit",
    "<b>LPOs and deliveries</b>, stock held for confirmed orders",
    "<b>No more handwriting</b>: delivery notes, invoices and receipts are made by the system, and <b>both you and the school print them</b>",
    "<b>The school confirms receipt</b> online",
    "<b>Receive cheques</b>, bank transfers, M-Pesa, withholding tax; bounced cheques handled",
    "<b>Who owes you</b>: school by school, oldest first",
  ],
  steps: POS_STEPS(["Add your schools", "Set your school price list and each school's contract."]),
  plans: [
    { name: "School Supplier", popular: true, price: "12,000", per: "/year", alt: "or 2 termly payments of 6,000", feats: ["Up to 2 devices", "1 branch", "Tenders, LPOs, deliveries", "M-Pesa STK push"] },
    ...POS_PLANS.slice(1).map(({ popular, ...p }) => (p.name === "Online Shop" ? { ...p, popular } : p)),
  ],
  planNote: "School Supplier is paid yearly: <b>half in Term 1, the rest by Term 2</b>, or all at once. Bigger suppliers choose Standard or Business. <b>Free 14-day trial.</b>",
  url: POS_URL + "?plan=school-supplier",
  cta: "Start your free trial",
};

const uniforms = {
  file: "16-Zaroda-POS-School-Uniform-Makers",
  web: "school-uniforms",
  eyebrow: "Zaroda POS · School uniform makers and tailoring workshops",
  headline: "Know how much cloth each tailor holds, <em>and what you owe every tailor.</em>",
  sub: "Give out cloth by the job, take in finished pieces, pay tailors by the piece, and deliver to schools with notes, invoices and receipts the system makes.",
  sample: "Sinakuru Uniforms, 6 tailors",
  mock: `<div class="scr"><div class="pad"><div class="kpis">
      <div class="kpi"><small>Pieces with tailors</small><b>186</b><em>5 open jobs</em></div><div class="kpi"><small>Owed to tailors</small><b>14,600</b><em>statement each</em></div><div class="kpi"><small>Owed by schools</small><b>212,400</b><em class="bad">1 over 60 days</em></div></div></div></div>
    <div class="scr"><div class="bar">JOB-0031 · Achieng · Shirt (white) size 12 × 60 <i>rate 80 a piece</i></div><table>
      <tr><th>Given out with the job</th><th class="r">Qty</th><th class="r">KES</th></tr>
      <tr><td>White shirting fabric</td><td class="r">72 m</td><td class="r">15,840</td></tr>
      <tr><td>Buttons</td><td class="r">420</td><td class="r">840</td></tr>
      <tr class="tot"><td>Handed in: 48 good, 2 rejected</td><td class="r">10 left</td><td class="r">earned 3,840</td></tr></table>
      <div class="pad" style="padding-top:1mm;font-size:7.4pt">Each good shirt goes into stock at <b>materials + tailor rate</b>: you know its real cost.</div></div>
    <div class="scr"><div class="bar">Sinakuru Junior School · Boys full set size 12 <i>school price</i></div><table>
      <tr><td>Shirt + shorts + sweater, 40 sets</td><td class="r">100,000</td></tr>
      <tr><td colspan="2" style="font-size:7.2pt">Each piece leaves stock when the set is sold.</td></tr></table>
      <div class="pad" style="padding-top:1mm;font-size:7.4pt;line-height:1.65">
        <span class="pill ok">✓ Delivery note</span> <span class="pill ok">✓ Invoice</span> <span class="pill ok">✓ Receipt</span> <span class="pill gold">🖨 You and the school print the same copy</span></div></div>`,
  gets: [
    "<b>Tailor jobs</b>: cloth, buttons and thread leave stock when you give out the job",
    "<b>Hand-ins</b>: good pieces go into stock at materials + rate; rejects are recorded",
    "<b>Pay tailors by the piece</b>: a statement for each, paid by cash, M-Pesa or bank",
    "<b>Uniform sets</b>: sell shirt, shorts and sweater as one; each piece leaves stock",
    "<b>School price list</b>, <b>a contract per school</b> and tender adverts from schools",
    "<b>No more handwriting</b>: delivery notes, invoices and receipts made by the system",
    "<b>Parents buy online</b>: the Online Shop is a <b>free add-on</b> you switch on yourself",
  ],
  steps: POS_STEPS(["Set each piece once", "Its materials and tailor rate, per size. Then give out jobs."], ["Load cloth and sizes", "Import from Excel, or let us do it at setup."]),
  plans: [
    { name: "School Supplier", popular: true, price: "12,000", per: "/year", alt: "or 2 termly payments of 6,000", feats: ["Up to 2 devices", "Tailors, jobs and pay", "Schools, LPOs, deliveries", "M-Pesa STK push"] },
    ...POS_PLANS.slice(1).map(({ popular, ...p }) => (p.name === "Online Shop" ? { ...p, popular } : p)),
  ],
  planNote: "School Supplier is paid yearly: <b>half in Term 1, the rest by Term 2</b>, or all at once. Bigger workshops choose Standard or Business. <b>Free 14-day trial.</b>",
  url: POS_URL + "?plan=school-supplier&type=uniforms",
  cta: "Start your free trial",
};

const construction = {
  file: "08-Zaroda-Build-Construction",
  eyebrow: "Zaroda Build · for NCA contractors, from mjengo to NCA 1",
  headline: "Run every site from your phone, <em>and get paid on time.</em>",
  sub: "BQ, site diary, materials, muster roll, valuations and IPCs, with licence-expiry alerts before a tender is lost.",
  sample: "Sinakuru Builders Ltd · Sinakuru Day Secondary Classrooms",
  mock: `<div class="scr"><div class="bar">PRJ-001 · Sinakuru Day Secondary Classrooms <i>NCA 6 · PPADA</i></div><div class="pad">
      <div class="kpis k4"><div class="kpi"><small>Contract sum</small><b>10,713,000</b><em>+85,000 variation</em></div><div class="kpi"><small>Work done</small><b>59%</b><em>6.42M valued</em></div><div class="kpi"><small>On site today</small><b>24</b><em>muster roll</em></div><div class="kpi"><small>Cement wasted</small><b>6 bags</b><em class="bad">set after rain</em></div></div>
      <div class="hbar" style="margin-top:2mm"><span>Substructure</span><div><i style="width:100%"></i></div><span>2,555,700</span></div>
      <div class="hbar"><span>Superstructure</span><div><i class="g" style="width:78%"></i></div><span>2,845,900</span></div>
      <div class="hbar"><span>Roofing</span><div><i class="o" style="width:25%"></i></div><span>1,341,400</span></div>
      <div class="hbar"><span>Finishes</span><div><i style="width:0%"></i></div><span>1,889,200</span></div></div></div>
    <div class="row" style="margin-top:2.5mm"><div class="scr"><div class="bar">Interim certificate (IPC) No. 3</div><table>
      <tr><td>Work done to date</td><td class="r">6,420,000</td></tr><tr><td>Less retention 10%</td><td class="r">−642,000</td></tr><tr><td>Less previous certificates</td><td class="r">−4,180,000</td></tr>
      <tr class="tot"><td>Net due</td><td class="r">1,598,000</td></tr><tr><td>VAT 16%</td><td class="r">255,680</td></tr><tr class="tot"><td>This certificate</td><td class="r">1,853,680</td></tr></table></div>
      <div class="scr"><div class="bar">Compliance vault</div><div class="pad" style="font-size:7.4pt;line-height:1.7">
        <div><span class="pill bad">7 days</span> NCA practising licence 2026</div><div><span class="pill warn">30 days</span> WIBA policy, Jubilee</div><div><span class="pill ok">valid</span> KRA tax compliance</div><div><span class="pill ok">valid</span> Migori County permit</div></div></div></div>`,
  gets: [
    "<b>Compliance vault</b>: NCA, KRA, permits, insurance, alerts at 60/30/7 days",
    "<b>BQ, site diary and photos</b> from the supervisor's phone",
    "<b>Materials</b>: requisition, LPO, delivery, issue to site, waste",
    "<b>Muster roll and labour payroll</b> paid by M-Pesa",
    "<b>Valuations and IPCs</b> with retention, variations and VAT, eTIMS-ready",
    "<b>Client and consultant portal</b>, free for them",
    "<b>Tenders register</b> with NCA class cap check, plant and fuel",
  ],
  steps: [
    ["Scan the QR", "14-day free trial of the Contractor plan."],
    ["Upload your papers", "NCA, KRA, permits. We remind you before they expire."],
    ["Load the BQ", "Import from Excel, or we do it at setup."],
    ["Run the site", "Supervisors post diary, muster and materials by phone."],
  ],
  plans: [
    { name: "Mjengo", price: "1,500", per: "/mo", alt: "15,000/year · 1 site", feats: ["10 workers, 2 users", "BQ, diary, IPCs, eTIMS", "Compliance alerts"] },
    { name: "Fundi", price: "3,500", per: "/mo", alt: "35,000/year · NCA 7–8", feats: ["2 projects, 30 workers", "Tenders + NCA cap check", "5 users"] },
    { name: "Contractor", popular: true, price: "9,500", per: "/mo", alt: "95,000/year · NCA 5–6", feats: ["6 projects, 150 workers", "M-Pesa payroll, portal", "Plant and fuel"] },
    { name: "Pro", price: "25,000", per: "/mo", alt: "250,000/year · NCA 3–4", feats: ["20 projects, unlimited workers", "Subcontract accounts", "50 users"] },
    { name: "Enterprise", price: "Quote", per: "", alt: "from 60,000/mo · NCA 1–2", feats: ["Unlimited everything", "Multi-branch, API", "Custom roles"] },
  ],
  planNote: "Pay yearly: <b>pay 10 months, get 12</b>. Clients, consultants and subcontractors on the portal are <b>always free</b>. Setup and training from KES 3,000. <b>14-day free trial, no M-Pesa needed.</b>",
  url: "https://build.zarodasolutions.app/signup",
  cta: "Start your free trial",
};

const farm = {
  file: "09-Zaroda-Shamba-Farms",
  eyebrow: "Zaroda Shamba · dairy, poultry, pigs, goats and crops",
  headline: "Know what every cow, every flock and every acre <em>really earns you.</em>",
  sub: "Milk and egg records, health and breeding, feed, workers and sales, kept by your herdsman on a phone.",
  sample: "Sinakuru Dairy & Poultry Farm, Migori",
  mock: `<div class="scr"><div class="bar">Today on the farm <i>recorded by Joseph, herdsman</i></div><div class="pad"><div class="kpis k4">
      <div class="kpi"><small>Milk today</small><b>412 L</b><em>23 cows milking</em></div><div class="kpi"><small>Eggs today</small><b>58 trays</b><em>87% laying</em></div>
      <div class="kpi"><small>Feed used</small><b>640 kg</b><em>own dairy meal</em></div><div class="kpi"><small>Sales today</small><b>41,700</b><em>milk + eggs</em></div></div>
      <div class="alert bad"><b>Do not sell milk</b> from cow KE-014 (Achieng) until <b>12 Dec, 6am</b>: antibiotic withdrawal. The till blocks it.</div>
      <div class="alert"><b>Due this week:</b> Newcastle booster, Layers House 2 (1,800 birds). SMS sent to Joseph.</div></div></div>
    <div class="scr"><div class="bar">Profit per enterprise · November <i>after feed, drugs and labour</i></div><div class="pad">
      <div class="hbar"><span>Dairy</span><div><i style="width:100%"></i></div><span>186,300</span></div>
      <div class="hbar"><span>Layers</span><div><i class="g" style="width:52%"></i></div><span>96,800</span></div>
      <div class="hbar"><span>Broilers</span><div><i class="o" style="width:17%"></i></div><span>31,200</span></div>
      <div class="hbar"><span>Maize (2 acres)</span><div><i style="width:5%;background:var(--red)"></i></div><span style="color:var(--red)">−9,400</span></div>
      <div class="mini">Maize lost money after spraying costs. Decide before the next season, not after.</div></div></div>`,
  gets: [
    "<b>Every animal</b>: health, breeding, calving, weights, treatments",
    "<b>Milk and egg records</b> per cow, per flock, per day",
    "<b>Withdrawal periods block sales</b> of treated milk, eggs and meat",
    "<b>Vaccination reminders</b> by SMS to the herdsman",
    "<b>Feed</b>: rations, batches and cost per litre or per tray",
    "<b>Sell at the farm gate till</b> with M-Pesa, and credit buyers",
    "<b>Casual workers</b> paid by M-Pesa; they never count as users",
  ],
  steps: [
    ["Scan the QR", "14-day free trial of the Farmer plan."],
    ["Add your farm", "Houses, paddocks, acres and your enterprises."],
    ["Count your animals", "Import from Excel, or add them on the phone."],
    ["Record daily", "Herdsman logs milk, eggs and treatments in seconds."],
  ],
  plans: [
    { name: "Kienyeji", popular: "Free", price: "0", per: "", alt: "small family shamba", feats: ["5 head, 200 birds", "2 acres, 2 users", "Cash sales"] },
    { name: "Mkulima", price: "1,000", per: "/mo", alt: "10,000/year", feats: ["20 head, 1,000 birds", "5 acres, 5 users", "Vaccine SMS, feed"] },
    { name: "Farmer", popular: true, price: "2,500", per: "/mo", alt: "25,000/year", feats: ["100 head, 3,000 birds", "10 acres, 8 users", "M-Pesa wages, accounts"] },
    { name: "Commercial", price: "6,500", per: "/mo", alt: "65,000/year", feats: ["300 head, 6,000 birds", "20 acres, 20 users", "Several farm sites"] },
    { name: "Estate", price: "Quote", per: "", alt: "estates, co-ops, groups", feats: ["Unlimited", "Co-op member farms", "API, custom roles"] },
  ],
  planNote: "Pay yearly: <b>pay 10 months, get 12</b>. Casual workers are free and never count as users. <b>Start free, upgrade only when you grow.</b>",
  url: "https://shamba.zarodasolutions.app/signup",
  cta: "Start your free trial",
};

const rentals = {
  file: "10-Zaroda-Rentals-Landlords",
  eyebrow: "Zaroda Rentals · landlords, agents, apartments and short stays",
  headline: "Collect rent <em>without the chasing.</em>",
  sub: "Invoices go out by themselves. Tenants pay your Paybill. Each payment finds the right tenant, with a receipt.",
  sample: "Sinakuru Court Apartments, 24 units",
  mock: `<div class="scr"><div class="bar">December rent <i>Sinakuru Court Apartments</i></div><div class="pad"><div class="kpis k4">
      <div class="kpi"><small>Invoiced</small><b>312,000</b><em>23 occupied units</em></div><div class="kpi"><small>Collected</small><b>288,000</b><em>92%</em></div>
      <div class="kpi"><small>Arrears</small><b>24,000</b><em class="bad">2 tenants</em></div><div class="kpi"><small>Vacant</small><b>1</b><em>advertised</em></div></div></div></div>
    <div class="scr"><div class="bar">M-Pesa payments · matched for you</div><table>
      <tr><th>Time</th><th>From</th><th>Account</th><th class="r">KES</th><th>Matched</th></tr>
      <tr><td>05 Dec 07:42</td><td>Brian Ouma</td><td>A4</td><td class="r">13,000</td><td><span class="pill ok">A4 · receipt sent</span></td></tr>
      <tr><td>05 Dec 09:10</td><td>Grace Njeri</td><td>B2</td><td class="r">12,000</td><td><span class="pill ok">B2 · receipt sent</span></td></tr>
      <tr><td>04 Dec 18:25</td><td>K. Kiprop</td><td>c-1</td><td class="r">13,000</td><td><span class="pill ok">C1 · receipt sent</span></td></tr></table></div>
    <div class="scr"><div class="bar">Arrears · reminders sent for you</div><table>
      <tr><td>B6 · Peter Mwangi</td><td class="r">12,000</td><td><span class="pill warn">SMS sent</span></td></tr>
      <tr><td>A1 · Faith Achieng</td><td class="r">12,000</td><td><span class="pill warn">SMS + email sent</span></td></tr></table>
      <div class="pad" style="padding-top:0"><div class="alert ok">Tenants see their statement and receipts in the free tenant portal.</div></div></div>`,
  gets: [
    "<b>Monthly rent invoices</b> made for every tenant automatically",
    "<b>M-Pesa to your own Paybill or Till</b>, matched to the right unit",
    "<b>Receipts and statements</b> sent to tenants",
    "<b>SMS and email reminders</b> for arrears",
    "<b>Tenant portal</b>, free for tenants, and caretaker logins",
    "<b>Houses-to-let adverts</b>: KES 100 for 30 days",
    "<b>Short stays</b>: Airbnb and Booking.com calendars, cleaning, owner statements",
  ],
  steps: [
    ["Scan the QR", "Free for up to 5 units, for ever."],
    ["Add property and units", "Rent per unit, tenants and leases."],
    ["Connect your Paybill", "Tenants pay as they do today. We match it."],
    ["Relax", "Invoices, receipts and reminders run themselves."],
  ],
  plans: [
    { name: "Bure", popular: "Free", price: "0", per: " for ever", alt: "up to 5 occupied units", feats: ["Properties, units, tenants", "Leases and invoices", "No card needed"] },
    { name: "Starter", popular: true, price: "1,000", per: "/mo", alt: "or 10,000/year · up to 30 units", feats: ["Tenant portal, receipts", "Statements, reminders", "1 caretaker login, short stays"] },
    { name: "Pay-as-you-collect", price: "1%", per: " of rent", alt: "no monthly fee · unlimited units", feats: ["Everything in Starter", "Rent collection through your gateway", "5 caretaker logins"] },
  ],
  planNote: "Tenants <b>never pay</b> to use the portal. Move up or down any month. Vacant-unit adverts: <b>KES 100 for 30 days</b>, your address never shown.",
  url: "https://rentals.zarodasolutions.app/signup",
  cta: "Start free",
};

const school = {
  file: "11-Zaroda-School-Management-System",
  eyebrow: "Zaroda School · CBC / CBE school management for Grade 1–12",
  headline: "Fees collected, books balanced, <em>report cards printed</em>, in one system.",
  sub: "Parents pay the school Paybill and it posts itself. Teachers enter marks once; report cards and mark lists follow.",
  sample: "Sinakuru Junior School, 9 streams",
  mock: `<div class="scr"><div class="bar">Term 1 fees <i>bursar's dashboard</i></div><div class="pad"><div class="kpis k4">
      <div class="kpi"><small>Billed</small><b>2,430,000</b><em>405 learners</em></div><div class="kpi"><small>Collected</small><b>1,862,500</b><em>77%</em></div>
      <div class="kpi"><small>Via Paybill</small><b>1,540,000</b><em>posted itself</em></div><div class="kpi"><small>Unmatched</small><b>2</b><em class="bad">assign</em></div></div>
      <div class="hbar" style="margin-top:2mm"><span>Grade 7</span><div><i style="width:86%"></i></div><span>86%</span></div>
      <div class="hbar"><span>Grade 8</span><div><i class="g" style="width:74%"></i></div><span>74%</span></div>
      <div class="hbar"><span>Grade 9</span><div><i class="o" style="width:69%"></i></div><span>69%</span></div></div></div>
    <div class="row" style="margin-top:2.5mm"><div class="scr"><div class="bar">Report card · Grade 8 · End Term 3</div><table>
      <tr><th>Learning area</th><th class="r">Score</th><th>Level</th></tr>
      <tr><td>Mathematics</td><td class="r">78</td><td><span class="pill ok">ME 2</span></td></tr>
      <tr><td>English</td><td class="r">84</td><td><span class="pill ok">EE 2</span></td></tr>
      <tr><td>Integrated Science</td><td class="r">71</td><td><span class="pill ok">ME 2</span></td></tr>
      <tr><td>Kiswahili</td><td class="r">66</td><td><span class="pill gold">ME 1</span></td></tr>
      <tr><td>Pre-Technical Studies</td><td class="r">58</td><td><span class="pill gold">AE 2</span></td></tr></table></div>
      <div class="phone"><div class="top">PARENT PORTAL</div><div class="tt">Mercy Atieno · G8</div><div class="mut">Sinakuru Junior School</div>
      <div class="it"><span>Term 1 fees</span><b>6,000</b></div><div class="it"><span>Paid (M-Pesa)</span><b>4,500</b></div><div class="it"><b>Balance</b><b>1,500</b></div><div class="btn">View report card</div></div></div>`,
  gets: [
    "<b>Fee structures, invoices and receipts</b>; Paybill payments post themselves",
    "<b>Vote-head accounting</b>: cash book, ledger, trial balance, expenses",
    "<b>Marks, CBC report cards and mark lists</b>, printed in bulk",
    "<b>Parent portal</b>: balances, payments and results",
    "<b>Communication, library, sports, discipline</b> included",
    "<b>Pro</b>: payroll (PAYE, NSSF, SHA, Housing Levy), HR, transport",
    "<b>Teachers</b>: KICD-aligned schemes of work and lesson plans",
  ],
  steps: [
    ["Scan the QR", "Your first term is free, with every module open."],
    ["Upload learners", "Bulk upload from Excel or a PDF class list."],
    ["Set fees", "Fee structure and your Paybill. Parents pay as usual."],
    ["Teach and report", "Marks in, report cards out, balances known."],
  ],
  plans: [
    { name: "Essential · Grade 1–9", price: "2,400", per: "/stream/yr", alt: "Primary and Junior School", feats: ["Fees, M-Pesa, accounting", "Marks, report cards, analytics", "Library, sports, discipline"] },
    { name: "Essential · Grade 10–12", popular: true, price: "3,360", per: "/stream/yr", alt: "Senior School", feats: ["Everything in Essential", "Core and elective pathways", "Senior report cards"] },
    { name: "Pro add-on", price: "+4,500", per: "/school/yr", alt: "flat, not per stream", feats: ["Payroll and payslips", "HR and appraisals", "Student transport"] },
    { name: "Teachers", price: "30", per: "/scheme", alt: "lesson plan or notes: 2", feats: ["First scheme free", "KICD-aligned", "Pay from an M-Pesa wallet"] },
  ],
  planNote: "Example: a 9-stream junior school pays <b>9 × 2,400 = KES 21,600 a year</b>. <b>The first term is free</b> with every module unlocked. Paid by M-Pesa.",
  url: "https://zarodaschool.com",
  cta: "Start your free term",
};

const books = {
  file: "12-Zaroda-Books-School-Accounts",
  eyebrow: "Zaroda Books · books of accounts for public schools, for bursars and book keepers",
  headline: "A trial balance that agrees, <em>and audit-ready books by June.</em>",
  sub: "Analysed cash book, vote-head ledger and capitation split to the shilling, for SIMBA, GPA, Operations, Tuition, Infrastructure and Boarding.",
  sample: "Sinakuru Primary School · FY 2026/27",
  mock: `<div class="scr"><div class="bar">Capitation receipt · Tuition <i>split for you</i></div><div class="pad">
      <div style="font-size:7.6pt;margin-bottom:1.5mm">Received <b>KES 452,400</b>. Enrolment worked out from the circular: <b>624 learners</b>. Split by vote head:</div>
      <div class="hbar"><span>Learning materials</span><div><i style="width:100%"></i></div><span>186,264</span></div>
      <div class="hbar"><span>Exams &amp; assessment</span><div><i class="g" style="width:52%"></i></div><span>97,968</span></div>
      <div class="hbar"><span>Teaching aids</span><div><i class="o" style="width:47%"></i></div><span>87,672</span></div>
      <div class="hbar"><span>Basic / residual</span><div><i style="width:43%"></i></div><span>80,496</span></div>
      <div class="alert ok">Splits add up to the shilling. Acknowledgement for the Ministry is ready to print.</div></div></div>
    <div class="scr"><div class="bar">Trial balance · to 30 Nov <i>Operations account</i></div><table>
      <tr><th>Account</th><th class="r">Debit</th><th class="r">Credit</th></tr>
      <tr><td>Cash</td><td class="r">4,250</td><td></td></tr>
      <tr><td>Bank</td><td class="r">218,930</td><td></td></tr>
      <tr><td>Repairs, maintenance &amp; improvement</td><td></td><td class="r">96,400</td></tr>
      <tr><td>Electricity, water &amp; conservancy</td><td></td><td class="r">41,780</td></tr>
      <tr><td>Local transport &amp; travel</td><td></td><td class="r">85,000</td></tr>
      <tr class="tot"><td>Total <span class="pill ok">balanced</span></td><td class="r">223,180</td><td class="r">223,180</td></tr></table></div>`,
  gets: [
    "<b>Analysed cash book</b>: cash and bank by vote head",
    "<b>Capitation split</b> to the shilling, with a Ministry acknowledgement",
    "<b>Trial balance</b> that shows the difference and the entries to check",
    "<b>Income &amp; expenditure and cash flow</b>, monthly and termly",
    "<b>Payment vouchers</b> authorised only by the head of institution",
    "<b>One login for many schools</b>: built for freelance book keepers",
    "<b>Send to your auditor</b> at year end; auditors pay nothing",
  ],
  steps: [
    ["Scan the QR", "Create your account. Your first book is free."],
    ["Open a book", "School, level and financial year (1 July to 30 June)."],
    ["Post receipts and payments", "Each one is split by vote head as you post."],
    ["Close and send", "Close each month; send the year to audit in June."],
  ],
  plans: [
    { name: "Primary", price: "480", per: "/year", alt: "per school level, per financial year", feats: ["Every account at the level", "Tuition, operations, infrastructure", "Closed years stay readable"] },
    { name: "Junior School", popular: true, price: "580", per: "/year", alt: "per school level, per financial year", feats: ["Every account at the level", "Capitation acknowledgements", "Audit hand-over"] },
    { name: "Senior School", price: "1,060", per: "/year", alt: "per school level, per financial year", feats: ["Every account incl. boarding", "Lunch and boarding vote heads", "Audit hand-over"] },
  ],
  planNote: "<b>Your first book is free.</b> A school with primary and junior levels subscribes to both (KES 1,060 a year). Paid by M-Pesa with a Zaroda receipt number. Closed years stay readable at no cost.",
  url: "https://zarodabooks.com/signup",
  cta: "Open your free book",
};

const sports = {
  file: "13-Zaroda-Sports-Championships",
  eyebrow: "Zaroda Sports · school and open championships, ball games and athletics",
  headline: "Run your championship like a pro, <em>from registration to champions.</em>",
  sub: "Team registration, call-room check-in, live results, standings, medal tables and printable result sheets.",
  sample: "Sinakuru Sub-County Ball Games",
  mock: `<div class="scr"><div class="bar">Football · Boys U16 · Group A <i>live</i></div><table>
      <tr><th>Team</th><th class="r">P</th><th class="r">W</th><th class="r">D</th><th class="r">L</th><th class="r">GD</th><th class="r">Pts</th></tr>
      <tr><td>Sinakuru Secondary</td><td class="r">3</td><td class="r">3</td><td class="r">0</td><td class="r">0</td><td class="r">+7</td><td class="r"><b>9</b></td></tr>
      <tr><td>Oyani Mixed</td><td class="r">3</td><td class="r">1</td><td class="r">1</td><td class="r">1</td><td class="r">+1</td><td class="r"><b>4</b></td></tr>
      <tr><td>Kanyamkago High</td><td class="r">3</td><td class="r">1</td><td class="r">0</td><td class="r">2</td><td class="r">−2</td><td class="r"><b>3</b></td></tr>
      <tr><td>Rongo Boys</td><td class="r">3</td><td class="r">0</td><td class="r">1</td><td class="r">2</td><td class="r">−6</td><td class="r"><b>1</b></td></tr></table>
      <div class="pad" style="padding-top:0"><div class="alert ok">Sinakuru Secondary and Oyani Mixed go through to the semi-finals automatically.</div></div></div>
    <div class="row" style="margin-top:2.5mm"><div class="scr"><div class="bar">Athletics · Girls 1500m final</div><table>
      <tr><th>Pos</th><th>Athlete</th><th>Bib</th><th class="r">Time</th></tr>
      <tr><td>1</td><td>Faith Chebet</td><td>214</td><td class="r">4:41.30</td></tr><tr><td>2</td><td>Mercy Akoth</td><td>187</td><td class="r">4:43.05</td></tr><tr><td>3</td><td>Joy Wanjiru</td><td>232</td><td class="r">4:47.88</td></tr></table></div>
      <div class="scr"><div class="bar">Medal table</div><table>
      <tr><th>School</th><th class="r">🥇</th><th class="r">🥈</th><th class="r">🥉</th></tr>
      <tr><td>Sinakuru Sec.</td><td class="r">6</td><td class="r">3</td><td class="r">4</td></tr><tr><td>Rongo Girls</td><td class="r">4</td><td class="r">5</td><td class="r">2</td></tr><tr><td>Oyani Mixed</td><td class="r">2</td><td class="r">4</td><td class="r">5</td></tr></table></div></div>`,
  gets: [
    "<b>Event setup and team registration</b> by schools online",
    "<b>Heats, lane seeding and call-room check-in</b>",
    "<b>Live results</b> from the field; standings update themselves",
    "<b>Progression</b> to the next round and next level, automatic",
    "<b>Public results portal</b> and medal tables parents can follow",
    "<b>Printable PDF result sheets</b>, works offline and online",
    "<b>Roles</b>: admins, scorekeepers and officials each see only their part",
  ],
  steps: [
    ["Scan the QR", "Inter School level is always free."],
    ["Create the championship", "Level, sports, categories and venues."],
    ["Schools register teams", "Officials check them in at the call room."],
    ["Results go live", "Standings, medals and sheets, as they happen."],
  ],
  plans: [
    { name: "Inter School", popular: "Free", price: "0", per: "", alt: "always free", feats: ["Inter-school events", "Results and standings"] },
    { name: "Zone", price: "580", per: "", alt: "per championship", feats: ["Essential tier", "PDF result sheets"] },
    { name: "Sub-County", price: "1,160", per: "", alt: "per championship", feats: ["Essential tier", "Public results"] },
    { name: "County", popular: true, price: "2,320", per: "", alt: "per championship", feats: ["Essential tier", "Progression"] },
    { name: "Regional", price: "3,480", per: "", alt: "per championship", feats: ["Essential tier", "Medal tables"] },
    { name: "National / Open", price: "5,800", per: "", alt: "per championship", feats: ["Essential tier", "All features"] },
  ],
  planNote: "A one-time fee <b>per championship, per level</b>, paid by M-Pesa. Science fairs (KSEF), music and drama festivals run on the same platform.",
  url: "https://zarodasports.live/signup",
  cta: "Start free",
};

const overview = {
  file: "00-Zaroda-Solutions-Overview",
  eyebrow: "Zaroda Solutions · Kenyan software for Kenyan businesses",
  headline: "One partner for your till, your online shop, <em>your books and your reports.</em>",
  sub: "Every Zaroda product takes M-Pesa, works on a phone, and starts free. Pick the one made for your business.",
  sample: "Find your business",
  demoLabel: "PICK YOUR PRODUCT",
  mock: `<div class="scr"><table>
      <tr><th>Your business</th><th>Product</th><th class="r">From (KES)</th></tr>
      <tr><td>Supermarket, minimart, hardware, wines</td><td><b>Zaroda POS</b></td><td class="r">1,000/mo</td></tr>
      <tr><td>Restaurant, café, bar</td><td><b>POS · table QR</b></td><td class="r">1,000/mo</td></tr>
      <tr><td>Pharmacy, chemist, agrovet</td><td><b>POS · pharmacy</b></td><td class="r">1,000/mo</td></tr>
      <tr><td>Hotel, lodge, guest house</td><td><b>POS · hotel</b></td><td class="r">1,000/mo</td></tr>
      <tr><td>Salon, spa, barber</td><td><b>POS · bookings</b></td><td class="r">1,000/mo</td></tr>
      <tr><td>Any shop that wants to sell online</td><td><b>Online Shop</b></td><td class="r">0</td></tr>
      <tr><td>Shop already on another POS</td><td><b>Online Shop only</b></td><td class="r">0</td></tr>
      <tr><td>Supplier to schools</td><td><b>POS · School Supplier</b></td><td class="r">12,000/yr</td></tr>
      <tr><td>Building contractor</td><td><b>Zaroda Build</b></td><td class="r">1,500/mo</td></tr>
      <tr><td>Dairy, poultry, crop farm</td><td><b>Zaroda Shamba</b></td><td class="r">Free</td></tr>
      <tr><td>Landlord, agent, Airbnb host</td><td><b>Zaroda Rentals</b></td><td class="r">Free</td></tr>
      <tr><td>School (Grade 1–12)</td><td><b>Zaroda School</b></td><td class="r">2,400/stream/yr</td></tr>
      <tr><td>School bursar, book keeper</td><td><b>Zaroda Books</b></td><td class="r">480/yr</td></tr>
      <tr><td>Championship organiser</td><td><b>Zaroda Sports</b></td><td class="r">Free</td></tr></table></div>`,
  gets: [
    "<b>M-Pesa built in</b>: STK push and Paybill matching",
    "<b>KRA eTIMS</b> on receipts and invoices",
    "<b>Works on your phone</b>; the till works offline",
    "<b>Reports you can read</b>: sales, profit, stock, who owes you",
    "<b>Your data is yours</b>: each business kept apart and backed up",
    "<b>Free setup and training</b> on yearly plans",
    "<b>Local support</b> by WhatsApp and phone",
  ],
  steps: [
    ["Scan the QR", "Or WhatsApp us for a free demo at your business."],
    ["Free trial", "14 days on most products; some are free for ever."],
    ["We set you up", "We load your products, staff or learners with you."],
    ["Grow with us", "Move up a plan only when your business grows."],
  ],
  plans: [
    { name: "Shops & services", price: "1,000", per: "/mo", alt: "or 10,000/year", feats: ["Retail, food, pharmacy", "Hotels, salons, suppliers"] },
    { name: "Online Shop", popular: "Free", price: "0", per: "/mo", alt: "shopper pays 3%", feats: ["Your shop link and QR", "Riders and delivery code"] },
    { name: "Build · Shamba", price: "Free–1,500", per: "/mo", alt: "contractors and farms", feats: ["Site and farm on phone", "M-Pesa wages"] },
    { name: "Rentals", popular: "Free", price: "0", per: "", alt: "up to 5 units", feats: ["Rent matched by M-Pesa", "Tenant portal"] },
    { name: "Schools", price: "2,400", per: "/stream/yr", alt: "Books from 480/yr", feats: ["Fees, marks, reports", "Audit-ready books"] },
  ],
  planNote: "Ask for the one-page sheet for your business type: each shows a sample business, the screens you will use and every price.",
  url: "https://zarodashop.com",
  cta: "See all products",
};

const otherPos = {
  file: "14-Zaroda-Online-Shop-For-Shops-With-A-POS",
  web: "already-have-a-pos",
  eyebrow: "Zaroda Online Shop · for shops that already have a POS",
  quote: true,
  headline: "&ldquo;Why must I come to your shop to see your stock, when I have <em>M-Pesa on my phone</em> and <em>riders everywhere?</em>&rdquo;",
  sub: "Your customers are already asking. <b>Keep your POS and answer them for KES 0:</b> your stock goes online, they pay you by M-Pesa, and a rider brings it.",
  sample: "Sinakuru Supermarket, on another POS",
  mock: `<div class="row"><div><div class="scr"><div class="bar">Synced from your POS <i>today 06:00</i></div><div class="pad">
      <div class="kpis"><div class="kpi"><small>Items checked</small><b>1,240</b><em>all matched</em></div><div class="kpi"><small>Stock counts</small><b>37</b><em>updated</em></div><div class="kpi"><small>Prices</small><b>4</b><em>changed</em></div></div></div>
      <table><tr><th>Item</th><th class="r">Was</th><th class="r">Now</th></tr>
      <tr><td>Sugar 2kg · stock</td><td class="r">54</td><td class="r">6</td></tr>
      <tr><td>Unga 2kg · stock</td><td class="r">80</td><td class="r">19</td></tr>
      <tr><td>Cooking oil 1L · price</td><td class="r">320</td><td class="r">330</td></tr>
      <tr><td>Milk 500ml · stock</td><td class="r">0</td><td class="r">120</td></tr></table>
      <div class="pad" style="padding-top:0"><div class="alert ok">Checked first, then applied. Each change is kept as a stock count, never a silent overwrite.</div></div></div>
</div>
      <div class="phone"><div class="top">shop.zarodashop.com</div><div class="tt">Sinakuru Supermarket</div><div class="mut">Open · delivery in town</div>
      <div class="it"><span>Unga 2kg ×2</span><b>360</b></div><div class="it"><span>Milk 500ml ×3</span><b>195</b></div><div class="it"><span>Sugar 2kg ×1</span><b>330</b></div>
      <div class="it"><span>Goods</span><b>885</b></div><div class="it"><span>Convenience fee 3%</span><b>27</b></div><div class="it"><b>Pay now</b><b>912</b></div>
      <div class="btn">Pay with M-Pesa</div><div class="mut">Only stock you have is shown.</div></div></div>`,
  gets: [
    "<b>Keep your current till</b>: no new machines, no retraining",
    "<b>Shop live the day you sign up</b>: your own link, QR code and the Zaroda Marketplace",
    "<b>Stock and prices in step</b> with your POS, by spreadsheet or automatically",
    "<b>Paid straight to you</b> by M-Pesa (your Paybill, Till or Tuma)",
    "<b>Pickup or delivery</b> by your own riders and drivers, or Zaroda's, with a 4-digit code",
    "<b>No monthly fee, no commission</b>: the shopper pays a 3% fee",
    "<b>Switch later if you like</b>: items, customers and suppliers imported from QuickBooks POS or Excel",
  ],
  steps: [
    ["Sign up free", "Tick \"I already have a POS\". No card needed."],
    ["Add your products", "Export from your POS to Excel and upload it."],
    ["Keep stock in step", "Upload daily, or connect your POS once with a sync key."],
    ["Share your shop", "Link and QR at the counter, the door and on WhatsApp."],
  ],
  plans: [
    { name: "Online Shop only", popular: "Free", price: "0", per: "/month", alt: "keep your current POS", feats: ["No tills, no monthly fee", "Shop live from day one", "Stock and price sync"] },
    { name: "Convenience fee", price: "3%", per: " shopper pays", alt: "on top of the order", feats: ["Nothing taken from your price", "You send the day's total by M-Pesa", "Reminders sent for you"] },
    { name: "Delivery", price: "0%", per: " commission", alt: "riders quote per job", feats: ["Boda, tuk tuk or vehicle", "Shopper picks the rider", "Pays the rider on delivery"] },
    { name: "Ready to switch?", price: "10,000", per: "/year", alt: "Zaroda POS Basic, or 1,000/month", feats: ["Till and shop share stock", "Free setup on yearly plans", "Your data imported for you"] },
  ],
  planNote: "Online Shop only is for <b>retail shops</b>: supermarkets, minimarts, hardware, agrovets, wines and spirits, electronics. If a monthly fee invoice stays unpaid, only the online shop pauses.",
  url: "https://zarodashop.com/signup?plan=online",
  cta: "Open your shop free",
};

export const FLYERS = [overview, retail, restaurant, pharmacy, hotel, salon, online, supplier, construction, farm, rentals, school, books, sports, otherPos, uniforms].map((f) => ({ slug: f.file, ...f }));
