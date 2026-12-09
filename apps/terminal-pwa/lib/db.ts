import Dexie, { type Table } from "dexie";

/**
 * The terminal's local IndexedDB store (DESIGN.md §6). Everything a
 * cashier needs to keep selling with no connectivity lives here: the
 * device's own identity, a cached catalog snapshot, the active PIN
 * session, and an outbox of sales that haven't reached the server yet.
 * `sync.ts` is the only thing that ever drains the outbox.
 */

export interface DeviceConfig {
  /** Singleton row - always "device". */
  id: "device";
  apiBaseUrl: string;
  branchId: string;
  terminalId: string;
  branchName: string;
  terminalLabel: string;
  orgUsersCachedAt: string | null;
  catalogCachedAt: string | null;
  /**
   * From GET /organizations/me at setup time - which vertical UI (if any)
   * to show alongside the always-available core POS screen. "RETAIL" (or
   * anything not recognized by a vertical module) just gets the core POS
   * screen with no extra nav.
   */
  industryType: string;
}

export interface CachedOrgUser {
  id: string; // orgUserId - what pin-login needs
  role: string;
  fullName: string;
}

export interface CachedVariant {
  id: string; // variantId
  productId: string;
  productName: string;
  sku: string;
  barcode: string | null;
  price: number;
  /** What a wholesale customer pays; null or missing = the normal price. */
  wholesalePrice?: number | null;
  /** Decimal fraction (0.16 = 16%), 0 if untaxed/exempt/no tax class set. */
  taxRate: number;
  /** COUNT = whole units only. WEIGHT = fractional quantity allowed (kg, litre, ...) - see api's schema.prisma QuantityMode comment. */
  quantityMode: "COUNT" | "WEIGHT";
  /** A service (installation, fitting): it can be ticked "Fit later" at the till. */
  isService?: boolean;
}

export interface CashierSession {
  /** Singleton row - always "session". Absent = nobody is PIN'd in right now. */
  id: "session";
  cashierSessionId: string;
  orgUserId: string;
  cashierName: string;
  accessToken: string;
  startedAt: string;
}

export interface CartLine {
  variantId: string;
  quantity: number;
  /** A service to be done another day: it shows on the back office's Installations list. */
  fitLater?: boolean;
}

export interface OutboxDiscount {
  type: "PERCENT" | "FIXED";
  value: number;
  approvedById: string;
  /** The supervisor's PIN-checked approval (none when the supervisor is the one signed in). */
  approvalId?: string;
}

export type OutboxStatus = "pending" | "syncing" | "synced" | "failed";

export interface OutboxSale {
  /** The client-generated idempotency key (DESIGN.md §6) - also the Dexie primary key. */
  clientId: string;
  branchId: string;
  terminalId: string;
  cashierSessionId: string;
  lineItems: CartLine[];
  paymentAmount: number;
  discount: OutboxDiscount | null;
  customerId: string | null;
  redeemPoints: number | null;
  createdAt: string;
  status: OutboxStatus;
  lastError: string | null;
  /** Set once the server has confirmed it - lets the UI show "sale #..." instead of just the local clientId. */
  serverSaleId: string | null;
}

class TerminalDatabase extends Dexie {
  deviceConfig!: Table<DeviceConfig, string>;
  orgUsers!: Table<CachedOrgUser, string>;
  variants!: Table<CachedVariant, string>;
  session!: Table<CashierSession, string>;
  outbox!: Table<OutboxSale, string>;

  constructor() {
    super("zaroda-terminal");
    this.version(1).stores({
      deviceConfig: "id",
      orgUsers: "id",
      variants: "id, sku, barcode",
      session: "id",
      outbox: "clientId, status",
    });
  }
}

export const db = new TerminalDatabase();

export async function getDeviceConfig(): Promise<DeviceConfig | undefined> {
  return db.deviceConfig.get("device");
}

const MAX_SESSION_MS = 12 * 60 * 60 * 1000;

/** When the sign-in stops working: the token's own expiry, else 12 hours after it started. */
function sessionExpiresAt(session: CashierSession): number {
  try {
    const payload = JSON.parse(atob(session.accessToken.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    if (typeof payload.exp === "number") return payload.exp * 1000;
  } catch {}
  return new Date(session.startedAt).getTime() + MAX_SESSION_MS;
}

/** The signed-in cashier, if their sign-in has not expired. An expired one is cleared so the till asks for a PIN again. */
export async function getActiveSession(): Promise<CashierSession | undefined> {
  const session = await db.session.get("session");
  if (!session) return undefined;
  if (!(Date.now() < sessionExpiresAt(session))) {
    await clearSession();
    return undefined;
  }
  return session;
}

export async function clearSession(): Promise<void> {
  await db.session.delete("session");
}

/** Sales on this till not yet sent to its business; a till must not move to another business while it holds any. */
export async function unsentSales(): Promise<number> {
  return db.outbox.where("status").anyOf(["pending", "syncing", "failed"]).count();
}

/** Before setting the till up for another business: drop the old sign-in and the sales already sent. */
export async function forgetOldBusiness(): Promise<void> {
  await db.session.clear();
  await db.outbox.where("status").equals("synced").delete();
}
