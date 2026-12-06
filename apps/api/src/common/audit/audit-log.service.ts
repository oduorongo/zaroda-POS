import { Injectable } from '@nestjs/common';
import { TenantTx } from '../prisma/tenant-scoped-prisma.service';
import { getTenantStore } from '../tenant/tenant-context';

export interface AuditLogEntry {
  action: string;
  entityType: string;
  entityId: string;
  before?: unknown;
  after?: unknown;
  terminalId?: string;
}

/**
 * Every price override, void, discount, and refund must be traceable to a
 * user and timestamp (DESIGN.md §3). Deliberately takes an already-open
 * `tx` rather than opening its own transaction (unlike
 * TenantScopedPrismaService.run() callers elsewhere) - an audit entry must
 * commit or roll back atomically with the action it's recording, never
 * separately. Called from inside the same tenant-scoped transaction as
 * whatever it's auditing.
 */
@Injectable()
export class AuditLogService {
  async logInTx(tx: TenantTx, entry: AuditLogEntry) {
    const { organizationId, orgUserId } = getTenantStore();
    // Someone who is not staff (a construction portal user "portal:<id>", or "system:mpesa") is named in the entry
    // instead, since actorId must be a staff member.
    const external = orgUserId.includes(':') ? orgUserId : null;
    const after = entry.after === undefined ? undefined : (entry.after as object);
    await tx.auditLog.create({
      data: {
        organizationId,
        actorId: external ? null : orgUserId,
        action: entry.action,
        entityType: entry.entityType,
        entityId: entry.entityId,
        before:
          entry.before === undefined ? undefined : (entry.before as object),
        after: external ? { ...(after ?? {}), externalActor: external } : after,
        terminalId: entry.terminalId,
      },
    });
  }

  /** Many entries at once (a bulk import), in the same transaction as what they record. */
  async logManyInTx(tx: TenantTx, entries: AuditLogEntry[]) {
    if (entries.length === 0) return;
    const { organizationId, orgUserId } = getTenantStore();
    await tx.auditLog.createMany({
      data: entries.map((e) => ({
        organizationId,
        actorId: orgUserId.includes(':') ? null : orgUserId,
        action: e.action,
        entityType: e.entityType,
        entityId: e.entityId,
        before: e.before === undefined ? undefined : (e.before as object),
        after: e.after === undefined ? undefined : (e.after as object),
      })),
    });
  }
}
