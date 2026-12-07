import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { PrismaService } from '../common/prisma/prisma.service';
import { KEEP_FILE_DAYS } from './data-import.service';

const FIRST_RUN_DELAY_MS = 5 * 60_000;
const INTERVAL_MS = 6 * 60 * 60_000;

/**
 * Deletes the files of assisted imports once their 30 days are up (Data Protection Act 2019). The businesses to look at come
 * from the platform audit log (every assisted import is logged there), so no tenant's rows are read across tenants.
 * IMPORT_FILE_PURGE=off turns it off.
 */
@Injectable()
export class ImportFilePurgeService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ImportFilePurgeService.name);
  private firstRun?: ReturnType<typeof setTimeout>;
  private interval?: ReturnType<typeof setInterval>;

  constructor(private readonly prisma: PrismaService) {}

  onModuleInit() {
    if (
      process.env.IMPORT_FILE_PURGE === 'off' ||
      process.env.NODE_ENV === 'test'
    )
      return;
    this.firstRun = setTimeout(() => void this.tick(), FIRST_RUN_DELAY_MS);
    this.firstRun.unref();
    this.interval = setInterval(() => void this.tick(), INTERVAL_MS);
    this.interval.unref();
  }

  onModuleDestroy() {
    if (this.firstRun) clearTimeout(this.firstRun);
    if (this.interval) clearInterval(this.interval);
  }

  /** Public so a test (or a one-off script) can run one pass. */
  async tick(now = new Date()) {
    try {
      const since = new Date(
        now.getTime() - (KEEP_FILE_DAYS + 30) * 86_400_000,
      );
      const orgs = await this.prisma.platformAuditLog.findMany({
        where: {
          action: 'platform_admin.assisted_import',
          createdAt: { gte: since },
          organizationId: { not: null },
        },
        distinct: ['organizationId'],
        select: { organizationId: true },
      });
      let deleted = 0;
      for (const { organizationId } of orgs) {
        deleted += await this.prisma.$transaction(async (tx) => {
          await tx.$executeRaw`SELECT set_config('app.current_tenant', ${organizationId!}, true)`;
          return (
            await tx.dataImportFile.deleteMany({
              where: { deleteAfter: { lt: now } },
            })
          ).count;
        });
      }
      if (deleted)
        this.logger.log(
          { deleted },
          'Assisted import files deleted after 30 days',
        );
      return deleted;
    } catch (e) {
      this.logger.error(
        { err: e instanceof Error ? e.message : e },
        'Import file purge failed',
      );
      return 0;
    }
  }
}
