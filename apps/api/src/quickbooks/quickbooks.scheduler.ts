import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Role } from '@prisma/client';
import { PrismaService } from '../common/prisma/prisma.service';
import { tenantContext } from '../common/tenant/tenant-context';
import { QboClient } from './qbo.client';
import { QuickbooksService } from './quickbooks.service';

const FIRST_RUN_DELAY_MS = 10 * 60_000;
const INTERVAL_MS = 60 * 60_000;

/** Sends every connected business's closed days to QuickBooks once an hour. QBO_SCHEDULER=off turns it off ("Send now" still works). */
@Injectable()
export class QuickbooksScheduler implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(QuickbooksScheduler.name);
  private timers: ReturnType<typeof setTimeout>[] = [];
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly client: QboClient,
    private readonly quickbooks: QuickbooksService,
  ) {}

  onModuleInit() {
    if (
      !this.client.configured ||
      this.config.get('QBO_SCHEDULER') === 'off' ||
      process.env.NODE_ENV === 'test'
    )
      return;
    const first = setTimeout(() => void this.tick(), FIRST_RUN_DELAY_MS);
    const every = setInterval(() => void this.tick(), INTERVAL_MS);
    first.unref();
    every.unref();
    this.timers = [first, every];
  }

  onModuleDestroy() {
    this.timers.forEach((t) => clearTimeout(t));
  }

  async tick() {
    if (this.running) return;
    this.running = true;
    try {
      const orgs = await this.prisma.organization.findMany({
        select: { id: true },
      });
      for (const { id: organizationId } of orgs) {
        try {
          const r = await tenantContext.run(
            {
              organizationId,
              orgUserId: 'system:quickbooks',
              role: Role.OWNER,
            },
            () => this.quickbooks.syncOrg(),
          );
          if (r.sent || r.updated || r.removed || r.failed)
            this.logger.log({ organizationId, ...r }, 'Sent to QuickBooks');
        } catch (e) {
          this.logger.error(
            { err: e, organizationId },
            'Sending to QuickBooks failed for a business',
          );
        }
      }
    } finally {
      this.running = false;
    }
  }
}
