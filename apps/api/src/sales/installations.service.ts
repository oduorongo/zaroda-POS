import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InstallationStatus } from '@prisma/client';
import { TenantScopedPrismaService } from '../common/prisma/tenant-scoped-prisma.service';
import { AuditLogService } from '../common/audit/audit-log.service';
import { getTenantStore } from '../common/tenant/tenant-context';

/** Installations sold at the till to be done later: the list to work from, and marking each one done or called off. */
@Injectable()
export class InstallationsService {
  constructor(
    private readonly tenantPrisma: TenantScopedPrismaService,
    private readonly auditLog: AuditLogService,
  ) {}

  list(status?: InstallationStatus, branchId?: string) {
    return this.tenantPrisma.run((tx) =>
      tx.installation.findMany({
        where: { status, branchId },
        orderBy: { createdAt: status === 'PENDING' ? 'asc' : 'desc' },
        take: 200,
        include: {
          branch: { select: { name: true } },
          sale: {
            select: {
              id: true,
              total: true,
              createdAt: true,
              customer: { select: { name: true, phone: true } },
              lineItems: {
                select: { quantity: true, unitPrice: true, taxAmount: true, isService: true, fitLater: true, variant: { select: { name: true, product: { select: { name: true } } } } },
              },
            },
          },
        },
      }),
    );
  }

  /** DONE: the work is finished. CANCELLED: it will not be done (pay the customer back, if at all, with a refund on the sale). */
  async close(id: string, status: 'DONE' | 'CANCELLED', note?: string) {
    const { orgUserId } = getTenantStore();
    return this.tenantPrisma.run(async (tx) => {
      const before = await tx.installation.findUnique({ where: { id } });
      if (!before) throw new NotFoundException('Installation not found');
      if (before.status !== 'PENDING') throw new BadRequestException(`This installation is already ${before.status.toLowerCase()}`);
      const after = await tx.installation.update({ where: { id }, data: { status, note: note?.trim() || null, doneAt: new Date(), doneById: orgUserId } });
      await this.auditLog.logInTx(tx, {
        action: status === 'DONE' ? 'installation.done' : 'installation.cancelled',
        entityType: 'Installation',
        entityId: id,
        before: { status: before.status },
        after: { status, note: after.note },
      });
      return after;
    });
  }
}
