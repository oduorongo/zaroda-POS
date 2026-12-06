import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma, QboConnection } from '@prisma/client';
import { createHash, randomBytes } from 'crypto';
import { AuditLogService } from '../common/audit/audit-log.service';
import {
  decryptSecret,
  encryptSecret,
  parseEncryptionKey,
} from '../common/crypto/secret-box';
import {
  TenantScopedPrismaService,
  TenantTx,
} from '../common/prisma/tenant-scoped-prisma.service';
import { getTenantStore } from '../common/tenant/tenant-context';
import { toCents } from '../accounting/ledger-posting.util';
import { addDays, nairobiDayOf } from '../reports/profit.util';
import { QboClient, QboFault, Tokens } from './qbo.client';
import {
  AccountMap,
  buildJournal,
  daysBetween,
  fingerprint,
  isStale,
  needsEntities,
  netLines,
  sameFamily,
  suggestMap,
} from './qbo.util';
import { ConnectQboDto, QboSettingsDto } from './dto/quickbooks.dto';

const DAYS_PER_RUN = 31;
const MAX_BACKFILL_DAYS = 400;
const LEASE_MS = 10 * 60_000;
const CUSTOMER_NAME = 'Zaroda POS customers';
const VENDOR_NAME = 'Zaroda POS suppliers';
const hash = (s: string) => createHash('sha256').update(s).digest('hex');
const dayKey = (d: Date | null | undefined) =>
  d ? d.toISOString().slice(0, 10) : null;
const dateOf = (day: string) => new Date(`${day}T00:00:00.000Z`);

export interface SyncResult {
  busy?: boolean;
  sent: number;
  updated: number;
  removed: number;
  empty: number;
  blocked: number;
  failed: number;
  more: boolean;
}

/**
 * The link from a business's Zaroda books to its QuickBooks Online company. Each closed day of the ledger (every account's
 * debits less credits) goes to QuickBooks as one journal entry, dated that day; a day whose books change later is updated there,
 * and one that comes to nothing is removed. Nothing is sent until the owner has matched the accounts and switched it on.
 */
@Injectable()
export class QuickbooksService {
  private readonly logger = new Logger(QuickbooksService.name);

  constructor(
    private readonly tenantPrisma: TenantScopedPrismaService,
    private readonly client: QboClient,
    private readonly config: ConfigService,
    private readonly auditLog: AuditLogService,
  ) {}

  private get key() {
    return parseEncryptionKey(
      this.config.get<string>('SECRETS_ENCRYPTION_KEY'),
    );
  }

  private connection(tx: TenantTx) {
    return tx.qboConnection.findUnique({
      where: { organizationId: getTenantStore().organizationId },
    });
  }

  async status() {
    return this.tenantPrisma.run(async (tx) => {
      const c = await this.connection(tx);
      const [accounts, days] = await Promise.all([
        tx.ledgerAccount.findMany({
          where: { active: true },
          select: {
            id: true,
            code: true,
            name: true,
            type: true,
            systemKey: true,
          },
          orderBy: { code: 'asc' },
        }),
        tx.qboDaySync.findMany({ orderBy: { day: 'desc' }, take: 60 }),
      ]);
      return {
        available: this.client.configured,
        connected: !!c?.refreshTokenEncrypted,
        companyName: c?.companyName ?? null,
        homeCurrency: c?.homeCurrency ?? null,
        sandbox: this.client.sandbox,
        startDate: dayKey(c?.startDate),
        enabled: c?.enabled ?? false,
        accountMap: (c?.accountMap ?? {}) as unknown as AccountMap,
        lastRunAt: c?.lastRunAt ?? null,
        lastError: c?.lastError ?? null,
        reconnectBy: c?.refreshExpiresAt ?? null,
        accounts,
        days: days.map((d) => ({
          day: dayKey(d.day),
          status: d.status,
          total: d.total,
          message: d.message,
          sentAt: d.sentAt,
          qboEntryId: d.qboEntryId,
        })),
      };
    });
  }

