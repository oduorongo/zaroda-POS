import { BadRequestException, Injectable } from '@nestjs/common';
import { SupplierBillStatus } from '@prisma/client';
import { randomUUID } from 'crypto';
import { AuditLogService } from '../common/audit/audit-log.service';
import { OpeningBalancesDto } from '../common/import/opening-balances.dto';
import { asOfProblem, asRows, checkPayableRows, RowError } from '../common/import/opening-balances.util';
import { TenantScopedPrismaService, TenantTx } from '../common/prisma/tenant-scoped-prisma.service';
import { getTenantStore } from '../common/tenant/tenant-context';
import { dueDateFor, isoDay } from './payables.util';

const day = (s: string) => new Date(`${s}T00:00:00Z`);

/**
 * What the business owed its suppliers on the day it started on Zaroda, brought in from a file. Each balance is an opening
 * bill: owed and paid like any bill, but not a purchase (no stock, no VAT claim). A supplier already on the books - "Ltd" or
 * "Limited" - gets the bill; any other is added once.
 */
@Injectable()
export class OpeningBillsService {
  constructor(
    private readonly tenantPrisma: TenantScopedPrismaService,
    private readonly audit: AuditLogService,
  ) {}

  async check(tx: TenantTx, dto: Pick<OpeningBalancesDto, 'asOf' | 'rows'>) {
    const suppliers = await tx.supplier.findMany({ select: { id: true, name: true, paymentTermsDays: true } });
    const r = checkPayableRows(asRows(dto.rows), suppliers, dto.asOf);
    const known = r.items.filter((i) => i.supplierId);
    const taken = new Set(
      (
        await tx.supplierBill.findMany({
          where: { supplierId: { in: [...new Set(known.map((i) => i.supplierId!))] } },
          select: { supplierId: true, billNumber: true },
        })
      ).map((b) => `${b.supplierId}|${b.billNumber}`),
    );
    const errors: RowError[] = [...r.errors];
    for (const i of known) {
      if (!taken.has(`${i.supplierId}|${i.reference}`)) continue;
      if (!i.numbered) {
        errors.push({ row: i.row, field: 'bill_number', message: `${i.supplierName} already has a bill numbered ${i.reference}` });
        continue;
      }
      // a made-up number moves past the ones already used
      let n = Number(i.reference.slice('OPENING-'.length));
      while (taken.has(`${i.supplierId}|OPENING-${n}`)) n++;
      i.reference = `OPENING-${n}`;
      taken.add(`${i.supplierId}|${i.reference}`);
    }
    errors.sort((a, b) => a.row - b.row);
    return { ...r, errors, terms: new Map(suppliers.map((s) => [s.id, s.paymentTermsDays])) };
  }

  summary(r: Awaited<ReturnType<OpeningBillsService['check']>>) {
    return {
      rows: r.items.length,
      suppliers: new Set(r.items.map((i) => i.supplierKey)).size,
      newSuppliers: r.newSuppliers.map((s) => s.name),
      existingSuppliers: [...new Set(r.items.filter((i) => i.supplierId).map((i) => i.supplierName))],
      total: r.items.reduce((t, i) => t + i.amountCents, 0) / 100,
    };
  }

  async import(dto: OpeningBalancesDto) {
    const problem = asOfProblem(dto.asOf, isoDay(new Date(Date.now() + 3 * 3_600_000)));
    if (problem) throw new BadRequestException(problem);
    if (dto.rows.length === 0) throw new BadRequestException('The file has no rows.');
    return this.tenantPrisma.run(async (tx) => {
      const { organizationId } = getTenantStore();
      if (!dto.dryRun) await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`opening-bills:${organizationId}`}))`;
      const r = await this.check(tx, dto);
      if (dto.dryRun || r.errors.length > 0) return { ok: r.errors.length === 0, errors: r.errors, summary: this.summary(r) };
      await this.write(tx, r, dto.asOf);
      return { ok: true, errors: [], summary: this.summary(r) };
    });
  }

  /** Writes checked balances. `importId` (Settings > Bring in your records) is stamped on the bills. */
  async write(tx: TenantTx, r: Awaited<ReturnType<OpeningBillsService['check']>>, asOf: string, importId?: string) {
    const { organizationId, orgUserId } = getTenantStore();
    const ids = new Map<string, string>();
    const suppliers = r.newSuppliers.map((s) => {
      const id = randomUUID();
      ids.set(s.key, id);
      return { id, organizationId, name: s.name, phone: s.phone, notes: `Added with opening balances as at ${asOf}` };
    });
    if (suppliers.length > 0) await tx.supplier.createMany({ data: suppliers });

    const bills = r.items.map((i) => {
      const supplierId = i.supplierId ?? ids.get(i.supplierKey)!;
      return {
        id: randomUUID(),
        organizationId,
        supplierId,
        isOpening: true,
        billNumber: i.reference,
        billDate: day(i.billDate),
        dueDate: day(i.dueDate ?? dueDateFor(i.billDate, r.terms.get(supplierId) ?? 30)),
        total: i.amountCents / 100,
        taxAmount: 0,
        status: SupplierBillStatus.OPEN,
        notes: `Opening balance as at ${asOf}`,
        createdById: orgUserId,
        importId,
      };
    });
    await tx.supplierBill.createMany({ data: bills });

    await this.audit.logManyInTx(tx, [
      ...suppliers.map((s) => ({ action: 'supplier.created', entityType: 'Supplier', entityId: s.id, after: { name: s.name, phone: s.phone, from: 'opening balances' } })),
      ...bills.map((b) => ({
        action: 'supplier_bill.opening_balance',
        entityType: 'SupplierBill',
        entityId: b.id,
        after: { supplierId: b.supplierId, billNumber: b.billNumber, billDate: b.billDate, dueDate: b.dueDate, total: b.total, asOf: asOf },
      })),
    ]);
    return { suppliers: suppliers.length, bills: bills.length };
  }
}
