import { Injectable } from '@nestjs/common';
import { InventoryTxnType, Prisma } from '@prisma/client';
import { randomUUID } from 'crypto';
import { AuditLogService } from '../common/audit/audit-log.service';
import {
  asOfProblem,
  asRows,
  supplierNameKey,
} from '../common/import/opening-balances.util';
import { getTenantStore } from '../common/tenant/tenant-context';
import { CatalogImportService } from '../catalog/catalog-import.service';
import {
  cell,
  ExistingCatalog,
  PlannedVariant,
} from '../catalog/catalog-import.util';
import { KRA_PIN_PATTERN } from '../customers/dto/create-customer.dto';
import { OpeningBillsService } from '../purchasing/opening-bills.service';
import { isoDay } from '../purchasing/payables.util';
import { phone } from '../qb-import/qbpos-import.util';
import { ImportKind, ImportProblem, RawRow, UndoBlocker } from './import-kind';

const rowNo = (i: number) => i + 2;
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** A contact row shared by customers and suppliers: name, phone and KRA PIN checked as the screens check them. */
function contact(raw: RawRow, row: number, problems: ImportProblem[]) {
  const name = cell(raw.name);
  const before = problems.length;
  if (!name)
    problems.push({ row, field: 'name', message: 'The name is empty' });
  else if (name.length > 200)
    problems.push({
      row,
      field: 'name',
      message: 'The name is longer than 200 letters',
    });
  const phoneText = cell(raw.phone);
  const tel = phoneText ? phone(phoneText) : null;
  if (phoneText && !tel)
    problems.push({
      row,
      field: 'phone',
      message: `"${phoneText}" is not a phone number`,
    });
  const pin = cell(raw.kra_pin).toUpperCase().replace(/\s/g, '');
  if (pin && !KRA_PIN_PATTERN.test(pin))
    problems.push({
      row,
      field: 'kra_pin',
      message: `"${pin}" is not a KRA PIN (a letter, nine digits and a letter)`,
    });
  return problems.length > before
    ? null
    : { name, phone: tel, kraPin: pin || null };
}

/** Rows whose import left something behind that others now depend on, worded for the undo screen. */
const blockers = (
  rows: { name: string; counts: Record<string, number> }[],
  what: string,
): UndoBlocker[] =>
  rows.flatMap((r) => {
    const used = Object.entries(r.counts).filter(([, n]) => n > 0);
    return used.length
      ? [
          {
            record: `${what} ${r.name}`,
            reason: `has ${used.map(([k, n]) => plural(n, k)).join(', ')}`,
          },
        ]
      : [];
  });

/** The kinds every business type has: products with opening stock, customers, suppliers, and what it owes suppliers. */
@Injectable()
export class CoreImportKinds {
  constructor(
    private readonly catalog: CatalogImportService,
    private readonly openingBills: OpeningBillsService,
    private readonly audit: AuditLogService,
  ) {}

  all(): ImportKind[] {
    return [
      this.suppliers(),
      this.products(),
      this.customers(),
      this.supplierBalances(),
    ];
  }