  async startConnect() {
    if (!this.client.configured)
      throw new BadRequestException(
        'The QuickBooks link is not switched on for Zaroda yet',
      );
    const state = randomBytes(24).toString('base64url');
    const { organizationId } = getTenantStore();
    const data = {
      stateHash: hash(state),
      stateExpiresAt: new Date(Date.now() + 15 * 60_000),
    };
    await this.tenantPrisma.run((tx) =>
      tx.qboConnection.upsert({
        where: { organizationId },
        create: { organizationId, ...data },
        update: data,
      }),
    );
    return { url: this.client.authUrl(state) };
  }

  async finishConnect(dto: ConnectQboDto) {
    const { organizationId } = getTenantStore();
    const pending = await this.tenantPrisma.run((tx) => this.connection(tx));
    if (
      !pending?.stateHash ||
      pending.stateHash !== hash(dto.state) ||
      !pending.stateExpiresAt ||
      pending.stateExpiresAt < new Date()
    )
      throw new BadRequestException(
        'This QuickBooks sign-in has expired or was not started here. Press Connect to QuickBooks again.',
      );
    const tokens = await this.client.exchangeCode(dto.code);
    const company = await this.client.company(dto.realmId, tokens.accessToken);
    const otherCompany = !!pending.realmId && pending.realmId !== dto.realmId;

    return this.tenantPrisma.run(async (tx) => {
      // a different QuickBooks company: what was matched and sent belongs to the old one
      if (otherCompany) await tx.qboDaySync.deleteMany({});
      const after = await tx.qboConnection.update({
        where: { organizationId },
        data: {
          ...this.tokenData(tokens),
          realmId: dto.realmId,
          companyName: company.name,
          homeCurrency: company.homeCurrency,
          stateHash: null,
          stateExpiresAt: null,
          connectedAt: new Date(),
          lastError: null,
          startDate: pending.startDate ?? dateOf(nairobiDayOf(new Date())),
          ...(otherCompany
            ? {
                accountMap: {},
                customerRef: null,
                vendorRef: null,
                enabled: false,
                watermark: null,
              }
            : {}),
        },
      });
      await this.auditLog.logInTx(tx, {
        action: 'quickbooks.connect',
        entityType: 'QboConnection',
        entityId: organizationId,
        after: {
          realmId: dto.realmId,
          companyName: company.name,
          homeCurrency: company.homeCurrency,
          otherCompany,
        },
      });
      return {
        companyName: after.companyName,
        homeCurrency: after.homeCurrency,
      };
    });
  }

  /** Intuit's test companies are never in KES, so test mode sends to them anyway. */
  private wrongCurrency(c: { homeCurrency: string | null }) {
    return !!c.homeCurrency && c.homeCurrency !== 'KES' && !this.client.sandbox;
  }

  private tokenData(t: Tokens) {
    return {
      accessTokenEncrypted: encryptSecret(t.accessToken, this.key),
      refreshTokenEncrypted: encryptSecret(t.refreshToken, this.key),
      accessExpiresAt: t.accessExpiresAt,
      refreshExpiresAt: t.refreshExpiresAt,
    };
  }

  async disconnect() {
    const { organizationId } = getTenantStore();
    const c = await this.tenantPrisma.run((tx) => this.connection(tx));
    if (c?.refreshTokenEncrypted)
      await this.client.revoke(
        decryptSecret(c.refreshTokenEncrypted, this.key),
      );
    await this.tenantPrisma.run(async (tx) => {
      await tx.qboConnection.updateMany({
        where: { organizationId },
        data: {
          accessTokenEncrypted: null,
          refreshTokenEncrypted: null,
          accessExpiresAt: null,
          refreshExpiresAt: null,
          enabled: false,
        },
      });
      await this.auditLog.logInTx(tx, {
        action: 'quickbooks.disconnect',
        entityType: 'QboConnection',
        entityId: organizationId,
        before: { companyName: c?.companyName },
      });
    });
    return { connected: false };
  }

