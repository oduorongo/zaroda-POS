import { randomUUID } from 'crypto';
import { PrismaClient } from '@prisma/client';
import { AuditLogService } from '../src/common/audit/audit-log.service';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { TenantScopedPrismaService } from '../src/common/prisma/tenant-scoped-prisma.service';
import { tenantContext } from '../src/common/tenant/tenant-context';
import { CatalogImportService } from '../src/catalog/catalog-import.service';
import { OpeningBillsService } from '../src/purchasing/opening-bills.service';
import { CoreImportKinds } from '../src/data-import/core-kinds';
import { DataImportService } from '../src/data-import/data-import.service';
import { ImportFilePurgeService } from '../src/data-import/import-file-purge.service';
import { PlatformImportsService } from '../src/data-import/platform-imports.service';
import { ModuleRegistryService } from '../src/module-registry/module-registry.service';

/** Assisted import by ZARODA staff, against a real Postgres with rls.sql applied (skips without one). */
const hasDb = !!process.env.DATABASE_URL && !!process.env.DIRECT_URL;
const describeIfDb = hasDb ? describe : describe.skip;
jest.setTimeout(30_000);

const csv = (text: string, extra: object = {}) => ({
  fileName: 'suppliers.csv',
  file: Buffer.from(text).toString('base64'),
  ...extra,
});

describeIfDb('Assisted import', () => {
  let owner: PrismaClient;
  let prisma: PrismaService;
  let imports: DataImportService;
  let platform: PlatformImportsService;
  let purge: ImportFilePurgeService;
  const sent: { to: string; subject: string; text?: string }[] = [];
  let orgId: string;
  let orgUserId: string;
  let userId: string;
  let adminId: string;

  const asOwner = <T>(fn: () => Promise<T>) =>
    tenantContext.run(
      { organizationId: orgId, orgUserId, role: 'OWNER' as never },
      fn,
    );

  beforeAll(async () => {
    owner = new PrismaClient({
      datasources: { db: { url: process.env.DIRECT_URL } },
    });
    prisma = new PrismaService();
    await prisma.onModuleInit();
    const tenant = new TenantScopedPrismaService(prisma);
    const audit = new AuditLogService();
    const core = new CoreImportKinds(
      new CatalogImportService(tenant, audit),
      new OpeningBillsService(tenant, audit),
      audit,
    );
    imports = new DataImportService(
      tenant,
      new ModuleRegistryService({ on: () => undefined } as never),
      core,
      audit,
    );
    const email = {
      sendEmail: async (m: { to: string; subject: string; text?: string }) => {
        sent.push(m);
        return { sent: true };
      },
    };
    platform = new PlatformImportsService(
      prisma,
      tenant,
      imports,
      email as never,
    );
    purge = new ImportFilePurgeService(prisma);

    orgId = randomUUID();
    await owner.organization.create({
      data: { id: orgId, name: 'Uriri Duka', industryType: 'RETAIL' },
    });
    const user = await owner.user.create({
      data: {
        email: `assist-${randomUUID()}@example.com`,
        passwordHash: 'x',
        fullName: 'Duka Owner',
      },
    });
    userId = user.id;
    orgUserId = (
      await owner.orgUser.create({
        data: { organizationId: orgId, userId, role: 'OWNER' },
      })
    ).id;
    adminId = (
      await owner.platformAdmin.create({
        data: {
          email: `staff-${randomUUID()}@example.com`,
          passwordHash: 'x',
          fullName: 'Jane Achieng',
        },
      })
    ).id;
  });

  afterAll(async () => {
    await owner.auditLog.deleteMany({ where: { organizationId: orgId } });
    await owner.platformAuditLog.deleteMany({
      where: { platformAdminId: adminId },
    });
    await owner.organization.delete({ where: { id: orgId } });
    await owner.user.delete({ where: { id: userId } });
    await owner.platformAdmin.delete({ where: { id: adminId } });
    await owner.$disconnect();
    await prisma.onModuleDestroy?.();
  });

  const file = 'name,phone\nUriri Wholesalers Ltd,0722000111\nKisii Bakers,\n';

  it('checks and imports for the business as the staff member, and emails the owner', async () => {
    const view = await platform.kinds(orgId, adminId);
    expect(view.business.id).toBe(orgId);
    expect(view.kinds.map((k) => k.kind)).toContain('SUPPLIERS');
    expect(Array.isArray(view.branches)).toBe(true);
    const dry = await platform.run(orgId, adminId, 'SUPPLIERS', csv(file));
    expect(dry).toMatchObject({ ok: true, willCreate: { suppliers: 2 } });
    expect(sent).toHaveLength(0);

    const done = await platform.run(
      orgId,
      adminId,
      'SUPPLIERS',
      csv(file, { dryRun: false }),
    );
    expect(done.import).toMatchObject({
      assisted: true,
      createdByPlatformAdminId: adminId,
      createdByOrgUserId: null,
      limitExempt: false,
    });
    expect(
      await owner.supplier.count({
        where: { organizationId: orgId, importId: done.import!.id },
      }),
    ).toBe(2);

    const entry = await owner.auditLog.findFirstOrThrow({
      where: { organizationId: orgId, action: 'data_import.created' },
    });
    expect(entry.actorId).toBeNull();
    expect(entry.after).toMatchObject({
      by: 'ZARODA staff Jane Achieng',
      externalActor: `platform:${adminId}`,
    });
    expect(sent).toEqual([
      expect.objectContaining({
        subject: 'ZARODA brought in your suppliers for Uriri Duka',
        text: expect.stringContaining(
          'Jane Achieng from ZARODA brought in your suppliers from suppliers.csv: 2 suppliers.',
        ),
      }),
    ]);
  });

  it('shows the import to the business, keeps its file, and lets the owner undo it', async () => {
    const [run] = await asOwner(() => imports.list());
    expect(run).toMatchObject({
      assisted: true,
      file: { fileName: 'suppliers.csv' },
    });
    expect('content' in (run.file ?? {})).toBe(false);
    const kept = await asOwner(() => imports.file(run.id));
    expect(kept.content.toString()).toBe(file);

    const out = await asOwner(() => imports.undo(run.id, 'Not our suppliers'));
    expect(out.import).toMatchObject({
      status: 'UNDONE',
      undoneByOrgUserId: orgUserId,
      undoneByPlatformAdminId: null,
    });
    expect(
      await owner.supplier.count({ where: { organizationId: orgId } }),
    ).toBe(0);
  });

  it('deletes kept files once their 30 days are up, both of them here', async () => {
    const done = await platform.run(
      orgId,
      adminId,
      'SUPPLIERS',
      csv(file, { dryRun: false }),
    );
    await owner.platformAuditLog.create({
      data: {
        platformAdminId: adminId,
        action: 'platform_admin.assisted_import',
        entityType: 'DataImport',
        entityId: done.import!.id,
        organizationId: orgId,
      },
    });
    expect(await purge.tick(new Date(Date.now() + 29 * 86_400_000))).toBe(0);
    expect(await purge.tick(new Date(Date.now() + 31 * 86_400_000))).toBe(2);
    await expect(asOwner(() => imports.file(done.import!.id))).rejects.toThrow(
      'no longer kept',
    );
    expect(
      await owner.dataImport.count({ where: { id: done.import!.id } }),
    ).toBe(1);
  });

  it('refuses a business that does not exist', async () => {
    await expect(platform.kinds(randomUUID(), adminId)).rejects.toThrow(
      'Business not found',
    );
  });
});
