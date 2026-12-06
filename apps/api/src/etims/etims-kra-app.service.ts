import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EtimsKraAppInvoice, Role } from '@prisma/client';
import { AuditLogService } from '../common/audit/audit-log.service';
import {
  TenantScopedPrismaService,
  TenantTx,
} from '../common/prisma/tenant-scoped-prisma.service';
import { getTenantStore } from '../common/tenant/tenant-context';
import {
  IssueKraAppInvoiceDto,
  RequestKraAppInvoiceDto,
} from './dto/etims-kra-app.dto';
import { itemName } from './etims-items.util';
import { kraAppLetter, kraAppLines } from './etims-kra-app.util';

const CAN_CORRECT: Role[] = [Role.OWNER, Role.MANAGER];

const view = (r: EtimsKraAppInvoice | null) =>
  r && {
    status: r.status,
    buyerPin: r.buyerPin,
    buyerName: r.buyerName,
    kraInvoiceNo: r.kraInvoiceNo,
    issuedAt: r.issuedAt,
    issuedByName: r.issuedByName,
    requestedAt: r.createdAt,
  };

/**
 * eTIMS invoices issued by hand on KRA's own eTIMS app or website, for a business still waiting for the direct link. ZARODA shows what
 * to type there and keeps the number KRA gave, so the sale carries it and no request is forgotten. Nothing is sent to KRA from here.
 */
@Injectable()
export class EtimsKraAppService {
  constructor(
    private readonly tenantPrisma: TenantScopedPrismaService,
    private readonly auditLog: AuditLogService,
  ) {}

  async status() {
    const s = await this.tenantPrisma.run((tx) => tx.etimsSetting.findFirst());
    return { on: !!s?.kraAppMode };
  }

  private find(tx: TenantTx, saleClientId: string) {
    const { organizationId } = getTenantStore();
    return tx.etimsKraAppInvoice.findUnique({
      where: { organizationId_saleClientId: { organizationId, saleClientId } },
    });
  }

  private async myName(tx: TenantTx) {
    const me = await tx.orgUser.findUnique({
      where: { id: getTenantStore().orgUserId },
      select: { user: { select: { fullName: true } } },
    });
    return me?.user.fullName ?? null;
  }

  /** Everything to type into KRA's app for one sale, and what has been recorded for it. */
  async forSale(saleId: string) {
    const { organizationId } = getTenantStore();
    return this.tenantPrisma.run(async (tx) => {
      const sale = await tx.sale.findUnique({
        where: { id: saleId },
        include: {
          lineItems: {
            include: {
              variant: { include: { product: { include: { taxClass: true } } } },
            },
          },
          customer: { select: { name: true, phone: true, kraPin: true } },
          refunds: { select: { amount: true } },
          branch: { select: { name: true } },
        },
      });
      if (!sale) throw new NotFoundException('Sale not found');
      const [org, setting, record] = await Promise.all([
        tx.organization.findUnique({
          where: { id: organizationId },
          select: { name: true, kraPin: true },
        }),
        tx.etimsSetting.findFirst(),
        this.find(tx, sale.clientId),
      ]);
      const built = kraAppLines(
        sale.lineItems.map((l) => {
          const tc = l.variant.product.taxClass;
          return {
            variantId: l.variantId,
            name: itemName(l.variant.product.name, l.variant.name),
            quantity: Number(l.quantity),
            unitPrice: Number(l.unitPrice),
            taxAmount: Number(l.taxAmount),
            letter: kraAppLetter(
              tc ? { rate: Number(tc.rate), isExempt: tc.isExempt } : null,
            ),
          };
        }),
        Number(sale.total),
      );
      return {
        sale: {
          id: sale.id,
          clientId: sale.clientId,
          createdAt: sale.createdAt,
          branchName: sale.branch.name,
          total: Number(sale.total),
          refunded: sale.refunds.reduce((s, r) => s + Number(r.amount), 0),
        },
        seller: { name: org?.name ?? '', pin: setting?.tin ?? org?.kraPin ?? null },
        customer: sale.customer,
        ...built,
        invoice: view(record),
      };
    });
  }