  private products(): ImportKind {
    const catalog = this.catalog;
    return {
      kind: 'PRODUCTS',
      hiddenFor: ['RENTAL'],
      label: 'Products and opening stock',
      help: 'Your stock list: one row per product, or per size/option of a product. Opening stock is counted into the branch you choose.',
      order: 20,
      needs: ['branchId'],
      columns: [
        {
          name: 'product_name',
          required: true,
          help: 'The product. Rows with the same product name become options of one product.',
          example: 'Exercise book',
        },
        {
          name: 'category',
          help: 'Group it belongs to; made if new.',
          example: 'Stationery',
        },
        {
          name: 'tax_class',
          help: 'Name of a tax class already in Settings, e.g. VAT 16%. Empty = none.',
          example: '',
        },
        {
          name: 'variant_name',
          help: 'The size or option, if the product has several.',
          example: '96 pages',
        },
        {
          name: 'sku',
          required: true,
          help: 'Product code, unique.',
          example: 'EXB-96',
        },
        {
          name: 'price',
          required: true,
          help: 'Selling price in KES.',
          example: '60',
        },
        { name: 'cost', help: 'What one costs you, in KES.', example: '42' },
        {
          name: 'school_price',
          help: 'What schools pay, before VAT, if it is not the selling price. A row with a school price goes on your school price list.',
          example: '55',
          forTypes: ['SCHOOL_SUPPLIER', 'UNIFORM_MAKER'],
        },
        { name: 'barcode', help: 'Barcode, if it has one.', example: '' },
        {
          name: 'quantity_mode',
          help: 'COUNT (pieces, the default) or WEIGHT (sold by kg or litre).',
          example: 'COUNT',
        },
        {
          name: 'opening_stock',
          help: 'How many you have today, in the branch chosen when uploading.',
          example: '120',
        },
      ],
      async check(tx, rows, ctx) {
        const r = await catalog.check(tx, rows, ctx.options.branchId);
        return {
          problems: r.errors,
          willCreate: {
            products: r.summary.newProducts,
            options: r.summary.newVariants,
            'opening stock rows': r.summary.openingStockRows,
          },
          plan: { existing: r.existing, variants: r.variants },
        };
      },
      async write(tx, check, ctx, importId) {
        const p = check.plan as {
          existing: ExistingCatalog;
          variants: PlannedVariant[];
        };
        const c = await catalog.write(
          tx,
          p.variants,
          p.existing,
          ctx.options.branchId,
          importId,
        );
        return {
          products: c.products,
          options: c.variants,
          categories: c.categories,
          'opening stock rows': c.stockRows,
        };
      },
      async undoBlockers(tx, importId) {
        const variants = await tx.productVariant.findMany({
          where: { importId },
          select: {
            sku: true,
            _count: {
              select: {
                saleLineItems: true,
                purchaseOrderLineItems: true,
                goodsReceiptLines: true,
                stockTakeLines: true,
                layawayLineItems: true,
                stockTransfers: true,
              },
            },
            inventoryTransactions: {
              where: { NOT: { referenceId: importId } },
              select: { id: true },
              take: 1,
            },
          },
        });
        return blockers(
          variants.map((v) => ({
            name: v.sku,
            counts: {
              sale: v._count.saleLineItems,
              'purchase order': v._count.purchaseOrderLineItems,
              'goods receipt': v._count.goodsReceiptLines,
              'stock count': v._count.stockTakeLines,
              layaway: v._count.layawayLineItems,
              transfer: v._count.stockTransfers,
              'stock movement': v.inventoryTransactions.length,
            },
          })),
          'Product',
        );
      },
      async undo(tx, importId) {
        const items = await tx.inventoryItem.findMany({
          where: { variant: { importId }, NOT: { quantity: 0 } },
        });
        if (items.length) {
          await tx.inventoryTransaction.createMany({
            data: items.map((i) => ({
              branchId: i.branchId,
              variantId: i.variantId,
              type: InventoryTxnType.ADJUSTMENT,
              quantityDelta: i.quantity.negated(),
              referenceId: importId,
            })),
          });
          await tx.inventoryItem.updateMany({
            where: { id: { in: items.map((i) => i.id) } },
            data: { quantity: 0 },
          });
        }
        const archived = await tx.product.updateMany({
          where: { importId, archivedAt: null },
          data: { archivedAt: new Date() },
        });
        return {
          'products archived': archived.count,
          'opening stock reversed': items.length,
        };
      },
    };
  }

