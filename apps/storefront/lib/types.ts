// Shapes returned by the Zaroda API's public/buyer endpoints
// (apps/api/src/online-orders). Kept by hand rather than shared - this app
// only ever sees the JSON the API chooses to expose.

export interface ShopSummary {
  slug: string;
  name: string;
  description: string | null;
  /** What it sells (SHOP_CATEGORIES); null when the shop has not said yet. */
  category?: string | null;
  county: string | null;
  subCounty: string | null;
  productCount: number;
  coverImage: string | null;
  pickupEnabled: boolean;
  deliveryEnabled: boolean;
  /** Counties it delivers to; null when the shop has not said where it is yet (then delivery is not limited). */
  deliveryCounties: string[] | null;
  /** Shopping centre or estate, the shop map pin, and how far it delivers (RADIUS = within deliveryRadiusKm of the pin; KENYA = anywhere). */
  area?: string | null;
  lat?: number | null;
  lng?: number | null;
  deliveryReach?: "COUNTIES" | "RADIUS" | "KENYA";
  deliveryRadiusKm?: number | null;
}

export interface ShopVariant {
  id: string;
  sku: string;
  /** What this option is called ("Large loaf 800g"), when the shop has named it. */
  name?: string | null;
  /** The barcode printed on the product, so a shopper can find it by scanning. */
  barcode?: string | null;
  price: number;
  quantityMode: "COUNT" | "WEIGHT";
  available: number;
}

export interface ShopProduct {
  id: string;
  name: string;
  description: string | null;
  category: { id: string; name: string } | null;
  images: string[];
  variants: ShopVariant[];
}

export interface Shop {
  slug: string;
  name: string;
  description: string | null;
  contactPhone: string | null;
  pickupEnabled: boolean;
  deliveryEnabled: boolean;
  deliveryCounties: string[] | null;
  /** Shopping centre or estate, the shop map pin, and how far it delivers (RADIUS = within deliveryRadiusKm of the pin; KENYA = anywhere). */
  area?: string | null;
  lat?: number | null;
  lng?: number | null;
  deliveryReach?: "COUNTIES" | "RADIUS" | "KENYA";
  deliveryRadiusKm?: number | null;
  /** Added to the cart at checkout (e.g. 0.03 = 3%, rounded to the nearest shilling); the shop collects it and passes it to Zaroda. */
  convenienceFeeRate: number;
  /** The fee never goes above this many shillings (KES 1,230). */
  convenienceFeeCap?: number;
  /** A sales team training shop: checkout pretends to pay, nothing is real. */
  practice?: boolean;
  location: { branchName: string; county: string | null; subCounty: string | null } | null;
  products: ShopProduct[];
}

export type OrderStatus = "PENDING_PAYMENT" | "PAID" | "ACCEPTED" | "READY" | "COMPLETED" | "CANCELLED" | "EXPIRED";

export interface OrderLine {
  variantId?: string;
  id: string;
  productName: string;
  variantSku: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  /** What the buyer asked for on this dish ("no onions"). */
  note?: string | null;
}

export interface Order {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  shop: { name: string; slug: string };
  fulfilmentType: "PICKUP" | "DELIVERY" | "DINE_IN";
  tableId?: string | null;
  tableLabel?: string | null;
  deliveryAddress: string | null;
  buyerNote: string | null;
  subtotal: number;
  amountDue: number;
  /** The convenience fee inside amountDue (whole shillings). */
  convenienceFee: number;
  /** A tip included in amountDue (table orders). */
  tipAmount?: number;
  paymentPhone: string;
  /** Placed at a training shop: no money was taken. */
  practice?: boolean;
  paymentDeadline: string;
  mpesaReceiptNumber: string | null;
  /** The shop's KRA eTIMS invoice number for this order, once the shop has issued it. */
  kraInvoiceNo?: string | null;
  lastPaymentError: string | null;
  cancelledBy: string | null;
  cancelReason: string | null;
  createdAt: string;
  lines: OrderLine[];
}

/** A paid order as a receipt: the order, who sold it, and KRA's signature once the sale is signed. */
export type ShopperReceipt = Order & {
  paidAt: string | null;
  buyerName: string | null;
  cancelledAt: string | null;
  seller: { name: string | null; phone: string | null; kraPin: string | null; address: string | null };
  kra: { cuInvoiceNo: string; signedAt: string | null; qr: string | null } | null;
};

/** What the "I've paid, check now" button gets back. */
export type OrderCheck = Order & { checkResult: 'paid' | 'not-paid-yet' | 'unavailable' | 'not-needed' };

export interface Buyer {
  id: string;
  /** Set when they signed in by email. */
  email: string | null;
  /** Set when they signed in by SMS, or once they have given an M-Pesa number at checkout. */
  phone: string | null;
  name: string | null;
  /** True once they have a PIN to sign in with their phone number. */
  hasPin?: boolean;
}

export type VehicleType = "BODA" | "TUK_TUK" | "VEHICLE";
export type RiderStatus = "PENDING" | "APPROVED" | "SUSPENDED";