  /** The till (or anyone) marks a sale as wanting an eTIMS invoice, with the buyer's PIN when there is one. */
  async request(dto: RequestKraAppInvoiceDto) {
    const { organizationId } = getTenantStore();
    return this.tenantPrisma.run(async (tx) => {
      const before = await this.find(tx, dto.saleClientId);
      if (before?.status === 'ISSUED') return view(before);
      const after = await tx.etimsKraAppInvoice.upsert({
        where: {
          organizationId_saleClientId: { organizationId, saleClientId: dto.saleClientId },
        },
        create: {
          organizationId,
          saleClientId: dto.saleClientId,
          buyerPin: dto.buyerPin ?? null,
          buyerName: dto.buyerName ?? null,
        },
        update: {
          buyerPin: dto.buyerPin ?? before?.buyerPin ?? null,
          buyerName: dto.buyerName ?? before?.buyerName ?? null,
        },
      });
      await this.auditLog.logInTx(tx, {
        action: 'etims.kra_app.request',
        entityType: 'EtimsKraAppInvoice',
        entityId: after.id,
        before: view(before),
        after: view(after),
      });
      return view(after);
    });
  }

  /** Records the invoice number KRA's app gave. Changing a number already recorded is for owners and managers only. */
  async issue(saleId: string, dto: IssueKraAppInvoiceDto) {
    const { organizationId, role } = getTenantStore();
    return this.tenantPrisma.run(async (tx) => {
      const sale = await tx.sale.findUnique({
        where: { id: saleId },
        select: { clientId: true },
      });
      if (!sale) throw new NotFoundException('Sale not found');
      const before = await this.find(tx, sale.clientId);
      if (before?.status === 'ISSUED') {
        if (before.kraInvoiceNo === dto.kraInvoiceNo) return view(before);
        if (!CAN_CORRECT.includes(role))
          throw new ForbiddenException(
            'This sale already has a KRA invoice number. Ask an owner or manager to correct it.',
          );
      }
      const clash = await tx.etimsKraAppInvoice.findFirst({
        where: { kraInvoiceNo: dto.kraInvoiceNo, NOT: { saleClientId: sale.clientId } },
        select: { id: true },
      });
      if (clash)
        throw new BadRequestException(
          'That KRA invoice number is already recorded on another sale.',
        );
      const data = {
        status: 'ISSUED',
        kraInvoiceNo: dto.kraInvoiceNo,
        buyerPin: dto.buyerPin ?? before?.buyerPin ?? null,
        buyerName: dto.buyerName ?? before?.buyerName ?? null,
        issuedAt: new Date(),
        issuedByName: await this.myName(tx),
      };
      const after = await tx.etimsKraAppInvoice.upsert({
        where: {
          organizationId_saleClientId: { organizationId, saleClientId: sale.clientId },
        },
        create: { organizationId, saleClientId: sale.clientId, ...data },
        update: data,
      });
      await this.auditLog.logInTx(tx, {
        action: before?.status === 'ISSUED' ? 'etims.kra_app.correct' : 'etims.kra_app.issue',
        entityType: 'EtimsKraAppInvoice',
        entityId: after.id,
        before: view(before),
        after: view(after),
      });
      return view(after);
    });
  }

  /** Sales waiting for their eTIMS invoice (or those already done), newest first, with the sale each belongs to. */
  async list(status: 'WAITING' | 'ISSUED' = 'WAITING') {
    return this.tenantPrisma.run(async (tx) => {
      const rows = await tx.etimsKraAppInvoice.findMany({
        where: { status },
        orderBy: { createdAt: 'desc' },
        take: 200,
      });
      const sales = await tx.sale.findMany({
        where: { clientId: { in: rows.map((r) => r.saleClientId) } },
        select: {
          id: true,
          clientId: true,
          total: true,
          createdAt: true,
          branch: { select: { name: true } },
        },
      });
      const by = new Map(sales.map((s) => [s.clientId, s]));
      return rows.map((r) => {
        const s = by.get(r.saleClientId);
        return {
          ...view(r),
          saleId: s?.id ?? null,
          total: s ? Number(s.total) : null,
          soldAt: s?.createdAt ?? null,
          branchName: s?.branch.name ?? null,
        };
      });
    });
  }
}
