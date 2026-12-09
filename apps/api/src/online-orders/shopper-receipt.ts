import { OnlineOrderStatus } from '@prisma/client';
import { TenantTx } from '../common/prisma/tenant-scoped-prisma.service';
import { parseKraDateTime, qrText } from '../etims/etims-receipt.util';

type SignedDoc = { saleDone: boolean; rcptSign: string | null; intrlData: string | null; curRcptNo: number | null; sdcDateTime: string | null };

/** The KRA part of a shopper's receipt, once KRA has signed the sale; null before then (the specification forbids showing one earlier). */
export function signedKra(doc: SignedDoc | null | undefined, scuId: string | null | undefined) {
  if (!doc?.saleDone || !doc.rcptSign || !doc.intrlData || !doc.curRcptNo || !scuId) return null;
  const when = parseKraDateTime(doc.sdcDateTime);
  return {
    cuInvoiceNo: `${scuId}/${doc.curRcptNo}`,
    signedAt: when ? `${when.date} ${when.time}` : null,
    qr: when ? qrText({ when, scuId, receiptNo: doc.curRcptNo, internalData: doc.intrlData, signature: doc.rcptSign }) : null,
  };
}

/** A receipt is for money taken: never for an order that was not paid. */
export const hasReceipt = (order: { paidAt: Date | null; status: OnlineOrderStatus }) =>
  order.paidAt !== null && order.status !== OnlineOrderStatus.PENDING_PAYMENT && order.status !== OnlineOrderStatus.EXPIRED;

/** What the order itself does not carry: who sold it (name, phone, KRA PIN, where) and KRA's signature. Read in the shop's own tenant. */
export async function receiptExtras(tx: TenantTx, order: { organizationId: string; branchId: string; saleId: string | null; kraInvoiceNo: string | null }) {
  const [org, store, branch, doc, device] = await Promise.all([
    tx.organization.findUnique({ where: { id: order.organizationId }, select: { name: true, phone: true, address: true, kraPin: true } }),
    tx.onlineStore.findUnique({ where: { organizationId: order.organizationId }, select: { contactPhone: true, locationArea: true } }),
    tx.branch.findUnique({ where: { id: order.branchId }, select: { name: true, county: true } }),
    order.saleId ? tx.etimsDocument.findFirst({ where: { saleId: order.saleId, kind: 'SALE' }, orderBy: { createdAt: 'desc' } }) : null,
    tx.etimsDevice.findUnique({ where: { branchId: order.branchId } }),
  ]);
  return {
    seller: {
      name: org?.name ?? null,
      phone: store?.contactPhone ?? org?.phone ?? null,
      kraPin: org?.kraPin ?? null,
      address: [org?.address ?? store?.locationArea, branch?.name, branch?.county].filter(Boolean).join(', ') || null,
    },
    kra: signedKra(doc, device?.sdcId) ?? (order.kraInvoiceNo ? { cuInvoiceNo: order.kraInvoiceNo, signedAt: null, qr: null } : null),
  };
}
