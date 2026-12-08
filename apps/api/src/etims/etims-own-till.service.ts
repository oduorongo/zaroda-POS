import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import { AuditLogService } from '../common/audit/audit-log.service';
import { TenantScopedPrismaService, TenantTx } from '../common/prisma/tenant-scoped-prisma.service';
import { getTenantStore } from '../common/tenant/tenant-context';
import { dayBounds } from '../online-store/commission.util';
import { splitTaxInPrice } from '../online-orders/online-order-sale';
import { OwnTillNumbersDto } from './dto/etims-own-till.dto';
import { itemName } from './etims-items.util';
import { kraAppLetter, kraAppLines } from './etims-kra-app.util';

const CAN_CORRECT: Role[] = [Role.OWNER, Role.MANAGER];
const MAX_ROWS = 300;

/** Online orders that became a sale and still have no KRA invoice number, from when the mode was switched on. */
export const waitingWhere = (since: Date, before?: Date): Prisma.OnlineOrderWhereInput => ({
  kraInvoiceNo: null,
  sale: { status: 'COMPLETED', createdAt: { gte: since, ...(before ? { lt: before } : {}) } },
});

/**
 * For a shop whose own till system reports its sales to KRA: ZARODA sends nothing for the online shop, lists each online order
 * with what to put through the till, and keeps the KRA invoice number the till gave, so nothing is reported twice or forgotten.
 */
@Injectable()
export class EtimsOwnTillService {
  constructor(
    private readonly tenantPrisma: TenantScopedPrismaService,
    private readonly auditLog: AuditLogService,
  ) {}

  /** One Kenya day's online orders (day = YYYY-MM-DD), or with no day every order still waiting for its number. */
  async list(day?: string) {
    if (day !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(day))
      throw new BadRequestException('Give the day as YYYY-MM-DD, like 2026-12-08.');
    return this.tenantPrisma.run(async (tx) => {
      const setting = await tx.etimsSetting.findFirst();
      const on = !!setting?.ownTillOnline;
      const since = setting?.ownTillStartAt ?? null;
      let where: Prisma.OnlineOrderWhereInput;
      if (day) {
        const { start, end } = dayBounds(day);
        where = { sale: { status: 'COMPLETED', createdAt: { gte: start, lt: end } } };
      } else {
        if (!on || !since) return { on, since, waiting: 0, orders: [] };
        where = waitingWhere(since);
      }
      const [orders, waiting] = await Promise.all([
        tx.onlineOrder.findMany({
          where,
          orderBy: { sale: { createdAt: 'asc' } },
          take: MAX_ROWS,
          include: {
            sale: {
              include: {
                lineItems: { include: { variant: { include: { product: { include: { taxClass: true } } } } } },
                refunds: { select: { amount: true } },
                branch: { select: { name: true } },
              },
            },
          },
        }),
        on && since ? tx.onlineOrder.count({ where: waitingWhere(since) }) : Promise.resolve(0),
      ]);
      return { on, since, waiting, orders: orders.map(view) };
    });
  }

  /**
   * Records the KRA invoice numbers the till gave, typed one at a time or uploaded from the filled-in list. Each order is saved on
   * its own, so one wrong row does not stop the rest. Changing a number already recorded is for owners and managers only.
   */
  async record(dto: OwnTillNumbersDto) {
    const { role } = getTenantStore();
    return this.tenantPrisma.run(async (tx) => {
      const byNumber = new Map<string, string>();
      for (const e of dto.entries) byNumber.set(e.orderNumber, e.kraInvoiceNo);
      const orders = await tx.onlineOrder.findMany({
        where: { orderNumber: { in: [...byNumber.keys()] } },
        select: { id: true, orderNumber: true, kraInvoiceNo: true, sale: { select: { status: true } } },
      });
      const found = new Map(orders.map((o) => [o.orderNumber, o]));
      const name = await myName(tx);
      let saved = 0;
      let unchanged = 0;
      const problems: { orderNumber: string; reason: string }[] = [];
      for (const [orderNumber, kraInvoiceNo] of byNumber) {
        const o = found.get(orderNumber);
        if (!o) {
          problems.push({ orderNumber, reason: 'No online order has this number.' });
          continue;
        }
        if (o.sale?.status !== 'COMPLETED') {
          problems.push({ orderNumber, reason: 'This order was not accepted as a sale, so there is nothing to report.' });
          continue;
        }
        if (o.kraInvoiceNo === kraInvoiceNo) {
          unchanged++;
          continue;
        }
        if (o.kraInvoiceNo && !CAN_CORRECT.includes(role)) {
          problems.push({ orderNumber, reason: `Already recorded as ${o.kraInvoiceNo}. Ask an owner or manager to correct it.` });
          continue;
        }
        const after = { kraInvoiceNo, kraInvoiceAt: new Date(), kraInvoiceBy: name };
        await tx.onlineOrder.update({ where: { id: o.id }, data: after });
        await this.auditLog.logInTx(tx, {
          action: o.kraInvoiceNo ? 'etims.own_till.correct' : 'etims.own_till.record',
          entityType: 'OnlineOrder',
          entityId: o.id,
          before: { orderNumber, kraInvoiceNo: o.kraInvoiceNo },
          after: { orderNumber, kraInvoiceNo },
        });
        saved++;
      }
      return { saved, unchanged, problems };
    });
  }
}

async function myName(tx: TenantTx) {
  const me = await tx.orgUser.findUnique({
    where: { id: getTenantStore().orgUserId },
    select: { user: { select: { fullName: true } } },
  });
  return me?.user.fullName ?? null;
}

type OrderRow = Prisma.OnlineOrderGetPayload<{
  include: {
    sale: {
      include: {
        lineItems: { include: { variant: { include: { product: { include: { taxClass: true } } } } } };
        refunds: { select: { amount: true } };
        branch: { select: { name: true } };
      };
    };
  };
}>;

/** An order as it is put through the till: prices with VAT in them and the discount shared out, adding up to what was paid. */
function view(o: OrderRow) {
  const sale = o.sale!;
  const built = kraAppLines(
    sale.lineItems.map((l) => {
      const tc = l.variant.product.taxClass;
      const quantity = Number(l.quantity);
      let unitPrice = Number(l.unitPrice);
      let taxAmount = Number(l.taxAmount);
      // older online sales were saved without their VAT: the price already had it in
      if (taxAmount === 0 && tc && !tc.isExempt && quantity > 0)
        ({ unitPrice, taxAmount } = splitTaxInPrice(unitPrice, quantity, Number(tc.rate)));
      return {
        variantId: l.variantId,
        name: itemName(l.variant.product.name, l.variant.name),
        quantity,
        unitPrice,
        taxAmount,
        letter: kraAppLetter(tc ? { rate: Number(tc.rate), isExempt: tc.isExempt } : null),
      };
    }),
    Number(sale.total),
  );
  return {
    orderId: o.id,
    orderNumber: o.orderNumber,
    saleId: sale.id,
    soldAt: sale.createdAt,
    branchName: sale.branch.name,
    buyerName: o.buyerName,
    buyerPhone: o.buyerPhone,
    mpesaReceipt: o.mpesaReceiptNumber,
    refunded: sale.refunds.reduce((s, r) => s + Number(r.amount), 0),
    ...built,
    kraInvoiceNo: o.kraInvoiceNo,
    kraInvoiceAt: o.kraInvoiceAt,
    kraInvoiceBy: o.kraInvoiceBy,
  };
}
