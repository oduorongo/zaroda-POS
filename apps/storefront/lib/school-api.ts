import { API_URL, ApiError } from "./api";
import type { DocQuote, DocCreditNote, DocDelivery, DocInvoice, DocReceipt, DocStatement } from "@zaroda/ui";

// A school's own sign-in and ordering, against the supplier's portal. Separate from the shopper calls: a school token is a
// different kind of token and only works on /school-portal.

async function call<T>(path: string, init: RequestInit & { token?: string | null } = {}): Promise<T> {
  const { token, ...rest } = init;
  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      ...rest,
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}), ...rest.headers },
    });
  } catch {
    throw new ApiError("Could not reach the supplier right now - check your connection and try again.", 0);
  }
  const json: unknown = await response.json().catch(() => ({}));
  if (!response.ok) {
    const raw = typeof json === "object" && json && "message" in json ? (json as { message: unknown }).message : null;
    const message = Array.isArray(raw) ? raw.join(", ") : typeof raw === "string" ? raw : `Something went wrong (${response.status})`;
    throw new ApiError(message, response.status);
  }
  return json as T;
}

export interface SchoolMe {
  school: { id: string; name: string; contactName: string | null; creditLimit: number | null; creditDays: number; owed: number; overdue: number; credit: number };
  supplier: { name: string; phone: string | null; email: string | null };
}
export interface PriceItem {
  variantId: string;
  title: string;
  sku: string;
  category: string | null;
  unitPrice: number;
  taxRate: number;
  allowsFractions: boolean;
}
export interface OrderLine {
  id: string;
  title: string;
  unitPrice: number;
  /** VAT as a fraction (0.16), 0 when exempt. */
  taxRate: number;
  quantityOrdered: number;
  quantityConfirmed: number | null;
  /** Everything delivered so far. */
  quantityDelivered: number;
  /** Still to come. */
  balance: number;
}
export interface SchoolDelivery {
  id: string;
  sequence: number;
  deliveryNoteNumber: string;
  deliveredAt: string;
  receivedByName: string;
  schoolConfirmedAt: string | null;
  schoolConfirmedBy: string | null;
  invoice: { id: string; invoiceNumber: string; total: number } | null;
  lines: { lineId: string; title: string; quantity: number }[];
}
export interface SchoolOrder {
  id: string;
  orderNumber: string;
  lpoNumber: string | null;
  status: "SUBMITTED" | "AWAITING_SCHOOL" | "CONFIRMED" | "PARTIALLY_DELIVERED" | "DELIVERED" | "CANCELLED";
  submittedAt: string;
  schoolAcceptedBy: string | null;
  /** Items typed in because they are not on the price list, and what the supplier did with each. */
  typedItems: { id: string; description: string; quantity: number; status: "PENDING" | "ADDED" | "UNAVAILABLE"; lineId: string | null; supplierNote: string | null }[];
  confirmationNote: string | null;
  cancelReason: string | null;
  cancelledBy: string | null;
  balanceClosedNote: string | null;
  hasBalance: boolean;
  deliveries: SchoolDelivery[];
  lines: OrderLine[];
  subtotal: number;
  taxAmount: number;
  total: number;
}
export interface SchoolInvoice {
  id: string;
  invoiceNumber: string;
  status: "ISSUED" | "PARTIALLY_PAID" | "PAID" | "VOID" | "WRITTEN_OFF";
  issueDate: string;
  dueDate: string;
  total: number;
  amountPaid: number;
  creditAmount: number;
  balance: number;
  /** Held back until released: owed, not yet due. */
  retentionHeld?: number;
  retentionReleaseDate?: string | null;
}
export interface SchoolCreditNote {
  id: string;
  creditNumber: string;
  issueDate: string;
  reasonText: string;
  invoice: { id: string; invoiceNumber: string };
  total: number;
}
export interface SchoolReceipt {
  id: string;
  receiptNumber: string;
  status: "RECEIVED" | "BOUNCED";
  amount: number;
  method: string;
  reference: string | null;
  receivedOn: string;
}

export const schoolPortalInfo = (slug: string) => call<{ displayName: string; joinEnabled: boolean } | null>(`/school-auth/portal/${encodeURIComponent(slug)}`);
export const schoolNameCheck = (slug: string, name: string) =>
  call<{ taken: boolean; name?: string; waiting?: boolean }>(`/school-auth/portal/${encodeURIComponent(slug)}/name-check?name=${encodeURIComponent(name)}`);
