import { Injectable } from '@nestjs/common';
import { TenantTx } from '../common/prisma/tenant-scoped-prisma.service';
import { documentNumber, todayKey } from './school-money.util';

export type DocumentKind = 'SO' | 'DN' | 'INV' | 'RC' | 'CN' | 'QT' | 'CT' | 'TJ' | 'PCV' | 'OB';

/**
 * Numbers for printed documents: SO-2026-0007 (order), DN- (delivery note), INV- (invoice), RC- (receipt), CN- (credit note), QT- (quotation), CT- (contract), OB- (opening balance). One running
 * count per business, per kind and per year, taken inside the caller's transaction with a single INSERT ... ON CONFLICT
 * DO UPDATE, so two people issuing documents at the same moment can never get the same number, and a number is only
 * used if the document is actually saved (the counter rolls back with it).
 */
@Injectable()
export class DocumentNumbersService {
  async next(
    tx: TenantTx,
    organizationId: string,
    kind: DocumentKind,
    now: Date = new Date(),
  ): Promise<string> {
    const year = Number(todayKey(now).slice(0, 4));
    const rows = await tx.$queryRaw<{ last: number }[]>`
      INSERT INTO document_counters ("organizationId", "kind", "year", "last")
      VALUES (${organizationId}, ${kind}, ${year}, 1)
      ON CONFLICT ("organizationId", "kind", "year") DO UPDATE SET "last" = document_counters."last" + 1
      RETURNING "last"`;
    return documentNumber(kind, year, Number(rows[0].last));
  }

  /** A block of numbers at once, in order (a bulk import). */
  async nextMany(tx: TenantTx, organizationId: string, kind: DocumentKind, count: number, now: Date = new Date()): Promise<string[]> {
    if (count <= 0) return [];
    const year = Number(todayKey(now).slice(0, 4));
    const rows = await tx.$queryRaw<{ last: number }[]>`
      INSERT INTO document_counters ("organizationId", "kind", "year", "last")
      VALUES (${organizationId}, ${kind}, ${year}, ${count})
      ON CONFLICT ("organizationId", "kind", "year") DO UPDATE SET "last" = document_counters."last" + ${count}
      RETURNING "last"`;
    const last = Number(rows[0].last);
    return Array.from({ length: count }, (_, i) => documentNumber(kind, year, last - count + 1 + i));
  }
}
