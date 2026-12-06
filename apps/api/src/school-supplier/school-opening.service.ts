import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SchoolStatus, SupplierInvoiceStatus } from '@prisma/client';
import { randomUUID } from 'crypto';
import { AuditLogService } from '../common/audit/audit-log.service';
import { OpeningBalancesDto } from '../common/import/opening-balances.dto';
import { asOfProblem, asRows, checkReceivableRows, RowError } from '../common/import/opening-balances.util';
import { TenantScopedPrismaService, TenantTx } from '../common/prisma/tenant-scoped-prisma.service';
import { getTenantStore } from '../common/tenant/tenant-context';
import { generatePin, hashPin } from '../riders/rider-pin.util';
import { DocumentNumbersService } from './document-numbers.service';
import { addDays, fromCents, todayKey } from './school-money.util';

const day = (s: string) => new Date(`${s}T00:00:00Z`);

/**
 * What schools owed the business on the day it started on Zaroda, brought in from a file. Each balance is an opening invoice:
 * owed and chased like any invoice, but not a sale (no lines, nothing to KRA, not revenue). A school already on the books -
 * however its name is spelled - gets the balance; a new one is added once, active, with a PIN shown once.
 */
@Injectable()
export class SchoolOpeningService {
  constructor(
    private readonly tenantPrisma: TenantScopedPrismaService,
    private readonly numbers: DocumentNumbersService,
    private readonly audit: AuditLogService,
    private readonly config: ConfigService,
  ) {}

  private async check(tx: TenantTx, dto: OpeningBalancesDto) {
    const schools = await tx.supplierSchool.findMany({ select: { id: true, name: true, phone: true, creditDays: true } });
    const result = checkReceivableRows(asRows(dto.rows), schools, dto.asOf);
    const numbers = result.items.filter((i) => i.reference).map((i) => `OB-${i.reference}`);
    const taken = new Set(
      (await tx.supplierInvoice.findMany({ where: { invoiceNumber: { in: numbers } }, select: { invoiceNumber: true } })).map((i) => i.invoiceNumber),
    );
    const errors: RowError[] = [...result.errors];
    for (const i of result.items)
      if (i.reference && taken.has(`OB-${i.reference}`))
        errors.push({ row: i.row, field: 'invoice_number', message: `Invoice ${i.reference} was brought in before. Leave it out, or void the old one first.` });
    errors.sort((a, b) => a.row - b.row);
    return { ...result, errors, creditDays: new Map(schools.map((s) => [s.id, s.creditDays])) };
  }

  private summary(r: Awaited<ReturnType<SchoolOpeningService['check']>>) {
    const total = r.items.reduce((t, i) => t + i.amountCents, 0);
    return {
      rows: r.items.length,
      schools: new Set(r.items.map((i) => i.schoolKey)).size,
      newSchools: r.newSchools.map((s) => s.name),
      existingSchools: [...new Set(r.items.filter((i) => i.schoolId).map((i) => i.schoolName))],
      total: fromCents(total),
    };
  }

  async import(dto: OpeningBalancesDto) {
    const problem = asOfProblem(dto.asOf, todayKey());
    if (problem) throw new BadRequestException(problem);
    if (dto.rows.length === 0) throw new BadRequestException('The file has no rows.');
    const first = await this.tenantPrisma.run((tx) => this.check(tx, dto));
    if (dto.dryRun || first.errors.length > 0) return { ok: first.errors.length === 0, errors: first.errors, summary: this.summary(first) };

    // PINs are slow to hash on purpose, so they are made before the transaction that saves
    const pepper = this.config.getOrThrow<string>('BUYER_JWT_SECRET');
    const pins = new Map(first.newSchools.map((s) => [s.key, generatePin()]));
    const hashes = new Map([...pins].map(([key, pin]) => [key, hashPin(pin, pepper)]));

    return this.tenantPrisma.run(async (tx) => {
      const { organizationId, orgUserId } = getTenantStore();
      // one import at a time, and checked again inside it, so a school added meanwhile is matched, not doubled
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`school-join:${organizationId}`}))`;
      const r = await this.check(tx, dto);
      if (r.errors.length > 0) return { ok: false, errors: r.errors, summary: this.summary(r) };

      const hashFor = (key: string) => {
        if (!hashes.has(key)) {
          pins.set(key, generatePin());
          hashes.set(key, hashPin(pins.get(key)!, pepper));
        }
        return hashes.get(key)!;
      };
      const ids = new Map<string, string>();
      const schools = r.newSchools.map((s) => {
        const id = randomUUID();
        ids.set(s.key, id);
        return {
          id,
          organizationId,
          name: s.name,
          contactName: s.contactName,
          phone: s.phone,
          email: s.email,
          county: s.county,
          status: SchoolStatus.ACTIVE,
          pinHash: hashFor(s.key),
          notes: `Added with opening balances as at ${dto.asOf}`,
        };
      });
      if (schools.length > 0) await tx.supplierSchool.createMany({ data: schools });

      const unnumbered = r.items.filter((i) => !i.reference).length;
      const made = await this.numbers.nextMany(tx, organizationId, 'OB', unnumbered, day(dto.asOf));
      const invoices = r.items.map((i) => {
        const schoolId = i.schoolId ?? ids.get(i.schoolKey)!;
        const total = fromCents(i.amountCents);
        return {
          id: randomUUID(),
          organizationId,
          schoolId,
          isOpening: true,
          invoiceNumber: i.reference ? `OB-${i.reference}` : made.shift()!,
          issueDate: day(i.issueDate),
          dueDate: day(i.dueDate ?? addDays(i.issueDate, r.creditDays.get(schoolId) ?? 30)),
          subtotal: total,
          taxAmount: 0,
          total,
          status: SupplierInvoiceStatus.ISSUED,
          notes: `Opening balance as at ${dto.asOf}${i.reference ? ` (old invoice ${i.reference})` : ''}`,
          createdById: orgUserId,
        };
      });
      await tx.supplierInvoice.createMany({ data: invoices });

      await this.audit.logManyInTx(tx, [
        ...schools.map((s) => ({ action: 'school.created', entityType: 'SupplierSchool', entityId: s.id, after: { name: s.name, phone: s.phone, from: 'opening balances' } })),
        ...invoices.map((i) => ({
          action: 'school_invoice.opening_balance',
          entityType: 'SupplierInvoice',
          entityId: i.id,
          after: { schoolId: i.schoolId, invoiceNumber: i.invoiceNumber, issueDate: i.issueDate, dueDate: i.dueDate, total: i.total, asOf: dto.asOf },
        })),
      ]);
      return {
        ok: true,
        errors: [],
        summary: this.summary(r),
        newSchoolPins: r.newSchools.map((s) => ({ name: s.name, phone: s.phone, pin: pins.get(s.key)! })),
      };
    });
  }
}