export interface SchoolJoinForm {
  name: string;
  contactName: string;
  phone: string;
  email: string;
  address?: string;
  county?: string;
  notes?: string;
  pin: string;
}
export const schoolJoin = (slug: string, form: SchoolJoinForm) =>
  call<{ supplierName: string; status: "PENDING" }>("/school-auth/join", { method: "POST", body: JSON.stringify({ slug, ...form }) });
export const schoolLogin = (slug: string, phone: string, pin: string) =>
  call<{ accessToken: string; school: { id: string; name: string }; supplierName: string }>("/school-auth/login", { method: "POST", body: JSON.stringify({ slug, phone, pin }) });
export const schoolMe = (token: string) => call<SchoolMe>("/school-portal/me", { token });
export const schoolPriceList = (token: string) => call<PriceItem[]>("/school-portal/price-list", { token });
export const schoolSubmitOrder = (token: string, body: { lpoNumber?: string; notes?: string; deliveryAddress?: string; requestedDate?: string; lines: { variantId: string; quantity: number }[]; typedItems?: { description: string; quantity: number }[] }) =>
  call<SchoolOrder>("/school-portal/orders", { token, method: "POST", body: JSON.stringify(body) });
export const schoolOrders = (token: string) => call<SchoolOrder[]>("/school-portal/orders", { token });
export const schoolAcceptPrices = (token: string, id: string, body: { name: string; lines?: { lineId: string; quantity: number }[] }) => call<SchoolOrder>(`/school-portal/orders/${id}/accept-prices`, { token, method: "POST", body: JSON.stringify(body) });
export const schoolCancelOrder = (token: string, id: string, reason: string) => call<SchoolOrder>(`/school-portal/orders/${id}/cancel`, { token, method: "POST", body: JSON.stringify({ reason }) });
export interface SchoolQuote {
  id: string;
  quoteNumber: string | null;
  status: "DRAFT" | "ISSUED" | "ACCEPTED" | "DECLINED" | "EXPIRED" | "SUPERSEDED";
  issueDate: string | null;
  validUntil: string | null;
  terms: string | null;
  decisionNote: string | null;
  order: { id: string; orderNumber: string } | null;
  lines: { id: string; description: string; quantity: number; unitPrice: number; lineTotal: number; taxAmount: number }[];
  subtotal: number;
  taxAmount: number;
  total: number;
}
export const schoolQuotes = (token: string) => call<SchoolQuote[]>("/school-portal/quotes", { token });
export const schoolQuoteDoc = (token: string, id: string) => call<DocQuote>(`/school-portal/quotes/${id}`, { token });
export const schoolAcceptQuote = (token: string, id: string, body: { lpoNumber?: string; notes?: string }) =>
  call<SchoolQuote>(`/school-portal/quotes/${id}/accept`, { token, method: "POST", body: JSON.stringify(body) });
export const schoolDeclineQuote = (token: string, id: string, reason?: string) =>
  call<SchoolQuote>(`/school-portal/quotes/${id}/decline`, { token, method: "POST", body: JSON.stringify({ reason }) });
export const schoolCreditNotes = (token: string) => call<SchoolCreditNote[]>("/school-portal/credit-notes", { token });
export const schoolCreditNoteDoc = (token: string, id: string) => call<DocCreditNote>(`/school-portal/credit-notes/${id}`, { token });
export const schoolInvoices = (token: string) => call<SchoolInvoice[]>("/school-portal/invoices", { token });
export const schoolReceipts = (token: string) => call<SchoolReceipt[]>("/school-portal/receipts", { token });
export const schoolStatement = (token: string) => call<DocStatement>("/school-portal/statement", { token });
export const schoolInvoiceDoc = (token: string, id: string) => call<DocInvoice>(`/school-portal/invoices/${id}`, { token });
export const schoolDeliveryDoc = (token: string, id: string) => call<DocDelivery>(`/school-portal/deliveries/${id}`, { token });
export const schoolConfirmReceived = (token: string, id: string, body: { name: string; note?: string }) => call<SchoolOrder>(`/school-portal/deliveries/${id}/confirm-received`, { token, method: "POST", body: JSON.stringify(body) });
export const schoolReceiptDoc = (token: string, id: string) => call<DocReceipt>(`/school-portal/receipts/${id}`, { token });
