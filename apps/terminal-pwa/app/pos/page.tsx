"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  clearSession,
  db,
  getActiveSession,
  getDeviceConfig,
  type CachedOrgUser,
  type CachedVariant,
  type CashierSession,
  type DeviceConfig,
  type OutboxDiscount,
} from "../../lib/db";
import { apiGet, apiPost, ApiError, OfflineError } from "../../lib/api";
import { fetchCatalog, saveCatalog, unitPrice } from "../../lib/catalog";
import { approveDiscount } from "../../lib/discount-approval";
import { useSyncEngine } from "../../hooks/use-sync-engine";
import { BarcodeScanner } from "../../components/barcode-scanner";
import { Button, Badge, PoweredByFootnote } from "@zaroda/ui";

interface CartEntry {
  variant: CachedVariant;
  quantity: number;
}

interface Customer {
  id: string;
  name: string;
  phone: string | null;
  loyaltyPoints: number;
  isWholesale?: boolean;
}

interface Batch {
  id: string;
  variantId: string;
  batchNumber: string;
  expiryDate: string | null;
}

type TenderMethod = "CASH" | "MPESA" | "ROOM";
interface InHouseGuest {
  bookingId: string;
  guestName: string;
  roomNumbers: string[];
}
type MpesaStkStatus = "idle" | "sending" | "pending" | "success" | "failed";

interface ReceiptData {
  clientId: string;
  createdAt: string;
  cashierName: string;
  branchName: string;
  items: { name: string; sku: string; quantity: number; unitPrice: number; lineTotal: number }[];
  subtotal: number;
  tax: number;
  discountAmount: number;
  redemptionValue: number;
  total: number;
  tenderMethod: TenderMethod;
  changeDue: number | null;
  mpesaReceiptNumber: string | null;
}

interface MpesaStatusResponse {
  status: "PENDING" | "SUCCESS" | "FAILED";
  checkoutRequestId: string;
  mpesaReceiptNumber: string | null;
  resultDesc: string | null;
}

// Roles allowed to approve a discount server-side (SalesService's
// SUPERVISOR_OR_ABOVE check) - mirrored here only to filter who shows up
// as a candidate approver. The server independently re-verifies the
// chosen approver's role against the database; this list is a UX
// convenience, never the actual authorization boundary.
const APPROVER_ROLES = ["SUPERVISOR", "MANAGER", "OWNER"];

// 1 loyalty point = KES 1 off (SalesService.LOYALTY_REDEEM_VALUE) - no
// endpoint exposes this rate, so it's mirrored here for the redemption
// preview only. The server computes and enforces the real value.
const LOYALTY_REDEEM_VALUE = 1;

// How long to keep polling GET /payments/mpesa/status before giving up and
// letting the cashier retry - the customer might just be slow to unlock
// their phone. 60s @ 3s intervals is generous without leaving the register
// hung indefinitely on a prompt that was never going to be approved.
const MPESA_POLL_INTERVAL_MS = 3000;
const MPESA_POLL_TIMEOUT_MS = 60_000;

/** 07XXXXXXXX / 7XXXXXXXX / 2547XXXXXXXX / +2547XXXXXXXX -> 2547XXXXXXXX (what Daraja requires). */
function normalizeKenyanPhone(input: string): string | null {
  const digits = input.replace(/\D/g, "");
  if (/^254[17]\d{8}$/.test(digits)) return digits;
  if (/^0[17]\d{8}$/.test(digits)) return `254${digits.slice(1)}`;
  if (/^[17]\d{8}$/.test(digits)) return `254${digits}`;
  return null;
}

