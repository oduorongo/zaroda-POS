import { BadRequestException, Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { AuditLogService } from '../common/audit/audit-log.service';
import { TenantScopedPrismaService } from '../common/prisma/tenant-scoped-prisma.service';
import { getTenantStore } from '../common/tenant/tenant-context';
import { CatalogImportService } from '../catalog/catalog-import.service';
import { rowLimitProblem } from '../catalog/catalog-import.util';
import { QbposImportDto } from './dto/qbpos-import.dto';
import {
  FIELDS,
  ITEM_SOURCE,
  Kind,
  mapItems,
  planCustomers,
  planVendors,
  resolveColumns,
  RowError,
} from './qbpos-import.util';

/**
 * Moving a shop off QuickBooks Desktop Point of Sale. Items go through the normal product import (same checks, one
 * transaction, opening stock as inventory movements); customers and suppliers are checked here and written in one
 * transaction each. A request that does not say dryRun:false only checks.
 */
@Injectable()
export class QbposImportService {
  constructor(
    private readonly tenantPrisma: TenantScopedPrismaService,
    private readonly catalogImport: CatalogImportService,
    private readonly auditLog: AuditLogService,
  ) {}

  private prepare(kind: Kind, dto: QbposImportDto) {
    const tooMany = rowLimitProblem(dto.rows.length);
    if (tooMany) throw new BadRequestException(tooMany);
    const headers = Array.from(
      new Set(
        dto.rows.flatMap((r) =>
          r && typeof r === 'object' ? Object.keys(r) : [],
        ),
      ),
    );
    return {
      headers,
      fields: FIELDS[kind],
      columns: resolveColumns(kind, headers, dto.columns),
    };
  }

  private refuse(errors: RowError[], extra: object) {
    throw new BadRequestException({
      message: `${errors.length} problem${errors.length === 1 ? '' : 's'} in the file. Nothing was imported.`,
      errors,
      ...extra,
    });
  }

  async items(dto: QbposImportDto) {
    const base = this.prepare('items', dto);
    if (!base.columns.name || !base.columns.sku || !base.columns.price)
      return {
        ...base,
        dryRun: true,
        ok: false,
        needsColumns: true,
        errors: [],
        warnings: [],
        taxCodes: [],
      };
    const { rows, warnings, taxCodes } = mapItems(
      dto.rows,
      base.columns,
      dto.taxMap,
    );
    const named = (e: RowError) => ({
      ...e,
      field: base.columns[ITEM_SOURCE[e.field]] ?? e.field,
    });
    // A shop with one branch need not choose it.
    const branchId =
      dto.branchId ??
      (await this.tenantPrisma.run(async (tx) => {
        const b = await tx.branch.findMany({ select: { id: true }, take: 2 });
        return b.length === 1 ? b[0].id : undefined;
      }));
    try {
      const result = await this.catalogImport.run({
        rows,
        branchId,
        dryRun: dto.dryRun,
      });
      return {
        ...base,
        ...result,
        errors: result.errors.map(named),
        warnings,
        taxCodes,
      };
    } catch (e) {
      const body =
        e instanceof BadRequestException
          ? (e.getResponse() as { errors?: RowError[] })
          : null;
      if (body?.errors)
        throw new BadRequestException({
          ...body,
          errors: body.errors.map(named),
          warnings,
        });
      throw e;
    }
  }

  async customers(dto: QbposImportDto) {
    const base = this.prepare('customers', dto);
    const { organizationId } = getTenantStore();
    return this.tenantPrisma.run(async (tx) => {
      const existing = await tx.customer.findMany({
        select: { name: true, phone: true },
      });
      const plan = planCustomers(dto.rows, base.columns, {
        phones: new Set(existing.filter((c) => c.phone).map((c) => c.phone!)),
        names: new Set(
          existing
            .filter((c) => !c.phone)
            .map((c) => `${c.name.toLowerCase()}|`),
        ),
      });
      const out = {
        ...base,
        errors: plan.errors,
        warnings: plan.warnings,
        summary: plan.summary,
      };
      if (dto.dryRun !== false)
        return { ...out, dryRun: true, ok: plan.errors.length === 0 };
      if (plan.errors.length) this.refuse(plan.errors, out);
      const importId = randomUUID();
      const created = await tx.customer.createMany({
        data: plan.customers.map((c) => ({ ...c, organizationId })),
        skipDuplicates: true,
      });
      await this.auditLog.logInTx(tx, {
        action: 'customers.import.qbpos',
        entityType: 'Customer',
        entityId: importId,
        after: { created: created.count, ...plan.summary },
      });
      return {
        ...out,
        dryRun: false,
        ok: true,
        created: { customers: created.count },
      };
    });
  }

  async vendors(dto: QbposImportDto) {
    const base = this.prepare('vendors', dto);
    const { organizationId } = getTenantStore();
    return this.tenantPrisma.run(async (tx) => {
      const existing = await tx.supplier.findMany({ select: { name: true } });
      const plan = planVendors(
        dto.rows,
        base.columns,
        new Set(existing.map((s) => s.name.toLowerCase())),
      );
      const out = {
        ...base,
        errors: plan.errors,
        warnings: plan.warnings,
        summary: plan.summary,
      };
      if (dto.dryRun !== false)
        return { ...out, dryRun: true, ok: plan.errors.length === 0 };
      if (plan.errors.length) this.refuse(plan.errors, out);
      const importId = randomUUID();
      const created = await tx.supplier.createMany({
        data: plan.vendors.map((v) => ({ ...v, organizationId })),
      });
      await this.auditLog.logInTx(tx, {
        action: 'suppliers.import.qbpos',
        entityType: 'Supplier',
        entityId: importId,
        after: { created: created.count, ...plan.summary },
      });
      return {
        ...out,
        dryRun: false,
        ok: true,
        created: { suppliers: created.count },
      };
    });
  }
}