  private customers(): ImportKind {
    const audit = this.audit;
    return {
      kind: 'CUSTOMERS',
      hiddenFor: ['RENTAL'],
      label: 'Customers',
      help: 'Your customer list: one row per customer.',
      order: 30,
      columns: [
        {
          name: 'name',
          required: true,
          help: 'Customer or company name.',
          example: 'Jane Wanjiru',
        },
        {
          name: 'phone',
          help: 'Mobile number, e.g. 0712345678. Unique.',
          example: '0712345678',
        },
        {
          name: 'kra_pin',
          help: 'KRA PIN, for eTIMS invoices.',
          example: 'A123456789B',
        },
      ],
      async check(tx, rows) {
        const existing = await tx.customer.findMany({
          select: { name: true, phone: true },
        });
        const phones = new Set(
          existing.flatMap((c) => (c.phone ? [phone(c.phone) ?? c.phone] : [])),
        );
        const names = new Set(
          existing.filter((c) => !c.phone).map((c) => c.name.toLowerCase()),
        );
        const problems: ImportProblem[] = [];
        const seen = new Map<string, number>();
        const plan: {
          name: string;
          phone: string | null;
          kraPin: string | null;
        }[] = [];
        rows.forEach((raw, i) => {
          const row = rowNo(i);
          const c = contact(raw, row, problems);
          if (!c) return;
          const key = c.phone ?? `name:${c.name.toLowerCase()}`;
          if (seen.has(key))
            return problems.push({
              row,
              field: c.phone ? 'phone' : 'name',
              message: `Also on row ${seen.get(key)}`,
            });
          if (c.phone ? phones.has(c.phone) : names.has(c.name.toLowerCase()))
            return problems.push({
              row,
              field: c.phone ? 'phone' : 'name',
              message: 'This customer is already in your customers',
            });
          seen.set(key, row);
          plan.push(c);
        });
        return { problems, willCreate: { customers: plan.length }, plan };
      },
      async write(tx, check, _ctx, importId) {
        const { organizationId } = getTenantStore();
        const rows = (
          check.plan as {
            name: string;
            phone: string | null;
            kraPin: string | null;
          }[]
        ).map((c) => ({ id: randomUUID(), organizationId, importId, ...c }));
        await tx.customer.createMany({ data: rows });
        return { customers: rows.length };
      },
      async undoBlockers(tx, importId) {
        const rows = await tx.customer.findMany({
          where: { importId },
          select: {
            name: true,
            _count: {
              select: {
                sales: true,
                layaways: true,
                salonAppointments: true,
                serviceJobs: true,
              },
            },
          },
        });
        return blockers(
          rows.map((c) => ({
            name: c.name,
            counts: {
              sale: c._count.sales,
              layaway: c._count.layaways,
              appointment: c._count.salonAppointments,
              'service job': c._count.serviceJobs,
            },
          })),
          'Customer',
        );
      },
      async undo(tx, importId, reason) {
        const rows = await tx.customer.findMany({ where: { importId } });
        await audit.logManyInTx(
          tx,
          rows.map((c) => ({
            action: 'customer.import_undone',
            entityType: 'Customer',
            entityId: c.id,
            before: c,
            after: { reason },
          })),
        );
        const gone = await tx.customer.deleteMany({ where: { importId } });
        return { 'customers removed': gone.count };
      },
    };
  }

  private suppliers(): ImportKind {
    const audit = this.audit;
    return {
      kind: 'SUPPLIERS',
      label: 'Suppliers',
      help: 'The people and companies you buy from: one row per supplier.',
      order: 10,
      columns: [
        {
          name: 'name',
          required: true,
          help: 'Supplier name. "Ltd" and "Limited" count as the same name.',
          example: 'Uriri Wholesalers Ltd',
        },
        { name: 'phone', help: 'Mobile number.', example: '0722000111' },
        {
          name: 'email',
          help: 'Email address.',
          example: 'orders@uririwholesalers.co.ke',
        },
        { name: 'kra_pin', help: 'KRA PIN.', example: 'P051234567X' },
        {
          name: 'payment_terms_days',
          help: 'Days you have to pay their bills. Empty = 30.',
          example: '30',
        },
        { name: 'notes', help: 'Anything else.', example: '' },
      ],
      async check(tx, rows) {
        const existing = new Set(
          (await tx.supplier.findMany({ select: { name: true } })).map((s) =>
            supplierNameKey(s.name),
          ),
        );
        const problems: ImportProblem[] = [];
        const seen = new Map<string, number>();
        const plan: Omit<Prisma.SupplierCreateManyInput, 'organizationId'>[] =
          [];
        rows.forEach((raw, i) => {
          const row = rowNo(i);
          const before = problems.length;
          const c = contact(raw, row, problems);
          const email = cell(raw.email);
          if (email && !EMAIL.test(email))
            problems.push({
              row,
              field: 'email',
              message: `"${email}" is not an email address`,
            });
          const termsText = cell(raw.payment_terms_days);
          if (termsText && !/^\d{1,3}$/.test(termsText))
            problems.push({
              row,
              field: 'payment_terms_days',
              message: 'Write the number of days, e.g. 30',
            });
          const notes = cell(raw.notes);
          if (notes.length > 1000)
            problems.push({
              row,
              field: 'notes',
              message: 'The notes are longer than 1,000 letters',
            });
          if (!c || problems.length > before) return;
          const key = supplierNameKey(c.name);
          if (seen.has(key))
            return problems.push({
              row,
              field: 'name',
              message: `Also on row ${seen.get(key)}`,
            });
          if (existing.has(key))
            return problems.push({
              row,
              field: 'name',
              message: 'This supplier is already in your suppliers',
            });
          seen.set(key, row);
          plan.push({
            ...c,
            email: email || null,
            paymentTermsDays: termsText ? Number(termsText) : 30,
            notes: notes || null,
          });
        });
        return { problems, willCreate: { suppliers: plan.length }, plan };
      },
      async write(tx, check, _ctx, importId) {
        const { organizationId } = getTenantStore();
        const rows = (
          check.plan as Omit<Prisma.SupplierCreateManyInput, 'organizationId'>[]
        ).map((s) => ({ ...s, id: randomUUID(), organizationId, importId }));
        await tx.supplier.createMany({ data: rows });
        return { suppliers: rows.length };
      },
      async undoBlockers(tx, importId) {
        const rows = await tx.supplier.findMany({
          where: { importId },
          select: {
            name: true,
            _count: {
              select: {
                purchaseOrders: true,
                goodsReceipts: true,
                bills: true,
                conPlant: true,
              },
            },
          },
        });
        return blockers(
          rows.map((s) => ({
            name: s.name,
            counts: {
              'purchase order': s._count.purchaseOrders,
              'goods receipt': s._count.goodsReceipts,
              bill: s._count.bills,
              'plant item': s._count.conPlant,
            },
          })),
          'Supplier',
        );
      },
      async undo(tx, importId, reason) {
        const rows = await tx.supplier.findMany({ where: { importId } });
        await audit.logManyInTx(
          tx,
          rows.map((s) => ({
            action: 'supplier.import_undone',
            entityType: 'Supplier',
            entityId: s.id,
            before: s,
            after: { reason },
          })),
        );
        const gone = await tx.supplier.deleteMany({ where: { importId } });
        return { 'suppliers removed': gone.count };
      },
    };
  }

