import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { AuditLogService } from '../common/audit/audit-log.service';
import { TenantScopedPrismaService } from '../common/prisma/tenant-scoped-prisma.service';
import { getTenantStore } from '../common/tenant/tenant-context';
import { variantTitle } from '../catalog/variant-title';
import { normalizeSlug } from '../online-store/online-store.constants';
import { SavePortalDto, SavePriceListDto } from './dto/school-supplier.dto';

const taxRateOf = (taxClass: { rate: unknown; isExempt: boolean } | null) =>
  taxClass && !taxClass.isExempt ? Number(taxClass.rate) : 0;

/**
 * The price list schools order from: which of the supplier's products are on it and what schools pay. A school price left
 * empty means the normal price. Prices are before VAT; VAT is added from the product's tax class when an order is placed.
 */
@Injectable()
export class PriceListService {
  constructor(
    private readonly tenantPrisma: TenantScopedPrismaService,
    private readonly audit: AuditLogService,
  ) {}

  /** Everything the supplier sells, so each item can be put on (or taken off) the list and priced. */
  async list() {
    const variants = await this.tenantPrisma.run((tx) =>
      tx.productVariant.findMany({
        where: { product: { isActive: true } },
        include: {
          product: {
            select: {
              name: true,
              category: { select: { name: true } },
              taxClass: { select: { rate: true, isExempt: true } },
            },
          },
        },
        orderBy: [{ product: { name: 'asc' } }, { sku: 'asc' }],
        take: 5000,
      }),
    );
    return variants.map((v) => ({
      variantId: v.id,
      title: variantTitle(v.product.name, v.name),
      sku: v.sku,
      category: v.product.category?.name ?? null,
      price: Number(v.price),
      schoolPrice: v.schoolPrice === null ? null : Number(v.schoolPrice),
      wholesalePrice: v.wholesalePrice === null ? null : Number(v.wholesalePrice),
      onSchoolList: v.onSchoolList,
      cost: v.cost === null ? null : Number(v.cost),
      taxRate: taxRateOf(v.product.taxClass),
      quantityMode: v.quantityMode,
    }));
  }

  /**
   * Saves a batch of changes (up to 500 at a time) in one UPDATE, so a whole list of a thousand items saves well inside the
   * transaction's time limit. A changed counter price is written to the audit log.
   */
  async save(dto: SavePriceListDto) {
    const entries = [
      ...new Map(dto.entries.map((e) => [e.variantId, e])).values(),
    ];
    return this.tenantPrisma.run(async (tx) => {
      const ids = entries.map((e) => e.variantId);
      const found = await tx.productVariant.findMany({
        where: { id: { in: ids } },
        select: { id: true, sku: true, price: true },
      });
      if (found.length !== ids.length)
        throw new BadRequestException('One of those products was not found');
      const before = new Map(found.map((v) => [v.id, v]));
      const newPrice = (e: (typeof entries)[number]) => {
        const old = Number(before.get(e.variantId)!.price);
        return e.price !== undefined && e.price !== old ? e.price : undefined;
      };
      const money = (n: number | null | undefined) =>
        n === null || n === undefined ? null : n.toFixed(2);
      const rows = entries.map((e) => ({
        id: e.variantId,
        on_list: e.onSchoolList ?? null,
        set_school: e.schoolPrice !== undefined,
        school_price: money(e.schoolPrice),
        set_wholesale: e.wholesalePrice !== undefined,
        wholesale_price: money(e.wholesalePrice),
        price: money(newPrice(e)),
      }));
      await tx.$executeRaw`
        UPDATE "product_variants" v SET
          "onSchoolList" = COALESCE(d.on_list, v."onSchoolList"),
          "schoolPrice" = CASE WHEN d.set_school THEN d.school_price ELSE v."schoolPrice" END,
          "wholesalePrice" = CASE WHEN d.set_wholesale THEN d.wholesale_price ELSE v."wholesalePrice" END,
          "price" = COALESCE(d.price, v."price"),
          "updatedAt" = now()
        FROM jsonb_to_recordset(${JSON.stringify(rows)}::jsonb)
          AS d(id text, on_list boolean, set_school boolean, school_price numeric, set_wholesale boolean, wholesale_price numeric, price numeric)
        WHERE v.id = d.id`;
      const repriced = entries.filter((e) => newPrice(e) !== undefined);
      await this.audit.logManyInTx(
        tx,
        repriced.map((e) => {
          const old = before.get(e.variantId)!;
          return {
            action: 'catalog.counter_price_changed',
            entityType: 'ProductVariant',
            entityId: e.variantId,
            before: { sku: old.sku, price: Number(old.price) },
            after: { sku: old.sku, price: newPrice(e) },
          };
        }),
      );
      return { saved: entries.length, counterPricesChanged: repriced.length };
    });
  }

  // ── The portal's address ──────────────────────────────────────────────

  async getPortal() {
    const { organizationId } = getTenantStore();
    const portal = await this.tenantPrisma.run((tx) =>
      tx.schoolPortal.findUnique({ where: { organizationId } }),
    );
    return portal
      ? {
          slug: portal.slug,
          displayName: portal.displayName,
          enabled: portal.enabled,
          joinEnabled: portal.joinEnabled,
        }
      : null;
  }

  async savePortal(dto: SavePortalDto) {
    const { organizationId } = getTenantStore();
    const slug = normalizeSlug(dto.slug);
    if (!slug)
      throw new BadRequestException(
        'The link name must be 3-40 letters, numbers or hyphens (for example: jaribu-stationers)',
      );
    try {
      const portal = await this.tenantPrisma.run((tx) =>
        tx.schoolPortal.upsert({
          where: { organizationId },
          create: {
            organizationId,
            slug,
            displayName: dto.displayName.trim(),
            enabled: dto.enabled ?? true,
            joinEnabled: dto.joinEnabled ?? true,
          },
          update: {
            slug,
            displayName: dto.displayName.trim(),
            enabled: dto.enabled,
            joinEnabled: dto.joinEnabled,
          },
        }),
      );
      return {
        slug: portal.slug,
        displayName: portal.displayName,
        enabled: portal.enabled,
        joinEnabled: portal.joinEnabled,
      };
    } catch (e) {
      if (
        typeof e === 'object' &&
        e &&
        (e as { code?: string }).code === 'P2002'
      )
        throw new ConflictException('That link name is taken - choose another');
      throw e;
    }
  }
}