  /** A working access token, refreshed (and the new refresh token saved at once: Intuit replaces it) when it is about to end. */
  private async accessToken(c: QboConnection): Promise<string> {
    if (!c.refreshTokenEncrypted || !c.realmId)
      throw new BadRequestException('Connect to QuickBooks first');
    if (
      c.accessTokenEncrypted &&
      c.accessExpiresAt &&
      c.accessExpiresAt.getTime() > Date.now() + 5 * 60_000
    )
      return decryptSecret(c.accessTokenEncrypted, this.key);
    let tokens: Tokens;
    try {
      tokens = await this.client.refresh(
        decryptSecret(c.refreshTokenEncrypted, this.key),
      );
    } catch (e) {
      if (e instanceof BadRequestException)
        await this.tenantPrisma.run((tx) =>
          tx.qboConnection.update({
            where: { organizationId: c.organizationId },
            data: {
              accessTokenEncrypted: null,
              refreshTokenEncrypted: null,
              enabled: false,
              lastError:
                'QuickBooks ended the connection. Connect to QuickBooks again.',
            },
          }),
        );
      throw e;
    }
    await this.tenantPrisma.run((tx) =>
      tx.qboConnection.update({
        where: { organizationId: c.organizationId },
        data: this.tokenData(tokens),
      }),
    );
    return tokens.accessToken;
  }

  private async live() {
    const c = await this.tenantPrisma.run((tx) => this.connection(tx));
    if (!c) throw new BadRequestException('Connect to QuickBooks first');
    return { c, token: await this.accessToken(c) };
  }

  /** The QuickBooks company's accounts, and a first guess for the Zaroda accounts not matched yet. */
  async qboAccounts() {
    const { c, token } = await this.live();
    const accounts = await this.client.accounts(c.realmId!, token);
    const zaroda = await this.tenantPrisma.run((tx) =>
      tx.ledgerAccount.findMany({
        where: { active: true },
        select: {
          id: true,
          code: true,
          name: true,
          type: true,
          systemKey: true,
        },
      }),
    );
    return {
      accounts,
      suggested: suggestMap(
        zaroda,
        accounts,
        c.accountMap as unknown as AccountMap,
      ),
    };
  }

  async saveSettings(dto: QboSettingsDto) {
    const { organizationId } = getTenantStore();
    const today = nairobiDayOf(new Date());
    if (dto.startDate && dto.startDate > today)
      throw new BadRequestException(
        'The first day to send cannot be in the future',
      );
    if (dto.startDate && dto.startDate < addDays(today, -MAX_BACKFILL_DAYS))
      throw new BadRequestException(
        `The first day to send can be at most ${MAX_BACKFILL_DAYS} days ago`,
      );

    let map: AccountMap | undefined;
    if (dto.accountMap) {
      const { c, token } = await this.live();
      const qbo = new Map(
        (await this.client.accounts(c.realmId!, token)).map((a) => [a.id, a]),
      );
      const zaroda = new Map(
        (
          await this.tenantPrisma.run((tx) =>
            tx.ledgerAccount.findMany({
              select: { id: true, name: true, type: true },
            }),
          )
        ).map((a) => [a.id, a]),
      );
      map = {};
      for (const [zid, qid] of Object.entries(dto.accountMap)) {
        if (!qid) continue;
        const z = zaroda.get(zid);
        const q = qbo.get(qid);
        if (!z)
          throw new BadRequestException(
            'One of the Zaroda accounts was not found. Reload the page.',
          );
        if (!q)
          throw new BadRequestException(
            `The QuickBooks account chosen for "${z.name}" was not found. Reload the page.`,
          );
        if (!sameFamily(z.type, q.type))
          throw new BadRequestException(
            `"${z.name}" is ${z.type.toLowerCase()}, but the QuickBooks account "${q.name}" is ${q.type}. Choose an account of the same kind.`,
          );
        map[zid] = q;
      }
    }

    return this.tenantPrisma.run(async (tx) => {
      const before = await this.connection(tx);
      if (!before?.refreshTokenEncrypted)
        throw new BadRequestException('Connect to QuickBooks first');
      if (dto.enabled && this.wrongCurrency(before))
        throw new BadRequestException(
          `This QuickBooks company keeps its books in ${before.homeCurrency}. Zaroda can only send to a company that uses KES.`,
        );
      const mapChanged =
        map && JSON.stringify(map) !== JSON.stringify(before.accountMap);
      const startChanged =
        dto.startDate && dto.startDate !== dayKey(before.startDate);
      const after = await tx.qboConnection.update({
        where: { organizationId },
        data: {
          ...(map
            ? { accountMap: map as unknown as Prisma.InputJsonValue }
            : {}),
          ...(dto.startDate ? { startDate: dateOf(dto.startDate) } : {}),
          ...(dto.enabled !== undefined ? { enabled: dto.enabled } : {}),
          // look at every day again: what was sent may now go to other accounts
          ...(mapChanged || startChanged ? { watermark: null } : {}),
        },
      });
      await this.auditLog.logInTx(tx, {
        action: 'quickbooks.settings',
        entityType: 'QboConnection',
        entityId: organizationId,
        before: {
          startDate: dayKey(before.startDate),
          enabled: before.enabled,
          accountMap: before.accountMap,
        },
        after: {
          startDate: dayKey(after.startDate),
          enabled: after.enabled,
          accountMap: after.accountMap,
        },
      });
      return { saved: true };
    });
  }