  private supplierBalances(): ImportKind {
    const opening = this.openingBills;
    const audit = this.audit;
    return {
      kind: 'SUPPLIER_BALANCES',
      label: 'What you owe suppliers',
      help: 'Bills you had not finished paying on the day you started on Zaroda: one row per bill. Owed and paid like any bill, but not a purchase (no stock, no VAT claim).',
      order: 40,
      needs: ['asOf'],
      columns: [
        {
          name: 'supplier',
          required: true,
          help: 'Supplier name; added if not in your suppliers yet.',
          example: 'Uriri Wholesalers Ltd',
        },
        { name: 'phone', help: "A new supplier's mobile number.", example: '' },
        {
          name: 'bill_number',
          help: "The supplier's invoice number. Empty = numbered OPENING-1, OPENING-2...",
          example: 'INV-2291',
        },
        {
          name: 'bill_date',
          help: 'Date of the bill, on or before the day the balances are taken. Empty = that day.',
          example: '2026-11-20',
        },
        {
          name: 'due_date',
          help: "When it is due. Empty = from the supplier's payment terms.",
          example: '2026-12-20',
        },
        {
          name: 'amount',
          required: true,
          help: 'What is still owed on it, in KES.',
          example: '18,500',
        },
      ],
      async check(tx, rows, ctx) {
        const asOf = ctx.options.asOf ?? '';
        const problem = asOfProblem(
          asOf,
          isoDay(new Date(Date.now() + 3 * 3_600_000)),
        );
        if (problem)
          return {
            problems: [{ row: 1, field: 'as_of', message: problem }],
            willCreate: {},
            plan: null,
          };
        const r = await opening.check(tx, { asOf, rows: asRows(rows) });
        return {
          problems: r.errors,
          willCreate: {
            bills: r.items.length,
            'new suppliers': r.newSuppliers.length,
          },
          plan: r,
        };
      },
      async write(tx, check, ctx, importId) {
        return opening.write(
          tx,
          check.plan as Awaited<ReturnType<OpeningBillsService['check']>>,
          ctx.options.asOf!,
          importId,
        );
      },
      async undoBlockers(tx, importId) {
        const bills = await tx.supplierBill.findMany({
          where: { importId, status: { not: 'VOID' } },
          select: {
            billNumber: true,
            amountPaid: true,
            creditAmount: true,
            supplier: { select: { name: true } },
          },
        });
        return bills
          .filter((b) => !b.amountPaid.isZero() || !b.creditAmount.isZero())
          .map((b) => ({
            record: `${b.supplier.name} bill ${b.billNumber}`,
            reason: 'has been paid or credited',
          }));
      },
      async undo(tx, importId, reason) {
        const bills = await tx.supplierBill.findMany({
          where: { importId, status: { not: 'VOID' } },
          select: { id: true, status: true },
        });
        await tx.supplierBill.updateMany({
          where: { id: { in: bills.map((b) => b.id) } },
          data: {
            status: 'VOID',
            voidedAt: new Date(),
            voidReason: `Import undone: ${reason}`,
          },
        });
        await audit.logManyInTx(
          tx,
          bills.map((b) => ({
            action: 'supplier_bill.voided',
            entityType: 'SupplierBill',
            entityId: b.id,
            before: { status: b.status },
            after: { status: 'VOID', reason: `Import undone: ${reason}` },
          })),
        );
        return { 'bills cancelled': bills.length };
      },
    };
  }
}