export default function PosPage() {
  const router = useRouter();
  const [device, setDevice] = useState<DeviceConfig | null>(null);
  const [session, setSession] = useState<CashierSession | null>(null);
  const [orgUsers, setOrgUsers] = useState<CachedOrgUser[]>([]);
  const [variants, setVariants] = useState<CachedVariant[]>([]);
  const [search, setSearch] = useState("");
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scanStatus, setScanStatus] = useState<string | null>(null);
  const scanLockRef = useRef(false);
  const [cart, setCart] = useState<Map<string, number>>(new Map());
  // service lines (installation, fitting) ticked to be done another day
  const [fitLater, setFitLater] = useState<Set<string>>(new Set());
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [tendered, setTendered] = useState("");
  const [toast, setToast] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<ReceiptData | null>(null);
  // eTIMS invoices issued by hand on KRA's own app: the cashier marks a sale whose customer wants one
  const [kraAppOn, setKraAppOn] = useState(false);
  const [etimsOpen, setEtimsOpen] = useState(false);
  const [etimsPin, setEtimsPin] = useState("");
  const [etimsName, setEtimsName] = useState("");
  const [etimsBusy, setEtimsBusy] = useState(false);
  const [etimsMsg, setEtimsMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!session) return;
    apiGet<{ on: boolean }>("/etims/kra-app/status", session.accessToken)
      .then((r) => setKraAppOn(r.on))
      .catch(() => undefined);
  }, [session]);

  useEffect(() => {
    setEtimsOpen(false);
    setEtimsPin("");
    setEtimsName("");
    setEtimsMsg(null);
  }, [receipt]);

  async function askForEtims() {
    if (!session || !receipt) return;
    setEtimsBusy(true);
    setEtimsMsg(null);
    try {
      await apiPost(
        "/etims/kra-app/requests",
        { saleClientId: receipt.clientId, buyerPin: etimsPin || undefined, buyerName: etimsName || undefined },
        session.accessToken,
      );
      setEtimsMsg("Marked. Issue it on KRA's eTIMS app from Sales > eTIMS invoices waiting in the back office.");
      setEtimsOpen(false);
    } catch (err) {
      setEtimsMsg(
        err instanceof OfflineError
          ? "Offline. Mark it later from the sale in the back office."
          : err instanceof ApiError
            ? err.message
            : "Could not mark it.",
      );
    } finally {
      setEtimsBusy(false);
    }
  }

  const [customer, setCustomer] = useState<Customer | null>(null);
  // Phones show one side at a time: the products, or the cart. Wide screens show both.
  const [pane, setPane] = useState<"products" | "cart">("products");
  const cartListRef = useRef<HTMLDivElement>(null);
  const wholesale = !!customer?.isWholesale;
  const [customerModalOpen, setCustomerModalOpen] = useState(false);
  const [customerSearch, setCustomerSearch] = useState("");
  const [customerResults, setCustomerResults] = useState<Customer[]>([]);
  const [customerBusy, setCustomerBusy] = useState(false);
  const [customerError, setCustomerError] = useState<string | null>(null);
  const [redeemPoints, setRedeemPoints] = useState("");

  const [discount, setDiscount] = useState<OutboxDiscount | null>(null);
  const [discountModalOpen, setDiscountModalOpen] = useState(false);
  const [discountType, setDiscountType] = useState<"PERCENT" | "FIXED">("PERCENT");
  const [discountValue, setDiscountValue] = useState("");
  const [discountApproverId, setDiscountApproverId] = useState("");
  const [discountPin, setDiscountPin] = useState("");
  const [discountError, setDiscountError] = useState<string | null>(null);
  const [discountBusy, setDiscountBusy] = useState(false);

  // Tender selection (Cash / M-Pesa) - Card and Split are shown but
  // disabled: no card processor is wired (payment-processor.interface.ts
  // has no CardPaymentProcessor yet), and split-tender needs a
  // multi-payment UI that's a natural follow-up, not built yet. Neither is
  // faked as working.
  const [tenderMethod, setTenderMethod] = useState<TenderMethod>("CASH");
  // Charge to room (hotel): the guests who are checked in, picked by room number.
  const [roomGuests, setRoomGuests] = useState<InHouseGuest[] | null>(null);
  const [roomBookingId, setRoomBookingId] = useState("");
  const [roomBusy, setRoomBusy] = useState(false);
  const [roomError, setRoomError] = useState<string | null>(null);
  useEffect(() => {
    if (tenderMethod !== "ROOM" || !session) return;
    setRoomGuests(null);
    apiGet<InHouseGuest[]>("/hotel/in-house", session.accessToken)
      .then(setRoomGuests)
      .catch((err) => setRoomError(err instanceof OfflineError ? "Offline - charging to a room needs a connection." : err instanceof ApiError ? err.message : "Could not load the guests."));
  }, [tenderMethod, session]);
  const [mpesaPhone, setMpesaPhone] = useState("");
  const [mpesaStatus, setMpesaStatus] = useState<MpesaStkStatus>("idle");
  const [mpesaError, setMpesaError] = useState<string | null>(null);
  const saleClientIdRef = useRef<string>(crypto.randomUUID());
  const mpesaPollTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const mpesaPollDeadline = useRef<number>(0);

  // Pharmacy-only: a controlled-substance line is rejected by POST
  // /pharmacy/sales with a 400 naming the products, not caught client-
  // side ahead of time (no bulk "which of these variants are flagged"
  // endpoint exists yet - see PharmacyProductFlagsService, only a
  // per-product lookup does). pendingClientId keeps the same idempotency
  // key across the reject-then-retry-with-prescription round trip.
  const [prescriptionModalOpen, setPrescriptionModalOpen] = useState(false);
  const [prescriptionMessage, setPrescriptionMessage] = useState("");
  const [pendingClientId, setPendingClientId] = useState<string | null>(null);
  const [prescriptionNumber, setPrescriptionNumber] = useState("");
  const [prescriberName, setPrescriberName] = useState("");
  const [issuedDate, setIssuedDate] = useState("");
  const [pharmacyBusy, setPharmacyBusy] = useState(false);
  const [pharmacyError, setPharmacyError] = useState<string | null>(null);

  // Pharmacy-only batch/expiry picking per cart line - optional
  // (SaleLineItemInputDto.batchId), and only meaningful when the org
  // actually tracks batches for a variant. Fetched lazily per variant
  // (no bulk "batches for these N variants" endpoint exists, only
  // GET /inventory/batches?variantId=) and cached so re-expanding a line
  // doesn't refetch. An expired batch isn't filtered out here - the
  // pharmacy inventory.beforeDecrement hook is the actual enforcement
  // boundary; showing it (visibly flagged) and letting the server reject
  // it is more honest than silently hiding it as if it never existed.
  const [lineBatches, setLineBatches] = useState<Map<string, string>>(new Map());
  const [batchOptions, setBatchOptions] = useState<Map<string, Batch[]>>(new Map());
  const [batchesLoading, setBatchesLoading] = useState<Set<string>>(new Set());

  const sync = useSyncEngine();

  useEffect(() => {
    void (async () => {
      const config = await getDeviceConfig();
      if (!config) {
        router.replace("/setup");
        return;
      }
      const activeSession = await getActiveSession();
      if (!activeSession) {
        router.replace("/login");
        return;
      }
      setDevice(config);
      setSession(activeSession);
      setVariants(await db.variants.toArray());
      setOrgUsers(await db.orgUsers.toArray());
      // Fresh prices whenever the till is online, so what it shows is what the server charges.
      try {
        const fresh = await fetchCatalog(activeSession.accessToken);
        await saveCatalog(fresh);
        setVariants(fresh);
      } catch {
        // offline: keep selling from the saved list
      }
    })();
  }, [router]);

  useEffect(() => {
    return () => {
      if (mpesaPollTimer.current) clearInterval(mpesaPollTimer.current);
    };
  }, []);

  const approvers = useMemo(
    () => orgUsers.filter((u) => APPROVER_ROLES.includes(u.role)),
    [orgUsers],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return variants;
    return variants.filter(
      (v) => v.productName.toLowerCase().includes(q) || v.sku.toLowerCase().includes(q) || v.barcode?.includes(q),
    );
  }, [variants, search]);

  const cartEntries: CartEntry[] = useMemo(
    () =>
      Array.from(cart.entries())
        .map(([variantId, quantity]) => {
          const variant = variants.find((v) => v.id === variantId);
          return variant ? { variant, quantity } : null;
        })
        .filter((entry): entry is CartEntry => entry !== null),
    [cart, variants],
  );
  // A newly added item shows at the bottom of the cart: scroll to it so the cashier and the customer see it.
  const cartCount = cartEntries.length;
  const lastCount = useRef(0);
  useEffect(() => {
    if (cartCount > lastCount.current) cartListRef.current?.scrollTo({ top: cartListRef.current.scrollHeight, behavior: "smooth" });
    lastCount.current = cartCount;
  }, [cartCount]);
  const saleLines = () =>
    cartEntries.map((e) => ({ variantId: e.variant.id, quantity: e.quantity, ...(e.variant.isService && fitLater.has(e.variant.id) ? { fitLater: true } : {}) }));
  const toggleFitLater = (variantId: string) =>
    setFitLater((prev) => {
      const next = new Set(prev);
      if (!next.delete(variantId)) next.add(variantId);
      return next;
    });

  const totals = useMemo(() => {
    let subtotal = 0;
    let tax = 0;
    for (const { variant, quantity } of cartEntries) {
      const lineSubtotal = unitPrice(variant, wholesale) * quantity;
      subtotal += lineSubtotal;
      tax += lineSubtotal * variant.taxRate;
    }
    const preDiscountTotal = subtotal + tax;

    let discountAmount = 0;
    if (discount) {
      discountAmount =
        discount.type === "PERCENT" ? preDiscountTotal * (discount.value / 100) : discount.value;
      discountAmount = Math.min(discountAmount, preDiscountTotal);
    }

    const points = Number(redeemPoints);
    const maxRedeemable = customer ? customer.loyaltyPoints : 0;
    const redemptionValue =
      Number.isFinite(points) && points > 0
        ? Math.min(points, maxRedeemable) * LOYALTY_REDEEM_VALUE
        : 0;

    const total = Math.max(0, preDiscountTotal - discountAmount - redemptionValue);
    return { subtotal, tax, discountAmount, redemptionValue, total };
  }, [cartEntries, discount, redeemPoints, customer, wholesale]);

  // A scanner gun is a very fast keyboard: digits then Enter. Listen for that when nobody is typing in a box and no window is open.
  const anyDialogOpen = checkoutOpen || customerModalOpen || discountModalOpen || prescriptionModalOpen || scannerOpen;
  const gunRef = useRef({ addByCode, anyDialogOpen });
  gunRef.current = { addByCode, anyDialogOpen };
  useEffect(() => {
    let buffer = "";
    let last = 0;
    function onKeyDown(e: KeyboardEvent) {
      const el = e.target as HTMLElement | null;
      const typing = el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable);
      if (typing || e.ctrlKey || e.metaKey || e.altKey || gunRef.current.anyDialogOpen) return;
      const now = Date.now();
      if (now - last > 60) buffer = "";
      last = now;
      if (e.key === "Enter") {
        const code = buffer;
        buffer = "";
        if (code.length >= 4) {
          e.preventDefault();
          gunRef.current.addByCode(code);
        }
        return;
      }
      if (e.key.length === 1) buffer += e.key;
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  function openScanner() {
    scanLockRef.current = false;
    setScanStatus(null);
    setScannerOpen(true);
  }

  function closeScanner() {
    setScannerOpen(false);
    setScanStatus(null);
  }

  // Reuses the exact same variant.barcode / variant.sku match the search box
  // uses - a scanned code is just a faster way to type the same query.
  function handleScanDetected(value: string) {
    if (scanLockRef.current) return;
    const q = value.trim().toLowerCase();
    if (!q) return;
    const match = variants.find((v) => v.barcode?.toLowerCase() === q || v.sku.toLowerCase() === q);
    if (match) {
      scanLockRef.current = true;
      addToCart(match);
      closeScanner();
      setToast(`Added: ${match.productName}`);
      setTimeout(() => setToast(null), 2000);
    } else {
      setScanStatus(`Not found · Haipatikani: ${value}`);
    }
  }

  // A scanner gun types the code and presses Enter. Whether it lands in the search box or nowhere in particular, the item goes
  // straight into the cart; a code nothing has says so instead of silently doing nothing. A typed search that narrows to ONE
  // product also adds it on Enter.
  function addByCode(raw: string, fromSearchBox = false) {
    const q = raw.trim().toLowerCase();
    if (!q) return false;
    let match = variants.find((v) => v.barcode?.toLowerCase() === q || v.sku.toLowerCase() === q);
    if (!match && fromSearchBox && filtered.length === 1) match = filtered[0];
    if (match) {
      addToCart(match);
      setSearch("");
      setToast(`Added: ${match.productName}`);
      setTimeout(() => setToast(null), 2000);
      return true;
    }
    if (!fromSearchBox || /^[0-9]{6,}$/.test(q)) {
      setToast(`No product has the barcode ${raw.trim()}`);
      setTimeout(() => setToast(null), 3000);
    }
    return false;
  }

  function addToCart(variant: CachedVariant) {
    setCart((prev) => {
      const next = new Map(prev);
      // WEIGHT items don't have a natural "+1" - default to 1 (unit of the
      // variant's own price basis, e.g. 1kg) and let the cart line's
      // decimal input be corrected to the actual weighed amount.
      next.set(variant.id, (next.get(variant.id) ?? 0) + 1);
      return next;
    });
  }

  function setQuantity(variantId: string, quantity: number) {
    setCart((prev) => {
      const next = new Map(prev);
      if (!(quantity > 0)) next.delete(variantId);
      else next.set(variantId, quantity);
      return next;
    });
    if (quantity <= 0) {
      setLineBatches((prev) => {
        if (!prev.has(variantId)) return prev;
        const next = new Map(prev);
        next.delete(variantId);
        return next;
      });
    }
  }

  async function loadBatchesFor(variantId: string) {
    if (!session || batchOptions.has(variantId) || batchesLoading.has(variantId)) return;
    setBatchesLoading((prev) => new Set(prev).add(variantId));
    try {
      const batches = await apiGet<Batch[]>(`/inventory/batches?variantId=${variantId}`, session.accessToken);
      setBatchOptions((prev) => new Map(prev).set(variantId, batches));
    } catch {
      // Leave unset - the batch selector just falls back to "no batches
      // found" rather than blocking the sale; a batch is optional.
    } finally {
      setBatchesLoading((prev) => {
        const next = new Set(prev);
        next.delete(variantId);
        return next;
      });
    }
  }

  function setLineBatch(variantId: string, batchId: string) {
    setLineBatches((prev) => {
      const next = new Map(prev);
      if (batchId) next.set(variantId, batchId);
      else next.delete(variantId);
      return next;
    });
  }

  function openCheckout() {
    saleClientIdRef.current = crypto.randomUUID();
    setTenderMethod("CASH");
    setTendered("");
    setMpesaPhone(customer?.phone ?? "");
    setMpesaStatus("idle");
    setMpesaError(null);
    setCheckoutOpen(true);
  }

  function closeCheckout() {
    if (mpesaPollTimer.current) clearInterval(mpesaPollTimer.current);
    setCheckoutOpen(false);
  }

  function buildReceipt(
    tenderMethod: TenderMethod,
    changeDue: number | null,
    mpesaReceiptNumber: string | null,
    clientId: string = saleClientIdRef.current,
  ): ReceiptData {
    return {
      clientId,
      createdAt: new Date().toISOString(),
      cashierName: session!.cashierName,
      branchName: device!.branchName,
      items: cartEntries.map(({ variant, quantity }) => ({
        name: variant.productName,
        sku: variant.sku,
        quantity,
        unitPrice: unitPrice(variant, wholesale),
        lineTotal: unitPrice(variant, wholesale) * quantity,
      })),
      subtotal: totals.subtotal,
      tax: totals.tax,
      discountAmount: totals.discountAmount,
      redemptionValue: totals.redemptionValue,
      total: totals.total,
      tenderMethod,
      changeDue,
      mpesaReceiptNumber,
    };
  }

  function resetSaleState() {
    setCart(new Map());
    setPane("products");
    setLineBatches(new Map());
    setFitLater(new Set());
    setCheckoutOpen(false);
    setTendered("");
    setCustomer(null);
    setRedeemPoints("");
    setDiscount(null);
    setTenderMethod("CASH");
    setMpesaStatus("idle");
    setMpesaError(null);
  }

  async function completeCashSale() {
    if (!device || !session || cartEntries.length === 0) return;
    const amount = Number(tendered);
    if (!Number.isFinite(amount) || amount < totals.total - 0.01) return;

    if (device.industryType === "PHARMACY") {
      await submitPharmacySale(crypto.randomUUID(), amount, undefined);
      return;
    }

    const points = Number(redeemPoints);
    const redeemAmount = customer && Number.isFinite(points) && points > 0 ? Math.min(points, customer.loyaltyPoints) : null;

    await db.outbox.add({
      clientId: saleClientIdRef.current,
      branchId: device.branchId,
      terminalId: device.terminalId,
      cashierSessionId: session.cashierSessionId,
      lineItems: saleLines(),
      paymentAmount: totals.total,
      discount,
      customerId: customer?.id ?? null,
      redeemPoints: redeemAmount,
      createdAt: new Date().toISOString(),
      status: "pending",
      lastError: null,
      serverSaleId: null,
    });

    const changeDue = Math.max(0, amount - totals.total);
    setReceipt(buildReceipt("CASH", changeDue, null));
    resetSaleState();
    setToast(`Sale queued - change due: KES ${changeDue.toFixed(2)}`);
    setTimeout(() => setToast(null), 4000);
    void sync.runSync();
  }

  // M-Pesa is inherently online-only (the STK push itself is a live round
  // trip to Daraja) - submitted directly, same as the pharmacy path, not
  // queued through the offline outbox the way a cash sale is.
  // Charge to room is online-only (the till must hear from the hotel that the guest is checked in): the sale is recorded
  // normally and the amount goes on the guest's folio, to be paid at check-out.
  async function chargeToRoom() {
    if (!device || !session || cartEntries.length === 0 || !roomBookingId) return;
    const guest = roomGuests?.find((g) => g.bookingId === roomBookingId);
    setRoomBusy(true);
    setRoomError(null);
    const points = Number(redeemPoints);
    const redeemAmount = customer && Number.isFinite(points) && points > 0 ? Math.min(points, customer.loyaltyPoints) : undefined;
    try {
      await apiPost(
        "/sales",
        {
          clientId: saleClientIdRef.current,
          branchId: device.branchId,
          terminalId: device.terminalId,
          cashierSessionId: session.cashierSessionId,
          lineItems: saleLines(),
          payments: [{ method: "ROOM_CHARGE", amount: totals.total, providerReference: `ROOM:${roomBookingId}:${saleClientIdRef.current}` }],
          discount: discount ?? undefined,
          customerId: customer?.id ?? undefined,
          redeemPoints: redeemAmount,
        },
        session.accessToken,
      );
      setReceipt(buildReceipt("ROOM", null, null));
      resetSaleState();
      setRoomBookingId("");
      setToast(`Charged to ${guest ? `room ${guest.roomNumbers.join(", ")} (${guest.guestName})` : "the room"}.`);
      setTimeout(() => setToast(null), 4000);
    } catch (err) {
      setRoomError(err instanceof OfflineError ? "Offline - charging to a room needs a connection." : err instanceof ApiError ? err.message : "Could not charge that to the room.");
    } finally {
      setRoomBusy(false);
    }
  }

  async function initiateMpesaPush() {
    if (!device || !session || cartEntries.length === 0) return;
    const phone = normalizeKenyanPhone(mpesaPhone);
    if (!phone) {
      setMpesaError("Enter a valid Safaricom number, e.g. 0712345678");
      return;
    }
    setMpesaError(null);
    setMpesaStatus("sending");
    try {
      const result = await apiPost<{ checkoutRequestId: string }>(
        "/payments/mpesa/initiate",
        { amountKes: totals.total, reference: saleClientIdRef.current, phoneNumber: phone },
        session.accessToken,
      );
      setMpesaStatus("pending");
      mpesaPollDeadline.current = Date.now() + MPESA_POLL_TIMEOUT_MS;
      mpesaPollTimer.current = setInterval(() => void pollMpesaStatus(result.checkoutRequestId), MPESA_POLL_INTERVAL_MS);
    } catch (err) {
      setMpesaStatus("failed");
      if (err instanceof OfflineError) {
        setMpesaError("Offline - M-Pesa needs a connection to send the STK push.");
      } else {
        setMpesaError(err instanceof ApiError ? err.message : "Could not start M-Pesa payment.");
      }
    }
  }

  async function pollMpesaStatus(checkoutRequestId: string) {
    if (!session) return;
    if (Date.now() > mpesaPollDeadline.current) {
      if (mpesaPollTimer.current) clearInterval(mpesaPollTimer.current);
      setMpesaStatus("failed");
      setMpesaError("No confirmation from M-Pesa yet - ask the customer to check their phone, or try again.");
      return;
    }
    try {
      const result = await apiGet<MpesaStatusResponse>(
        `/payments/mpesa/status/${checkoutRequestId}`,
        session.accessToken,
      );
      if (result.status === "SUCCESS") {
        if (mpesaPollTimer.current) clearInterval(mpesaPollTimer.current);
        setMpesaStatus("success");
        await submitMpesaSale(checkoutRequestId, result.mpesaReceiptNumber);
      } else if (result.status === "FAILED") {
        if (mpesaPollTimer.current) clearInterval(mpesaPollTimer.current);
        setMpesaStatus("failed");
        setMpesaError(result.resultDesc ?? "Payment was not completed on the customer's phone.");
      }
      // PENDING - keep polling.
    } catch {
      // Transient poll failure - keep trying until the deadline rather than
      // failing the whole payment over one dropped request.
    }
  }

  async function submitMpesaSale(checkoutRequestId: string, mpesaReceiptNumber: string | null) {
    if (!device || !session) return;
    const phone = normalizeKenyanPhone(mpesaPhone)!;
    const points = Number(redeemPoints);
    const redeemAmount = customer && Number.isFinite(points) && points > 0 ? Math.min(points, customer.loyaltyPoints) : undefined;
    try {
      await apiPost(
        "/sales",
        {
          clientId: saleClientIdRef.current,
          branchId: device.branchId,
          terminalId: device.terminalId,
          cashierSessionId: session.cashierSessionId,
          lineItems: saleLines(),
          payments: [{ method: "MPESA", amount: totals.total, phoneNumber: phone, providerReference: checkoutRequestId }],
          discount: discount ?? undefined,
          customerId: customer?.id ?? undefined,
          redeemPoints: redeemAmount,
        },
        session.accessToken,
      );
      setReceipt(buildReceipt("MPESA", null, mpesaReceiptNumber));
      resetSaleState();
      setToast("M-Pesa payment confirmed - sale complete.");
      setTimeout(() => setToast(null), 4000);
    } catch (err) {
      setMpesaStatus("failed");
      setMpesaError(
        err instanceof ApiError
          ? `Payment was confirmed by M-Pesa but the sale failed to record: ${err.message}. Do not charge the customer again - contact a supervisor.`
          : "Payment was confirmed by M-Pesa but the sale failed to record - contact a supervisor.",
      );
    }
  }

  /**
   * Pharmacy sales bypass the outbox entirely (unlike the plain retail
   * flow above) - not for the restaurant module's "needs live
   * coordination" reason, but because the controlled-substance/
   * prescription check is a gating business rule that has to run before
   * the sale completes. Queuing it offline would mean a cashier could
   * physically hand over medication before the server ever validated the
   * prescription requirement - a worse compliance risk than a delayed
   * kitchen ticket.
   */
  async function submitPharmacySale(clientId: string, amount: number, prescription: { prescriptionNumber: string; prescriberName: string; issuedDate: string } | undefined) {
    if (!device || !session) return;
    setPharmacyBusy(true);
    setPharmacyError(null);
    try {
      await apiPost(
        "/pharmacy/sales",
        {
          clientId,
          branchId: device.branchId,
          terminalId: device.terminalId,
          cashierSessionId: session.cashierSessionId,
          lineItems: cartEntries.map((e) => ({
            variantId: e.variant.id,
            quantity: e.quantity,
            batchId: lineBatches.get(e.variant.id) || undefined,
          })),
          payments: [{ method: "CASH", amount: totals.total }],
          discount: discount ?? undefined,
          customerId: customer?.id ?? undefined,
          redeemPoints:
            customer && Number.isFinite(Number(redeemPoints)) && Number(redeemPoints) > 0
              ? Math.min(Number(redeemPoints), customer.loyaltyPoints)
              : undefined,
          prescription,
        },
        session.accessToken,
      );
      setReceipt(buildReceipt("CASH", Math.max(0, amount - totals.total), null, clientId));
      resetSaleState();
      setPrescriptionModalOpen(false);
      setPendingClientId(null);
      setPrescriptionNumber("");
      setPrescriberName("");
      setIssuedDate("");
      setToast(`Sale complete - change due: KES ${Math.max(0, amount - totals.total).toFixed(2)}`);
      setTimeout(() => setToast(null), 4000);
    } catch (err) {
      if (err instanceof OfflineError) {
        setPharmacyError("Offline - a pharmacy sale needs a connection to validate against prescription rules.");
        return;
      }
      if (err instanceof ApiError && err.status === 400 && /prescription/i.test(err.message)) {
        // Keep the same clientId across the retry - resubmitting with the
        // prescription attached must resolve to the same sale, not a
        // second one, if this ever raced with a retry from elsewhere.
        setPendingClientId(clientId);
        setPrescriptionMessage(err.message);
        setPrescriptionModalOpen(true);
        return;
      }
      setPharmacyError(err instanceof ApiError ? err.message : "Sale failed.");
    } finally {
      setPharmacyBusy(false);
    }
  }

  async function submitPrescriptionAndRetry() {
    if (!pendingClientId || !prescriptionNumber.trim() || !prescriberName.trim() || !issuedDate) return;
    const amount = Number(tendered);
    await submitPharmacySale(pendingClientId, amount, {
      prescriptionNumber: prescriptionNumber.trim(),
      prescriberName: prescriberName.trim(),
      issuedDate,
    });
  }

  async function switchCashier() {
    await clearSession();
    router.replace("/login");
  }

  async function searchCustomers(q: string) {
    setCustomerSearch(q);
    if (!session) return;
    setCustomerBusy(true);
    setCustomerError(null);
    try {
      const results = await apiGet<Customer[]>(`/customers?search=${encodeURIComponent(q)}`, session.accessToken);
      setCustomerResults(results);
    } catch (err) {
      setCustomerError(err instanceof OfflineError ? "Offline - customer lookup needs a connection." : "Search failed.");
      setCustomerResults([]);
    } finally {
      setCustomerBusy(false);
    }
  }

  async function createCustomer(name: string, phone: string) {
    if (!session || !name.trim()) return;
    setCustomerBusy(true);
    setCustomerError(null);
    try {
      const created = await apiPost<Customer>("/customers", { name: name.trim(), phone: phone.trim() || undefined }, session.accessToken);
      setCustomer(created);
      setCustomerModalOpen(false);
      setCustomerSearch("");
      setCustomerResults([]);
    } catch (err) {
      setCustomerError(err instanceof ApiError ? err.message : "Could not create customer.");
    } finally {
      setCustomerBusy(false);
    }
  }

  async function applyDiscount() {
    const value = Number(discountValue);
    if (!session || !Number.isFinite(value) || value <= 0 || !discountApproverId) return;
    setDiscountBusy(true);
    setDiscountError(null);
    try {
      setDiscount(await approveDiscount(session, { type: discountType, value, approvedById: discountApproverId }, discountPin));
      setDiscountModalOpen(false);
      setDiscountValue("");
      setDiscountApproverId("");
      setDiscountPin("");
    } catch (err) {
      setDiscountError(err instanceof Error ? err.message : "Could not approve the discount.");
    } finally {
      setDiscountBusy(false);
    }
  }

  if (!device || !session) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-secondary-900 text-secondary-100">
        <p>Loading...</p>
      </div>
    );
  }

  const isPharmacy = device.industryType === "PHARMACY";

  return (
    <div className="flex h-screen flex-col bg-secondary-900 text-secondary-100">
      <header className="flex items-center justify-between gap-3 border-b border-secondary-800 p-3">
        <div className="shrink-0">
          <p className="font-semibold">{session.cashierName}</p>
          <p className="text-xs text-secondary-400">
            {sync.isSyncing ? "Syncing..." : sync.pendingCount > 0 ? `${sync.pendingCount} sale(s) pending sync` : "All synced"}
          </p>
        </div>
        <div className="flex items-center gap-2 overflow-x-auto">
          {(device.industryType === "RESTAURANT" || device.industryType === "HOTEL") && (
            <>
              <button onClick={() => router.push("/tables")} className="min-h-touch shrink-0 whitespace-nowrap rounded-md bg-secondary-800 px-3 py-2 text-sm hover:bg-secondary-700">
                Tables
              </button>
              <button onClick={() => router.push("/kds")} className="min-h-touch shrink-0 whitespace-nowrap rounded-md bg-secondary-800 px-3 py-2 text-sm hover:bg-secondary-700">
                Kitchen
              </button>
            </>
          )}
          {device.industryType === "SALON" && (
            <button onClick={() => router.push("/salon")} className="min-h-touch shrink-0 whitespace-nowrap rounded-md bg-secondary-800 px-3 py-2 text-sm hover:bg-secondary-700">
              Bookings
            </button>
          )}
          <button onClick={() => router.push("/returns")} className="min-h-touch shrink-0 whitespace-nowrap rounded-md bg-secondary-800 px-3 py-2 text-sm hover:bg-secondary-700">
            Returns
          </button>
          <button onClick={() => router.push("/shift")} className="min-h-touch shrink-0 whitespace-nowrap rounded-md bg-secondary-800 px-3 py-2 text-sm hover:bg-secondary-700">
            End shift
          </button>
          <button onClick={switchCashier} className="min-h-touch shrink-0 whitespace-nowrap rounded-md bg-secondary-800 px-3 py-2 text-sm hover:bg-secondary-700">
            Switch cashier
          </button>
        </div>
      </header>

      {toast && <div className="bg-success-700 p-2 text-center text-sm">{toast}</div>}

      <div className="flex flex-1 overflow-hidden">
        <div className={`${pane === "cart" ? "hidden lg:flex" : "flex"} min-w-0 flex-1 flex-col overflow-hidden p-3`}>
          <div className="mb-3 flex gap-2">
            <input
              className="flex-1 rounded-md border border-secondary-700 bg-secondary-800 p-2.5 text-secondary-100 placeholder:text-secondary-500"
              placeholder="Search product, code, or scan barcode... · Tafuta bidhaa"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addByCode(search, true);
                }
              }}
            />
            <button
              onClick={openScanner}
              aria-label="Scan barcode"
              title="Scan · Skani"
              className="flex min-h-touch min-w-touch items-center justify-center rounded-md bg-secondary-800 px-3 text-secondary-200 hover:bg-secondary-700"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 8V5a1 1 0 011-1h3M20 8V5a1 1 0 00-1-1h-3M4 16v3a1 1 0 001 1h3M20 16v3a1 1 0 01-1 1h-3M7 9v6M11 9v6M14 9v6M17 9v6" />
              </svg>
            </button>
          </div>
          <div className="grid flex-1 auto-rows-min grid-cols-2 gap-3 overflow-y-auto sm:grid-cols-3 xl:grid-cols-4">
            {filtered.map((variant) => (
              <button
                key={variant.id}
                onClick={() => addToCart(variant)}
                className="flex min-h-touch flex-col items-start rounded-lg bg-secondary-800 p-3 text-left transition-colors hover:bg-secondary-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
              >
                <span className="line-clamp-2 font-medium">{variant.productName}</span>
                <span className="text-xs text-secondary-400">{variant.sku}</span>
                <span className="mt-1 font-mono text-lg font-bold text-[#d4af37]">KES {unitPrice(variant, wholesale).toFixed(2)}</span>
              </button>
            ))}
            {filtered.length === 0 && variants.length > 0 && (
              <p className="col-span-full text-center text-secondary-400">No matching products.</p>
            )}
            {variants.length === 0 && (
              <p className="col-span-full text-center text-secondary-400">
                No products cached yet - run terminal setup while online first.
              </p>
            )}
          </div>
          <button
            onClick={() => setPane("cart")}
            className="mt-3 flex min-h-touch items-center justify-between rounded-lg bg-[#d4af37] px-4 py-3 text-left font-semibold text-[#0f1f45] lg:hidden"
          >
            <span>
              Cart · {cartEntries.length} {cartEntries.length === 1 ? "item" : "items"}
            </span>
            <span className="font-mono text-lg">KES {totals.total.toFixed(2)} →</span>
          </button>
        </div>

        <div className={`${pane === "products" ? "hidden lg:flex" : "flex"} w-full flex-col p-3 lg:w-[44%] lg:max-w-2xl lg:border-l lg:border-secondary-800 lg:p-4`}>
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-semibold lg:text-2xl">Cart · Rukwama</h2>
            <button onClick={() => setPane("products")} className="min-h-touch rounded-md bg-secondary-800 px-3 py-2 text-sm hover:bg-secondary-700 lg:hidden">
              ← Add items
            </button>
          </div>

          <div className="mt-2 grid grid-cols-2 gap-2">
            {customer ? (
              <div className="flex items-center justify-between rounded-md bg-secondary-800 p-2 text-sm">
                <div>
                  <p className="font-medium">{customer.name}</p>
                  <p className="text-xs text-secondary-400">{customer.loyaltyPoints} pts{wholesale ? " · Wholesale prices" : ""}</p>
                </div>
                <button onClick={() => { setCustomer(null); setRedeemPoints(""); }} className="min-h-touch px-2 text-xs text-error-500">
                  Remove
                </button>
              </div>
            ) : (
              <button
                onClick={() => setCustomerModalOpen(true)}
                className="min-h-touch w-full rounded-md border border-dashed border-secondary-700 p-2 text-sm text-secondary-400 hover:border-secondary-500"
              >
                + Attach customer
              </button>
            )}

            {customer && customer.loyaltyPoints > 0 && (
              <input
                type="number"
                min={0}
                max={customer.loyaltyPoints}
                placeholder={`Redeem points (max ${customer.loyaltyPoints})`}
                value={redeemPoints}
                onChange={(e) => setRedeemPoints(e.target.value)}
                className="col-span-2 w-full rounded-md border border-secondary-700 bg-secondary-800 p-2 text-sm text-secondary-100"
              />
            )}

            {discount ? (
              <div className="flex items-center justify-between rounded-md bg-secondary-800 p-2 text-sm">
                <span>
                  Discount: {discount.type === "PERCENT" ? `${discount.value}%` : `KES ${discount.value.toFixed(2)}`}
                </span>
                <button onClick={() => setDiscount(null)} className="min-h-touch px-2 text-xs text-error-500">
                  Remove
                </button>
              </div>
            ) : (
              <button
                onClick={() => setDiscountModalOpen(true)}
                disabled={approvers.length === 0}
                className="min-h-touch w-full rounded-md border border-dashed border-secondary-700 p-2 text-sm text-secondary-400 hover:border-secondary-500 disabled:opacity-40"
              >
                + Apply discount
              </button>
            )}
          </div>

          <div ref={cartListRef} className="mt-2 flex-1 space-y-2 overflow-y-auto">
            {cartEntries.map(({ variant, quantity }) => (
              <div key={variant.id} className="rounded-lg bg-secondary-800 p-3">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  <p className="min-w-0 basis-full text-base font-semibold lg:flex-1 lg:basis-auto lg:text-xl">
                    {variant.productName}
                    <span className="block font-mono text-sm font-normal text-secondary-400">{quantity} × KES {unitPrice(variant, wholesale).toFixed(2)}</span>
                  </p>
                  {variant.quantityMode === "WEIGHT" ? (
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min={0.001}
                        step="0.001"
                        value={quantity}
                        onChange={(e) => setQuantity(variant.id, Number(e.target.value))}
                        className="w-20 rounded bg-secondary-700 p-1 text-center"
                      />
                      <span className="text-xs text-secondary-400">wt</span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2">
                      <button onClick={() => setQuantity(variant.id, quantity - 1)} aria-label={`One less ${variant.productName}`} className="h-10 w-10 rounded-md bg-secondary-700 text-lg hover:bg-secondary-600">
                        -
                      </button>
                      <span className="w-10 text-center text-lg font-semibold lg:text-xl">{quantity}</span>
                      <button onClick={() => setQuantity(variant.id, quantity + 1)} aria-label={`One more ${variant.productName}`} className="h-10 w-10 rounded-md bg-secondary-700 text-lg hover:bg-secondary-600">
                        +
                      </button>
                    </div>
                  )}
                  <span className="ml-auto shrink-0 font-mono text-lg font-bold lg:text-2xl">KES {(unitPrice(variant, wholesale) * quantity).toFixed(2)}</span>
                </div>
                {variant.isService && (
                  <label className="mt-2 flex min-h-touch items-center gap-2 text-xs text-secondary-300">
                    <input type="checkbox" checked={fitLater.has(variant.id)} onChange={() => toggleFitLater(variant.id)} className="h-4 w-4" />
                    Fit later (do the work another day)
                  </label>
                )}
                {isPharmacy && (
                  <select
                    value={lineBatches.get(variant.id) ?? ""}
                    onFocus={() => void loadBatchesFor(variant.id)}
                    onChange={(e) => setLineBatch(variant.id, e.target.value)}
                    className="mt-2 w-full rounded-md border border-secondary-700 bg-secondary-900 p-1.5 text-xs"
                  >
                    <option value="">No batch selected</option>
                    {(batchOptions.get(variant.id) ?? []).map((b) => {
                      const expired = b.expiryDate ? new Date(b.expiryDate) < new Date() : false;
                      return (
                        <option key={b.id} value={b.id}>
                          {b.batchNumber}
                          {b.expiryDate ? ` - exp ${new Date(b.expiryDate).toLocaleDateString()}` : ""}
                          {expired ? " (EXPIRED)" : ""}
                        </option>
                      );
                    })}
                    {batchesLoading.has(variant.id) && <option disabled>Loading...</option>}
                  </select>
                )}
              </div>
            ))}
            {cartEntries.length === 0 && <p className="text-sm text-secondary-500">Cart is empty · Rukwama iko wazi.</p>}
          </div>

          <div className="mt-3 space-y-1 border-t border-secondary-700 pt-3 text-sm lg:text-base">
            <div className="flex justify-between text-secondary-400">
              <span>Subtotal</span>
              <span>KES {totals.subtotal.toFixed(2)}</span>
            </div>
            <div className="flex justify-between text-secondary-400">
              <span>Tax (VAT)</span>
              <span>KES {totals.tax.toFixed(2)}</span>
            </div>
            {totals.discountAmount > 0 && (
              <div className="flex justify-between text-warning-500">
                <span>Discount</span>
                <span>-KES {totals.discountAmount.toFixed(2)}</span>
              </div>
            )}
            {totals.redemptionValue > 0 && (
              <div className="flex justify-between text-warning-500">
                <span>Points redeemed</span>
                <span>-KES {totals.redemptionValue.toFixed(2)}</span>
              </div>
            )}
            <div className="flex items-baseline justify-between text-pos-total">
              <span className="text-lg font-bold lg:text-2xl">Total</span>
              <span>KES {totals.total.toFixed(2)}</span>
            </div>
          </div>

          <Button
            onClick={openCheckout}
            disabled={cartEntries.length === 0}
            variant="primary"
            size="touch"
            className="mt-3 w-full !bg-[#d4af37] text-lg !text-[#0f1f45] hover:!bg-[#c9a332] disabled:opacity-40"
          >
            Charge · Lipa
          </Button>
        </div>
      </div>

      {scannerOpen && (
        <BarcodeScanner onDetected={handleScanDetected} onClose={closeScanner} statusMessage={scanStatus} />
      )}

      {checkoutOpen && (
        <div className="fixed inset-0 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-sm rounded-xl bg-secondary-800 p-6">
            {isPharmacy ? (
              <>
                <h2 className="text-xl font-bold">Cash payment</h2>
                <p className="mt-1 text-secondary-400">Total due: KES {totals.total.toFixed(2)}</p>
                <input
                  type="number"
                  autoFocus
                  className="mt-4 w-full rounded-md border border-secondary-600 bg-secondary-900 p-3 text-lg"
                  placeholder="Amount tendered"
                  value={tendered}
                  onChange={(e) => setTendered(e.target.value)}
                />
                {Number(tendered) >= totals.total && (
                  <p className="mt-2 text-success-500">Change due: KES {(Number(tendered) - totals.total).toFixed(2)}</p>
                )}
                {pharmacyError && <p className="mt-2 text-sm text-error-500">{pharmacyError}</p>}
                <div className="mt-4 flex gap-3">
                  <Button onClick={closeCheckout} variant="secondary" size="touch" className="flex-1">
                    Cancel
                  </Button>
                  <Button
                    onClick={completeCashSale}
                    disabled={pharmacyBusy || !Number.isFinite(Number(tendered)) || Number(tendered) < totals.total - 0.01}
                    variant="primary"
                    size="touch"
                    className="flex-1"
                  >
                    {pharmacyBusy ? "..." : "Confirm"}
                  </Button>
                </div>
              </>
            ) : (
              <>
                <h2 className="text-xl font-bold">Payment · Malipo</h2>
                <p className="mt-1 text-secondary-400">Total due: KES {totals.total.toFixed(2)}</p>

                <div className="mt-4 grid grid-cols-2 gap-2">
                  <button
                    onClick={() => setTenderMethod("CASH")}
                    className={`min-h-touch rounded-lg border p-3 text-sm font-medium transition-colors ${
                      tenderMethod === "CASH" ? "border-primary-500 bg-primary-600/20 text-primary-300" : "border-secondary-600 bg-secondary-900 text-secondary-300 hover:bg-secondary-700"
                    }`}
                  >
                    Cash
                  </button>
                  <button
                    onClick={() => setTenderMethod("MPESA")}
                    className={`min-h-touch rounded-lg border p-3 text-sm font-medium transition-colors ${
                      tenderMethod === "MPESA" ? "border-accent-500 bg-accent-700/20 text-accent-500" : "border-secondary-600 bg-secondary-900 text-secondary-300 hover:bg-secondary-700"
                    }`}
                  >
                    M-Pesa
                  </button>
                  {(device?.industryType === "HOTEL" || device?.industryType === "RESTAURANT") && (
                    <button
                      onClick={() => setTenderMethod("ROOM")}
                      className={`min-h-touch rounded-lg border p-3 text-sm font-medium transition-colors ${
                        tenderMethod === "ROOM" ? "border-primary-500 bg-primary-600/20 text-primary-300" : "border-secondary-600 bg-secondary-900 text-secondary-300 hover:bg-secondary-700"
                      }`}
                    >
                      Charge to room
                    </button>
                  )}
                  <button
                    disabled
                    title="Card processor not yet configured for this org"
                    className="min-h-touch rounded-lg border border-secondary-700 bg-secondary-900 p-3 text-sm font-medium text-secondary-600 opacity-50"
                  >
                    Card <Badge variant="neutral" className="ml-1">Soon</Badge>
                  </button>
                  <button
                    disabled
                    title="Split payment not yet available"
                    className="min-h-touch rounded-lg border border-secondary-700 bg-secondary-900 p-3 text-sm font-medium text-secondary-600 opacity-50"
                  >
                    Split <Badge variant="neutral" className="ml-1">Soon</Badge>
                  </button>
                </div>

                {tenderMethod === "CASH" && (
                  <>
                    <input
                      type="number"
                      autoFocus
                      className="mt-4 w-full rounded-md border border-secondary-600 bg-secondary-900 p-3 text-lg"
                      placeholder="Amount tendered"
                      value={tendered}
                      onChange={(e) => setTendered(e.target.value)}
                    />
                    {Number(tendered) >= totals.total && (
                      <p className="mt-2 text-success-500">Change due: KES {(Number(tendered) - totals.total).toFixed(2)}</p>
                    )}
                    <div className="mt-4 flex gap-3">
                      <Button onClick={closeCheckout} variant="secondary" size="touch" className="flex-1">
                        Cancel
                      </Button>
                      <Button
                        onClick={completeCashSale}
                        disabled={!Number.isFinite(Number(tendered)) || Number(tendered) < totals.total - 0.01}
                        variant="primary"
                        size="touch"
                        className="flex-1"
                      >
                        Confirm
                      </Button>
                    </div>
                  </>
                )}

                {tenderMethod === "ROOM" && (
                  <div className="mt-4 space-y-3">
                    {roomGuests === null && !roomError && <p className="text-sm text-secondary-400">Loading the guests...</p>}
                    {roomGuests && roomGuests.length === 0 && <p className="text-sm text-secondary-400">Nobody is checked in right now.</p>}
                    {roomGuests && roomGuests.length > 0 && (
                      <select className="w-full rounded-md border border-secondary-600 bg-secondary-900 p-3" value={roomBookingId} onChange={(e) => setRoomBookingId(e.target.value)}>
                        <option value="">Choose the room...</option>
                        {roomGuests.map((g) => (
                          <option key={g.bookingId} value={g.bookingId}>
                            Room {g.roomNumbers.join(", ")} - {g.guestName}
                          </option>
                        ))}
                      </select>
                    )}
                    {roomError && <p className="text-sm text-error-500">{roomError}</p>}
                    <p className="text-xs text-secondary-400">The sale is recorded now and the amount goes on the guest&apos;s bill, to be paid when they check out.</p>
                    <div className="flex gap-3">
                      <Button onClick={closeCheckout} variant="secondary" size="touch" className="flex-1">
                        Cancel
                      </Button>
                      <Button onClick={chargeToRoom} disabled={roomBusy || !roomBookingId} className="flex-1" size="touch">
                        {roomBusy ? "Charging..." : `Charge KES ${totals.total.toFixed(2)} to the room`}
                      </Button>
                    </div>
                  </div>
                )}

                {tenderMethod === "MPESA" && (
                  <div className="mt-4">
                    {(mpesaStatus === "idle" || mpesaStatus === "sending") && (
                      <>
                        <label className="mb-1.5 block text-sm text-secondary-400">Customer M-Pesa number</label>
                        <input
                          type="tel"
                          autoFocus
                          placeholder="07XX XXX XXX"
                          className="w-full rounded-md border border-secondary-600 bg-secondary-900 p-3 text-lg"
                          value={mpesaPhone}
                          onChange={(e) => setMpesaPhone(e.target.value)}
                        />
                        {mpesaError && <p className="mt-2 text-sm text-error-500">{mpesaError}</p>}
                        <div className="mt-4 flex gap-3">
                          <Button onClick={closeCheckout} variant="secondary" size="touch" className="flex-1">
                            Cancel
                          </Button>
                          <Button
                            onClick={initiateMpesaPush}
                            disabled={mpesaStatus === "sending"}
                            variant="mpesa"
                            className="flex-1"
                            size="touch"
                          >
                            {mpesaStatus === "sending" ? "Sending..." : "Send STK push"}
                          </Button>
                        </div>
                      </>
                    )}

                    {mpesaStatus === "pending" && (
                      <div className="flex flex-col items-center py-4 text-center">
                        <div className="h-10 w-10 animate-spin rounded-full border-4 border-accent-700 border-t-accent-400" />
                        <p className="mt-4 font-medium text-accent-400">Waiting for customer to approve on their phone…</p>
                        <p className="mt-1 text-sm text-secondary-400">Ask them to check the M-Pesa prompt on {mpesaPhone}</p>
                        <button
                          onClick={closeCheckout}
                          className="mt-4 min-h-touch text-sm text-secondary-400 underline"
                        >
                          Cancel and pick another tender
                        </button>
                      </div>
                    )}

                    {mpesaStatus === "success" && (
                      <div className="flex flex-col items-center py-4 text-center">
                        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-success-600 text-2xl">✓</div>
                        <p className="mt-4 font-medium text-success-500">Payment confirmed - recording sale…</p>
                      </div>
                    )}

                    {mpesaStatus === "failed" && (
                      <div className="text-center">
                        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-error-700/30 text-2xl text-error-500">!</div>
                        <p className="mt-3 text-sm text-error-500">{mpesaError ?? "Payment was not completed."}</p>
                        <div className="mt-4 flex gap-3">
                          <Button onClick={closeCheckout} variant="secondary" size="touch" className="flex-1">
                            Cancel
                          </Button>
                          <Button
                            onClick={() => {
                              setMpesaStatus("idle");
                              setMpesaError(null);
                            }}
                            variant="mpesa"
                            className="flex-1"
                            size="touch"
                          >
                            Try again
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {prescriptionModalOpen && (
        <div className="fixed inset-0 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-sm rounded-xl bg-secondary-800 p-6">
            <h2 className="text-xl font-bold">Prescription required</h2>
            <p className="mt-1 text-sm text-warning-500">{prescriptionMessage}</p>
            <input
              className="mt-4 w-full rounded-md border border-secondary-600 bg-secondary-900 p-3"
              placeholder="Prescription number"
              value={prescriptionNumber}
              onChange={(e) => setPrescriptionNumber(e.target.value)}
            />
            <input
              className="mt-3 w-full rounded-md border border-secondary-600 bg-secondary-900 p-3"
              placeholder="Prescriber name"
              value={prescriberName}
              onChange={(e) => setPrescriberName(e.target.value)}
            />
            <input
              type="date"
              className="mt-3 w-full rounded-md border border-secondary-600 bg-secondary-900 p-3"
              value={issuedDate}
              onChange={(e) => setIssuedDate(e.target.value)}
            />
            {pharmacyError && <p className="mt-2 text-sm text-error-500">{pharmacyError}</p>}
            <div className="mt-4 flex gap-3">
              <Button
                onClick={() => {
                  setPrescriptionModalOpen(false);
                  setPendingClientId(null);
                  setPharmacyError(null);
                }}
                variant="secondary"
                size="touch"
                className="flex-1"
              >
                Cancel sale
              </Button>
              <Button
                onClick={() => void submitPrescriptionAndRetry()}
                disabled={pharmacyBusy || !prescriptionNumber.trim() || !prescriberName.trim() || !issuedDate}
                variant="primary"
                size="touch"
                className="flex-1"
              >
                {pharmacyBusy ? "..." : "Submit"}
              </Button>
            </div>
          </div>
        </div>
      )}

      {customerModalOpen && (
        <div className="fixed inset-0 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-sm rounded-xl bg-secondary-800 p-6">
            <h2 className="text-xl font-bold">Attach customer</h2>
            <input
              autoFocus
              className="mt-4 w-full rounded-md border border-secondary-600 bg-secondary-900 p-3"
              placeholder="Search name or phone..."
              value={customerSearch}
              onChange={(e) => void searchCustomers(e.target.value)}
            />
            {customerError && <p className="mt-2 text-sm text-error-500">{customerError}</p>}
            <div className="mt-3 max-h-48 space-y-1 overflow-y-auto">
              {customerResults.map((c) => (
                <button
                  key={c.id}
                  onClick={() => {
                    setCustomer(c);
                    setCustomerModalOpen(false);
                    setCustomerSearch("");
                    setCustomerResults([]);
                  }}
                  className="flex w-full items-center justify-between rounded-md bg-secondary-900 p-2 text-left hover:bg-secondary-700"
                >
                  <span>{c.name}</span>
                  <span className="text-xs text-secondary-400">{c.phone ?? "no phone"} · {c.loyaltyPoints} pts</span>
                </button>
              ))}
              {customerBusy && <p className="text-sm text-secondary-400">Searching...</p>}
            </div>
            {customerSearch.trim().length > 0 && customerResults.length === 0 && !customerBusy && (
              <button
                onClick={() => void createCustomer(customerSearch, "")}
                className="mt-3 w-full min-h-touch rounded-md bg-primary-600 p-2 text-sm font-semibold hover:bg-primary-700"
              >
                + New customer &quot;{customerSearch.trim()}&quot;
              </button>
            )}
            <Button
              onClick={() => {
                setCustomerModalOpen(false);
                setCustomerSearch("");
                setCustomerResults([]);
                setCustomerError(null);
              }}
              variant="secondary"
              size="touch"
              className="mt-4 w-full"
            >
              Close
            </Button>
          </div>
        </div>
      )}

      {discountModalOpen && (
        <div className="fixed inset-0 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-sm rounded-xl bg-secondary-800 p-6">
            <h2 className="text-xl font-bold">Apply discount</h2>
            <div className="mt-4 flex gap-2">
              <button
                onClick={() => setDiscountType("PERCENT")}
                className={`min-h-touch flex-1 rounded-md p-2 ${discountType === "PERCENT" ? "bg-primary-600" : "bg-secondary-700"}`}
              >
                Percent
              </button>
              <button
                onClick={() => setDiscountType("FIXED")}
                className={`min-h-touch flex-1 rounded-md p-2 ${discountType === "FIXED" ? "bg-primary-600" : "bg-secondary-700"}`}
              >
                Fixed (KES)
              </button>
            </div>
            <input
              type="number"
              className="mt-3 w-full rounded-md border border-secondary-600 bg-secondary-900 p-3"
              placeholder={discountType === "PERCENT" ? "e.g. 10" : "e.g. 200"}
              value={discountValue}
              onChange={(e) => setDiscountValue(e.target.value)}
            />
            <p className="mt-4 text-sm text-secondary-400">Approved by (supervisor+):</p>
            <div className="mt-2 max-h-40 space-y-1 overflow-y-auto">
              {approvers.map((a) => (
                <button
                  key={a.id}
                  onClick={() => {
                    setDiscountApproverId(a.id);
                    setDiscountPin("");
                    setDiscountError(null);
                  }}
                  className={`min-h-touch w-full rounded-md p-2 text-left ${discountApproverId === a.id ? "bg-primary-600" : "bg-secondary-900 hover:bg-secondary-700"}`}
                >
                  {a.fullName} <span className="text-xs text-secondary-400">({a.role})</span>
                </button>
              ))}
            </div>
            <div className="mt-4 flex gap-3">
              <Button
                onClick={() => {
                  setDiscountModalOpen(false);
            {discountApproverId && discountApproverId !== session?.orgUserId && (
              <input
                type="password"
                inputMode="numeric"
                autoComplete="off"
                maxLength={8}
                placeholder="Supervisor's PIN"
                className="mt-3 w-full rounded-md border border-secondary-600 bg-secondary-900 p-3 text-center tracking-widest"
                value={discountPin}
                onChange={(e) => setDiscountPin(e.target.value.replace(/\D/g, ""))}
              />
            )}
            {discountError && <p className="mt-2 text-sm text-red-400">{discountError}</p>}
                  setDiscountValue("");
                  setDiscountApproverId("");
                }}
                variant="secondary"
                size="touch"
                className="flex-1"
              >
                Cancel
              </Button>
              <Button
                onClick={applyDiscount}
                disabled={discountBusy || !Number.isFinite(Number(discountValue)) || Number(discountValue) <= 0 || !discountApproverId || (discountApproverId !== session?.orgUserId && discountPin.length < 4)}
                variant="primary"
                size="touch"
                className="flex-1"
              >
                Apply
              </Button>
            </div>
          </div>
        </div>
      )}

      {receipt && (
        <div className="fixed inset-0 flex items-center justify-center bg-black/70 p-4">
          <div className="max-h-[90vh] w-full max-w-sm overflow-y-auto rounded-xl bg-white p-6 text-secondary-900 print:max-h-none print:overflow-visible">
            <div className="text-center">
              <p className="font-bold">{receipt.branchName}</p>
              <p className="text-xs text-secondary-500">Zaroda POS</p>
              <p className="mt-2 text-xs text-secondary-500">{new Date(receipt.createdAt).toLocaleString()}</p>
              <p className="text-xs text-secondary-500">Cashier: {receipt.cashierName}</p>
              <p className="mt-1 font-mono text-[11px] text-secondary-400">Ref: {receipt.clientId}</p>
            </div>

            <div className="my-3 border-t border-dashed border-secondary-300" />

            <table className="w-full text-xs">
              <tbody>
                {receipt.items.map((item, i) => (
                  <tr key={i}>
                    <td className="py-1 align-top">
                      <p>{item.name}</p>
                      <p className="text-secondary-400">{item.quantity} × KES {item.unitPrice.toFixed(2)}</p>
                    </td>
                    <td className="py-1 text-right align-top font-mono">KES {item.lineTotal.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="my-3 border-t border-dashed border-secondary-300" />

            <dl className="space-y-1 text-sm">
              <div className="flex justify-between"><dt className="text-secondary-500">Subtotal</dt><dd>KES {receipt.subtotal.toFixed(2)}</dd></div>
              <div className="flex justify-between"><dt className="text-secondary-500">VAT</dt><dd>KES {receipt.tax.toFixed(2)}</dd></div>
              {receipt.discountAmount > 0 && (
                <div className="flex justify-between text-warning-600"><dt>Discount</dt><dd>-KES {receipt.discountAmount.toFixed(2)}</dd></div>
              )}
              {receipt.redemptionValue > 0 && (
                <div className="flex justify-between text-warning-600"><dt>Points redeemed</dt><dd>-KES {receipt.redemptionValue.toFixed(2)}</dd></div>
              )}
              <div className="flex justify-between border-t border-secondary-200 pt-1.5 text-base font-bold"><dt>Total</dt><dd>KES {receipt.total.toFixed(2)}</dd></div>
              <div className="flex justify-between text-secondary-500">
                <dt>Paid via</dt>
                <dd>{receipt.tenderMethod === "MPESA" ? "M-Pesa" : receipt.tenderMethod === "ROOM" ? "Charged to room" : "Cash"}</dd>
              </div>
              {receipt.changeDue !== null && (
                <div className="flex justify-between text-secondary-500"><dt>Change</dt><dd>KES {receipt.changeDue.toFixed(2)}</dd></div>
              )}
              {receipt.mpesaReceiptNumber && (
                <div className="flex justify-between text-secondary-500"><dt>M-Pesa receipt</dt><dd className="font-mono">{receipt.mpesaReceiptNumber}</dd></div>
              )}
            </dl>

            <div className="my-3 border-t border-dashed border-secondary-300" />

            <PoweredByFootnote className="mt-3 pt-2" />

            {kraAppOn && (
              <div className="mt-4 space-y-2 rounded-md border border-secondary-200 p-3 text-sm print:hidden">
                {!etimsOpen ? (
                  <button onClick={() => setEtimsOpen(true)} className="w-full rounded-md border border-secondary-300 px-3 py-2 font-semibold">
                    Customer wants an eTIMS invoice
                  </button>
                ) : (
                  <>
                    <input value={etimsPin} onChange={(e) => setEtimsPin(e.target.value.toUpperCase().replace(/\s/g, ""))} placeholder="Customer's KRA PIN (e.g. P051234567X)" className="w-full rounded-md border border-secondary-300 p-2 font-mono" />
                    <input value={etimsName} onChange={(e) => setEtimsName(e.target.value)} placeholder="Customer or business name" className="w-full rounded-md border border-secondary-300 p-2" />
                    <Button onClick={() => void askForEtims()} disabled={etimsBusy} variant="primary" size="touch" className="w-full">
                      {etimsBusy ? "Saving..." : "Mark for eTIMS invoice"}
                    </Button>
                  </>
                )}
                {etimsMsg && <p className="text-xs text-secondary-500">{etimsMsg}</p>}
              </div>
            )}

            <div className="mt-5 flex gap-3 print:hidden">
              <Button onClick={() => setReceipt(null)} variant="secondary" size="touch" className="flex-1">
                New sale
              </Button>
              <Button onClick={() => window.print()} variant="primary" size="touch" className="flex-1">
                Print
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
