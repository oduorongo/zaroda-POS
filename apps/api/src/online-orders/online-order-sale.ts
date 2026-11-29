import { OnlineOrder, OnlineOrderLine, SaleStatus } from '@prisma/client';
import { TenantTx } from '../common/prisma/tenant-scoped-prisma.service';
import { getTenantStore } from '../common/tenant/tenant-context';

type OrderWithLines = OnlineOrder & { lines: OnlineOrderLine[] };

/** The built-in "device" online sales are filed under, one per branch. It is not a real till. */
export const ONLINE_TERMINAL_LABEL = 'Online shop';

/** Same order always maps to the same clientId, so recording it twice can never make two sales. */
export const onlineSaleClientId = (orderId: string) => `online-order-${orderId}`;

/**
 * Writes an accepted online order as an ordinary till sale (M-Pesa, completed) so it appears in
 * Sales, Reports and profit like any other. Stock is NOT touched here - accepting already deducted
 * it through the inventory ledger. Prices are what the shopper paid, so no tax is added on top: a taxed item's VAT is taken
 * out of that price instead (the line's price before tax + its tax = what was paid), so KRA and the books see the real VAT.
 * Returns the sale id; safe to call again for the same order.
 */
export async function recordOnlineSale(tx: TenantTx, order: OrderWithLines, actor?: { organizationId: string; orgUserId: string }): Promise<string> {
  // A table order is accepted automatically from the payment callback, where nobody is signed in: the sale is then
  // credited to the business owner instead of the member of staff who would normally press Accept.
  const { organizationId, orgUserId } = actor ?? getTenantStore();
  const clientId = onlineSaleClientId(order.id);

  const existing = await tx.sale.findUnique({ where: { clientId }, select: { id: true } });
  if (existing) return existing.id;

  let terminal = await tx.terminal.findFirst({ where: { branchId: order.branchId, deviceLabel: ONLINE_TERMINAL_LABEL } });
  if (!terminal) terminal = await tx.terminal.create({ data: { branchId: order.branchId, deviceLabel: ONLINE_TERMINAL_LABEL } });

  // The sale is credited to whoever accepted the order. Their open "online" session is reused.
  let session = await tx.cashierSession.findFirst({ where: { terminalId: terminal.id, orgUserId, pinEndedAt: null } });
  if (!session) session = await tx.cashierSession.create({ data: { terminalId: terminal.id, orgUserId } });

  const variants = await tx.productVariant.findMany({
    where: { id: { in: [...new Set(order.lines.map((l) => l.variantId))] } },
    select: { id: true, product: { select: { taxClass: { select: { rate: true, isExempt: true } } } } },
  });
  const rateOf = new Map(variants.map((v) => [v.id, v.product.taxClass && !v.product.taxClass.isExempt ? Number(v.product.taxClass.rate) : 0]));

  const total = Number(order.subtotal);
  const sale = await tx.sale.create({
    data: {
      organizationId,
      branchId: order.branchId,
      terminalId: terminal.id,
      cashierSessionId: session.id,
      cashierOrgUserId: orgUserId,
      clientId,
      status: SaleStatus.COMPLETED,
      total,
      lineItems: {
        create: order.lines.map((l) => ({
          variantId: l.variantId,
          quantity: l.quantity,
          ...splitTaxInPrice(Number(l.unitPrice), Number(l.quantity), rateOf.get(l.variantId) ?? 0),
        })),
      },
      payments: {
        create: {
          method: 'MPESA',
          amount: total,
          providerReference: order.mpesaReceiptNumber,
          settlementCurrency: 'KES',
          settlementAmount: total,
        },
      },
    },
    select: { id: true },
  });
  return sale.id;
}

/**
 * Splits a tax-inclusive price into the price before tax and the line's tax, rounded to cents so that
 * price before tax x quantity + tax is exactly what the shopper paid for the line.
 */
export function splitTaxInPrice(paidUnitPrice: number, quantity: number, rate: number): { unitPrice: number; taxAmount: number } {
  if (!(rate > 0)) return { unitPrice: paidUnitPrice, taxAmount: 0 };
  const paidCents = Math.round(paidUnitPrice * quantity * 100);
  const unitPrice = Math.round((paidUnitPrice / (1 + rate)) * 100) / 100;
  const netCents = Math.round(unitPrice * quantity * 100);
  return { unitPrice, taxAmount: (paidCents - netCents) / 100 };
}

/** An order cancelled after acceptance takes its sale back out of the books (the stock is returned separately). */
export async function voidOnlineSale(tx: TenantTx, saleId: string | null): Promise<void> {
  if (!saleId) return;
  await tx.sale.updateMany({ where: { id: saleId, status: SaleStatus.COMPLETED }, data: { status: SaleStatus.VOIDED } });
}