/** A delivery rider's own account. SHOP = added by a business, POOL = signed up on their own. */
export interface Rider {
  id: string;
  email: string | null;
  hasPin: boolean;
  fullName: string | null;
  phone: string | null;
  vehicleType: VehicleType | null;
  plateNumber: string | null;
  area: string | null;
  status: RiderStatus;
  kind: "SHOP" | "POOL";
  profileComplete: boolean;
}

export type DeliveryStatus = "OPEN" | "ASSIGNED" | "PICKED_UP" | "DELIVERED" | "CANCELLED" | "EXPIRED";

export interface DeliveryQuote {
  id: string;
  name: string | null;
  vehicleType: VehicleType | null;
  plateNumber: string | null;
  fee: number;
  etaMinutes: number | null;
  note: string | null;
}

/** What a shopper sees of the delivery of their own order. The code is only present while a rider is on the way. */
export interface BuyerDelivery {
  id: string;
  status: DeliveryStatus;
  quoteDeadline: string;
  agreedFee: number | null;
  pickedUpAt: string | null;
  deliveredAt: string | null;
  quotes: DeliveryQuote[];
  rider: { riderId: string; name: string | null; vehicleType: VehicleType | null; plateNumber: string | null; phone: string | null } | null;
  deliveryCode: string | null;
}

/** A job a rider can bid on. No buyer details - only the area. */
export interface OpenJob {
  id: string;
  orderNumber: string;
  shopName: string;
  pickupArea: string;
  dropoffSummary: string;
  itemCount: number;
  quoteDeadline: string;
  myQuote: { id: string; fee: number; etaMinutes: number | null; note: string | null; status: string } | null;
}

/** A job the rider won: now with the buyer's contact details. */
export interface MyJob extends OpenJob {
  status: DeliveryStatus;
  agreedFee: number | null;
  pickedUpAt: string | null;
  deliveredAt: string | null;
  cashCollected: number | null;
  codeLocked: boolean;
  buyerName: string | null;
  buyerPhone: string | null;
  deliveryAddress: string | null;
}

/** One "House to let" in the public list. */
export interface HouseSummary {
  id: string;
  title: string;
  unitType: string;
  area: string;
  monthlyRent: number;
  depositAmount: number;
  postedAt: string;
  coverImage: string | null;
  photoCount: number;
}

/** A "House to let" in full, with the landlord's contact number. */
export interface HouseDetail {
  id: string;
  title: string;
  unitType: string;
  area: string;
  monthlyRent: number;
  depositAmount: number;
  description: string | null;
  contactName: string | null;
  contactPhone: string;
  postedAt: string;
  images: string[];
}

/** What a table's QR page needs. */
export interface TableInfo {
  id: string;
  label: string;
  /** False when the restaurant has not set up its kitchen stations yet. */
  acceptsOrders: boolean;
}

export type KitchenStage = "WAITING" | "SENT" | "PREPARING" | "READY" | "SERVED";

/** A diner's order, with how far the kitchen has got. */
export type TableOrder = Order & { kitchen: { stage: KitchenStage; total: number; served: number; ready: number; inProgress: number } };

// ── Hotels ───────────────────────────────────────────────────────────────

export interface HotelSummary {
  slug: string;
  name: string;
  description: string | null;
  county: string | null;
  subCounty: string | null;
  coverImage: string | null;
  fromPrice: number;
  roomTypeCount: number;
}

export interface RoomOffer {
  id: string;
  name: string;
  description: string | null;
  amenities: string[];
  pricePerNight: number;
  maxGuests: number;
  depositPercent: number;
  images: string[];
  /** Null until dates are chosen. */
  roomsLeft: number | null;
  quote: { nights: number; total: number; deposit: number } | null;
}

export interface HotelDetail {
  slug: string;
  name: string;
  description: string | null;
  contactPhone: string | null;
  location: { branchName: string; county: string | null; subCounty: string | null } | null;
  stay: { checkIn: string; checkOut: string; nights: number } | null;
  roomTypes: RoomOffer[];
}

export type BookingStatus = "PENDING_PAYMENT" | "CONFIRMED" | "CHECKED_IN" | "CHECKED_OUT" | "CANCELLED" | "EXPIRED" | "NO_SHOW";

export interface RoomBooking {
  id: string;
  bookingNumber: string;
  status: BookingStatus;
  hotel: { name: string; slug: string };
  roomTypeName: string;
  checkIn: string;
  checkOut: string;
  nights: number;
  rooms: number;
  guests: number;
  guestName: string;
  guestPhone: string;
  notes: string | null;
  total: number;
  depositAmount: number;
  balanceDue: number;
  paymentPhone: string;
  /** Placed at a training shop: no money was taken. */
  practice?: boolean;
  paymentDeadline: string;
  mpesaReceiptNumber: string | null;
  paidAt: string | null;
  lastPaymentError: string | null;
  cancelReason: string | null;
}

// ── Table reservations ───────────────────────────────────────────────────

export type ReservationStatus = "REQUESTED" | "CONFIRMED" | "DECLINED" | "CANCELLED" | "SEATED" | "NO_SHOW";

export interface Reservation {
  id: string;
  reservationNumber: string;
  status: ReservationStatus;
  shop: { name: string; slug: string };
  guestName: string;
  partySize: number;
  date: string;
  time: string;
  notes: string | null;
  restaurantNote: string | null;
  tableLabel: string | null;
}