  /** The days to look at: closed days not yet sent (or that failed), and days the books changed since the last look. */
  private async daysToDo(tx: TenantTx, c: QboConnection): Promise<string[]> {
    const settings = await tx.ledgerSettings.findUnique({
      where: { organizationId: c.organizationId },
    });
    if (!settings?.lastPassAt || !c.startDate) return [];
    // a day is closed once it has ended and the books have been posted after that
    const today = nairobiDayOf(new Date());
    let last = addDays(nairobiDayOf(settings.lastPassAt), -1);
    if (last >= today) last = addDays(today, -1);
    const first = dayKey(c.startDate)!;
    if (last < first) return [];

    const done = new Set(
      (
        await tx.qboDaySync.findMany({
          where: {
            status: { in: ['SENT', 'EMPTY'] },
            day: { gte: c.startDate },
          },
          select: { day: true },
        })
      ).map((d) => dayKey(d.day)),
    );
    const notSent = daysBetween(first, last, MAX_BACKFILL_DAYS + 1).filter(
      (d) => !done.has(d),
    );
    const changed = await tx.$queryRaw<{ day: Date }[]>(Prisma.sql`
      SELECT DISTINCT "entryDate" AS day FROM journal_entries
      WHERE "organizationId" = ${c.organizationId} AND "entryDate" BETWEEN ${first}::date AND ${last}::date
        ${c.watermark ? Prisma.sql`AND "createdAt" >= ${c.watermark}` : Prisma.empty}`);
    return Array.from(
      new Set([...notSent, ...changed.map((r) => dayKey(r.day)!)]),
    ).sort();
  }

  private async dayLines(tx: TenantTx, organizationId: string, day: string) {
    const rows = await tx.$queryRaw<
      { accountId: string; debit: Prisma.Decimal; credit: Prisma.Decimal }[]
    >(Prisma.sql`
      SELECT l."accountId", sum(l.debit) AS debit, sum(l.credit) AS credit
      FROM journal_lines l JOIN journal_entries e ON e.id = l."entryId"
      WHERE l."organizationId" = ${organizationId} AND e."entryDate" = ${day}::date
      GROUP BY l."accountId"`);
    return netLines(
      rows.map((r) => ({
        accountId: r.accountId,
        debitCents: toCents(r.debit),
        creditCents: toCents(r.credit),
      })),
    );
  }

  /** Sends a day again on the next run (e.g. its entry was deleted in QuickBooks). */
  async resendDay(day: string) {
    const { organizationId } = getTenantStore();
    return this.tenantPrisma.run(async (tx) => {
      const row = await tx.qboDaySync.findUnique({
        where: { organizationId_day: { organizationId, day: dateOf(day) } },
      });
      if (!row) throw new BadRequestException('That day has not been sent');
      await tx.qboDaySync.update({
        where: { id: row.id },
        data: {
          fingerprint: null,
          status: 'FAILED',
          message: 'Waiting to be sent again',
        },
      });
      await this.auditLog.logInTx(tx, {
        action: 'quickbooks.day.resend',
        entityType: 'QboDaySync',
        entityId: row.id,
        after: { day },
      });
      return { day };
    });
  }

