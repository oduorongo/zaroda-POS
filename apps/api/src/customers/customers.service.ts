import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma, Role } from '@prisma/client';
import { randomBytes } from 'crypto';
import { AuditLogService } from '../common/audit/audit-log.service';
import { sha256 } from '../online-orders/online-orders.util';
import {
  TenantScopedPrismaService,
  TenantTx,
} from '../common/prisma/tenant-scoped-prisma.service';
import { getTenantStore } from '../common/tenant/tenant-context';
import { CreateCustomerDto, UpdateCustomerDto } from './dto/create-customer.dto';

@Injectable()
export class CustomersService {
  constructor(
    private readonly tenantPrisma: TenantScopedPrismaService,
    private readonly audit: AuditLogService,
    private readonly config: ConfigService,
  ) {}

  private assertCanSetPrices() {
    if (!([Role.OWNER, Role.MANAGER] as Role[]).includes(getTenantStore().role as Role))
      throw new ForbiddenException('Only the owner or a manager can give a customer wholesale prices');
  }

  /**
   * A private link for this wholesale customer to buy online at wholesale prices: the shopper opens it signed in and their
   * account is linked. Only the secret's hash is kept; the link works once, for 14 days. A new link replaces the old one.
   */
  async wholesaleLink(id: string) {
    this.assertCanSetPrices();
    const secret = randomBytes(24).toString('base64url');
    const expiresAt = new Date(Date.now() + 14 * 86_400_000);
    const slug = await this.tenantPrisma.run(async (tx) => {
      const customer = await tx.customer.findUnique({ where: { id } });
      if (!customer) throw new NotFoundException('Customer not found');
      if (!customer.isWholesale) throw new BadRequestException('Mark this customer as wholesale first');
      const store = await tx.onlineStore.findUnique({ where: { organizationId: customer.organizationId }, select: { slug: true } });
      if (!store?.slug) throw new BadRequestException('Set up your online shop first (Settings, Online shop)');
      await tx.customer.update({ where: { id }, data: { wholesaleLinkHash: sha256(secret), wholesaleLinkExpiresAt: expiresAt } });
      await this.audit.logInTx(tx, { action: 'customer.wholesale_link_made', entityType: 'Customer', entityId: id });
      return store.slug;
    });
    const base = (this.config.get<string>('STOREFRONT_BASE_URL') ?? 'https://shop.zarodashop.com').replace(/\/+$/, '');
    return { url: `${base}/s/${slug}/wholesale?k=${secret}`, expiresAt };
  }

  async create(dto: CreateCustomerDto) {
    const { organizationId } = getTenantStore();
    try {
      return await this.tenantPrisma.run((tx) =>
        tx.customer.create({
          data: { organizationId, name: dto.name, phone: dto.phone, kraPin: dto.kraPin },
        }),
      );
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2002'
      ) {
        throw new ConflictException(
          'A customer with this phone number already exists',
        );
      }
      throw e;
    }
  }

  /** Changes a customer's name or KRA PIN. */
  async update(id: string, dto: UpdateCustomerDto) {
    return this.tenantPrisma.run(async (tx) => {
      const found = await tx.customer.findUnique({ where: { id } });
      if (!found) throw new NotFoundException('Customer not found');
      const wholesale = dto.isWholesale !== undefined && dto.isWholesale !== found.isWholesale ? dto.isWholesale : undefined;
      if (wholesale !== undefined) {
        this.assertCanSetPrices();
        await this.audit.logInTx(tx, {
          action: 'customer.wholesale_changed',
          entityType: 'Customer',
          entityId: id,
          before: { isWholesale: found.isWholesale },
          after: { isWholesale: wholesale },
        });
      }
      return tx.customer.update({
        where: { id },
        data: {
          name: dto.name,
          // an empty PIN clears it
          kraPin: dto.kraPin === undefined ? undefined : dto.kraPin || null,
          isWholesale: wholesale,
          // no longer wholesale: the online link goes too
          ...(wholesale === false ? { buyerId: null, wholesaleLinkHash: null, wholesaleLinkExpiresAt: null } : {}),
        },
      });
    });
  }

  findAll(filters: { search?: string }) {
    return this.tenantPrisma.run((tx) =>
      tx.customer.findMany({
        where: filters.search
          ? {
              OR: [
                { name: { contains: filters.search, mode: 'insensitive' } },
                { phone: { contains: filters.search } },
              ],
            }
          : undefined,
        orderBy: { name: 'asc' },
        take: 200,
      }),
    );
  }

  async findOne(id: string) {
    const customer = await this.tenantPrisma.run((tx) =>
      tx.customer.findUnique({ where: { id } }),
    );
    if (!customer) throw new NotFoundException('Customer not found');
    return customer;
  }

  /** For callers already inside a TenantScopedPrismaService transaction (SalesService) - see InventoryTransactionsService.recordInTx for why this split exists. */
  findByIdInTx(tx: TenantTx, id: string) {
    return tx.customer.findUnique({ where: { id } });
  }

  adjustPointsInTx(tx: TenantTx, customerId: string, delta: number) {
    return tx.customer.update({
      where: { id: customerId },
      data: { loyaltyPoints: { increment: delta } },
    });
  }
}
