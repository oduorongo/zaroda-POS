import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Role } from '@prisma/client';
import { PrismaService } from '../common/prisma/prisma.service';
import { TenantScopedPrismaService } from '../common/prisma/tenant-scoped-prisma.service';
import { tenantContext } from '../common/tenant/tenant-context';
import { ResendEmailProvider } from '../notifications/resend-email.provider';
import { assistedEmail, importsUrl } from './assisted-import.util';
import { DataImportService, Staff } from './data-import.service';
import { RunImportDto } from './dto/data-import.dto';

/**
 * Assisted import: ZARODA staff bring records in for a business from platform-admin, exactly as the business would (same
 * checks, same limits, same undo). Runs as the business with the staff member named as the actor; the owner is emailed.
 */
@Injectable()
export class PlatformImportsService {
  private readonly logger = new Logger(PlatformImportsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantPrisma: TenantScopedPrismaService,
    private readonly imports: DataImportService,
    private readonly email: ResendEmailProvider,
  ) {}

  private async context(organizationId: string, platformAdminId: string) {
    const [org, admin] = await Promise.all([
      this.prisma.organization.findUnique({
        where: { id: organizationId },
        select: { id: true, name: true, industryType: true },
      }),
      this.prisma.platformAdmin.findUnique({
        where: { id: platformAdminId },
        select: { fullName: true },
      }),
    ]);
    if (!org) throw new NotFoundException('Business not found');
    const staff: Staff = {
      platformAdminId,
      name: admin?.fullName ?? 'ZARODA staff',
    };
    const as = <T>(fn: () => Promise<T>) =>
      tenantContext.run(
        {
          organizationId,
          orgUserId: `platform:${platformAdminId}`,
          role: Role.OWNER,
        },
        fn,
      );
    return { org, staff, as };
  }

  async kinds(organizationId: string, platformAdminId: string) {
    const { org, as } = await this.context(organizationId, platformAdminId);
    const [kinds, branches] = await as(() =>
      Promise.all([
        this.imports.kinds(),
        this.tenantPrisma.run((tx) =>
          tx.branch.findMany({
            select: { id: true, name: true },
            orderBy: { createdAt: 'asc' },
          }),
        ),
      ]),
    );
    return { business: org, kinds, branches };
  }

  async template(
    organizationId: string,
    platformAdminId: string,
    kind: string,
  ) {
    const { as } = await this.context(organizationId, platformAdminId);
    return as(() => this.imports.template(kind));
  }

  async list(organizationId: string, platformAdminId: string) {
    const { as } = await this.context(organizationId, platformAdminId);
    return as(() => this.imports.list());
  }

  async file(organizationId: string, platformAdminId: string, id: string) {
    const { as } = await this.context(organizationId, platformAdminId);
    return as(() => this.imports.file(id));
  }

  async run(
    organizationId: string,
    platformAdminId: string,
    kind: string,
    dto: RunImportDto,
  ) {
    const { org, staff, as } = await this.context(
      organizationId,
      platformAdminId,
    );
    const out = await as(() => this.imports.run(kind, dto, staff));
    if (out.import) {
      const label =
        (await as(() => this.imports.kinds())).find((k) => k.kind === kind)
          ?.label ?? kind;
      await this.notifyOwners(org, as, {
        business: org.name,
        staff: staff.name,
        kind: label,
        fileName: out.import.fileName,
        counts: out.import.created as Record<string, number>,
        url: importsUrl(org.industryType),
      });
    }
    return out;
  }

  async undo(
    organizationId: string,
    platformAdminId: string,
    id: string,
    reason: string,
  ) {
    const { org, staff, as } = await this.context(
      organizationId,
      platformAdminId,
    );
    const out = await as(() => this.imports.undo(id, reason, staff));
    const label =
      (await as(() => this.imports.kinds())).find(
        (k) => k.kind === out.import.kind,
      )?.label ?? out.import.kind;
    await this.notifyOwners(org, as, {
      business: org.name,
      staff: staff.name,
      kind: label,
      fileName: out.import.fileName,
      counts: out.undone,
      undone: reason,
      url: importsUrl(org.industryType),
    });
    return out;
  }

  /** Best effort: an email that does not go out never undoes the import. */
  private async notifyOwners(
    org: { id: string },
    as: <T>(fn: () => Promise<T>) => Promise<T>,
    mail: Parameters<typeof assistedEmail>[0],
  ) {
    try {
      const owners = await as(() =>
        this.tenantPrisma.run((tx) =>
          tx.orgUser.findMany({
            where: { role: Role.OWNER, isActive: true },
            select: { user: { select: { email: true } } },
          }),
        ),
      );
      const message = assistedEmail(mail);
      for (const o of owners)
        await this.email.sendEmail({ to: o.user.email, ...message });
    } catch (e) {
      this.logger.warn(
        { organizationId: org.id, err: e instanceof Error ? e.message : e },
        'Assisted import email not sent',
      );
    }
  }
}