  /** "Send now": says why nothing can be sent instead of doing nothing. */
  async syncNow() {
    const c = await this.tenantPrisma.run((tx) => this.connection(tx));
    if (!c?.refreshTokenEncrypted)
      throw new BadRequestException('Connect to QuickBooks first');
    if (!c.enabled)
      throw new BadRequestException('Switch on sending to QuickBooks first');
    const r = await this.syncOrg();
    if (r.busy)
      throw new BadRequestException(
        'Zaroda is already sending to QuickBooks. Try again in a few minutes.',
      );
    return r;
  }

  /** Sends what is due for the current business. One sender at a time; safe to call often. */
  async syncOrg(): Promise<SyncResult> {
    const { organizationId } = getTenantStore();
    const result: SyncResult = {
      sent: 0,
      updated: 0,
      removed: 0,
      empty: 0,
      blocked: 0,
      failed: 0,
      more: false,
    };
    const now = new Date();
    const claimed = await this.tenantPrisma.run((tx) =>
      tx.qboConnection.updateMany({
        where: {
          organizationId,
          enabled: true,
          refreshTokenEncrypted: { not: null },
          OR: [{ lockedUntil: null }, { lockedUntil: { lt: now } }],
        },
        data: { lockedUntil: new Date(now.getTime() + LEASE_MS) },
      }),
    );
    if (claimed.count === 0) return { ...result, busy: true };

    let lastError: string | null = null;
    try {
      const c = (await this.tenantPrisma.run((tx) => this.connection(tx)))!;
      if (this.wrongCurrency(c)) {
        lastError = `This QuickBooks company keeps its books in ${c.homeCurrency}, not KES. Nothing was sent.`;
        return result;
      }
      const days = await this.tenantPrisma.run((tx) => this.daysToDo(tx, c));
      if (days.length === 0) return result;
      let accessToken: string | null = null;
      const getToken = async () => (accessToken ??= await this.accessToken(c));
      // only days that call QuickBooks count towards a run's share; the rest are quick
      const calls = () =>
        result.sent + result.updated + result.removed + result.failed;
      const map = c.accountMap as unknown as AccountMap;
      const names = new Map(
        (
          await this.tenantPrisma.run((tx) =>
            tx.ledgerAccount.findMany({
              select: { id: true, code: true, name: true },
            }),
          )
        ).map((a) => [a.id, `${a.code} ${a.name}`]),
      );
      const refs = { customerRef: c.customerRef, vendorRef: c.vendorRef };

      for (const day of days) {
        if (calls() >= DAYS_PER_RUN) {
          result.more = true;
          break;
        }
        const existing = await this.tenantPrisma.run((tx) =>
          tx.qboDaySync.findUnique({
            where: { organizationId_day: { organizationId, day: dateOf(day) } },
          }),
        );
        try {
          const lines = await this.tenantPrisma.run((tx) =>
            this.dayLines(tx, organizationId, day),
          );
          const fp = fingerprint(lines, map);
          if (
            existing?.fingerprint === fp &&
            (existing.status === 'SENT' || existing.status === 'EMPTY')
          )
            continue;

          if (lines.length === 0) {
            const sentBefore = !!existing?.qboEntryId;
            if (sentBefore) {
              const token = await getToken();
              const live = await this.client.readJournal(
                c.realmId!,
                token,
                existing!.qboEntryId!,
              );
              if (live)
                await this.client.deleteJournal(
                  c.realmId!,
                  token,
                  live.id,
                  live.syncToken,
                );
              result.removed++;
            } else result.empty++;
            await this.record(
              day,
              {
                status: 'EMPTY',
                fingerprint: fp,
                qboEntryId: null,
                syncToken: null,
                total: 0,
                message: null,
                attempts: 0,
              },
              sentBefore ? 'removed' : null,
            );
            continue;
          }

          const { missing, totalCents } = buildJournal(day, lines, map, names);
          if (missing.length) {
            result.blocked++;
            await this.record(day, {
              status: 'BLOCKED',
              fingerprint: null,
              total: totalCents / 100,
              message: `Match these accounts to QuickBooks accounts: ${missing.join(', ')}`,
            });
            continue;
          }

          const token = await getToken();
          const need = needsEntities(lines, map);
          if (need.customer && !refs.customerRef)
            refs.customerRef = await this.saveRef(
              'customerRef',
              await this.client.party(
                c.realmId!,
                token,
                'Customer',
                CUSTOMER_NAME,
              ),
            );
          if (need.vendor && !refs.vendorRef)
            refs.vendorRef = await this.saveRef(
              'vendorRef',
              await this.client.party(c.realmId!, token, 'Vendor', VENDOR_NAME),
            );
          const body = buildJournal(day, lines, map, names, refs).body!;
          const saved = await this.send(
            c.realmId!,
            token,
            body,
            existing,
            `${organizationId}-${day}-${fp.slice(0, 16)}`,
          );
          if (existing?.qboEntryId && saved.id === existing.qboEntryId)
            result.updated++;
          else result.sent++;
          await this.record(
            day,
            {
              status: 'SENT',
              fingerprint: fp,
              qboEntryId: saved.id,
              syncToken: saved.syncToken,
              total: totalCents / 100,
              message: null,
              attempts: 0,
              sentAt: new Date(),
            },
            existing?.qboEntryId ? 'updated' : 'sent',
          );
        } catch (e) {
          if (
            !(e instanceof QboFault) &&
            !(e instanceof Error && /do not balance/.test(e.message))
          )
            throw e;
          result.failed++;
          lastError = e.message;
          await this.record(day, {
            status: 'FAILED',
            message: e.message.slice(0, 1000),
            attempts: (existing?.attempts ?? 0) + 1,
          });
        }
      }
      if (!result.more)
        await this.tenantPrisma.run((tx) =>
          tx.qboConnection.update({
            where: { organizationId },
            data: { watermark: now },
          }),
        );
      return result;
    } catch (e) {
      lastError =
        e instanceof Error ? e.message : 'Sending to QuickBooks failed';
      throw e;
    } finally {
      await this.tenantPrisma
        .run((tx) =>
          tx.qboConnection.updateMany({
            where: { organizationId },
            data: { lockedUntil: null, lastRunAt: new Date(), lastError },
          }),
        )
        .catch((err) =>
          this.logger.error(
            { err, organizationId },
            'Could not release the QuickBooks lock',
          ),
        );
    }
  }

  /** Creates the day's entry, or replaces the one already there (read again if it was changed in QuickBooks meanwhile). */
  private async send(
    realmId: string,
    token: string,
    body: Record<string, unknown>,
    existing: { qboEntryId: string | null; syncToken: string | null } | null,
    requestId: string,
  ) {
    if (!existing?.qboEntryId)
      return this.client.saveJournal(realmId, token, body, requestId);
    const replace = (syncToken: string) =>
      this.client.saveJournal(
        realmId,
        token,
        {
          ...body,
          Id: existing.qboEntryId,
          SyncToken: syncToken,
          sparse: false,
        },
        `${requestId}-${syncToken}`,
      );
    try {
      return await replace(existing.syncToken ?? '0');
    } catch (e) {
      if (!(e instanceof QboFault)) throw e;
      const live = await this.client.readJournal(
        realmId,
        token,
        existing.qboEntryId,
      );
      if (!live)
        return this.client.saveJournal(
          realmId,
          token,
          body,
          `${requestId}-new`,
        );
      if (!isStale(e.json) && live.syncToken === existing.syncToken) throw e;
      return replace(live.syncToken);
    }
  }

  private async saveRef(field: 'customerRef' | 'vendorRef', value: string) {
    const { organizationId } = getTenantStore();
    await this.tenantPrisma.run((tx) =>
      tx.qboConnection.update({
        where: { organizationId },
        data: { [field]: value },
      }),
    );
    return value;
  }

  private async record(
    day: string,
    data: Partial<Prisma.QboDaySyncUncheckedCreateInput>,
    audit: 'sent' | 'updated' | 'removed' | null = null,
  ) {
    const { organizationId } = getTenantStore();
    await this.tenantPrisma.run(async (tx) => {
      const row = await tx.qboDaySync.upsert({
        where: { organizationId_day: { organizationId, day: dateOf(day) } },
        create: { organizationId, day: dateOf(day), status: 'FAILED', ...data },
        update: data,
      });
      if (audit)
        await this.auditLog.logInTx(tx, {
          action: `quickbooks.day.${audit}`,
          entityType: 'QboDaySync',
          entityId: row.id,
          after: { day, total: row.total, qboEntryId: row.qboEntryId },
        });
    });
  }
}
