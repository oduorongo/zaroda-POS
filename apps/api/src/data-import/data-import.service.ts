import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataImport, Prisma } from '@prisma/client';
import { AuditLogService } from '../common/audit/audit-log.service';
import {
  TenantScopedPrismaService,
  TenantTx,
} from '../common/prisma/tenant-scoped-prisma.service';
import { getTenantStore } from '../common/tenant/tenant-context';
import { ModuleRegistryService } from '../module-registry/module-registry.service';
import { CoreImportKinds } from './core-kinds';
import {
  headerProblems,
  limitMessage,
  MAX_FILE_BYTES,
  overLimits,
  readFile,
  rowCountProblem,
  templateXlsx,
  undoWindowOpen,
} from './data-import.util';
import { RunImportDto } from './dto/data-import.dto';
import { ImportKind, ImportProblem } from './import-kind';
import { forType } from './templates-by-type';

/** ZARODA staff running an import for the business from platform-admin (assisted import). */
export interface Staff {
  platformAdminId: string;
  name: string;
}

export const KEEP_FILE_DAYS = 30;

export interface ImportPreview {
  dryRun: boolean;
  ok: boolean;
  rows: number;
  problems: ImportProblem[];
  willCreate: Record<string, number>;
  limits?: { exempt: boolean; messages: string[]; upgrade: boolean };
  import?: DataImport;
}

/**
 * Settings > Bring in your records (docs/imports/00-data-import.md). One shared flow for every business type: check the whole
 * file, show every problem, then write it all in ONE transaction. A business's first import of each kind is exempt from plan
 * count limits; feature gates always apply.
 */
@Injectable()
export class DataImportService {
  constructor(
    private readonly tenantPrisma: TenantScopedPrismaService,
    private readonly registry: ModuleRegistryService,
    private readonly core: CoreImportKinds,
    private readonly audit: AuditLogService,
  ) {}

  kindsFor(industryType: string): ImportKind[] {
    return [
      ...this.core.all().filter((k) => !k.hiddenFor?.includes(industryType)),
      ...(this.registry.get(industryType)?.importKinds ?? []),
    ].sort((a, b) => a.order - b.order);
  }

  private async industryType(tx: TenantTx) {
    const { organizationId } = getTenantStore();
    const org = await tx.organization.findUnique({
      where: { id: organizationId },
      select: { industryType: true },
    });
    return org?.industryType ?? 'RETAIL';
  }

  private async kind(tx: TenantTx, kind: string) {
    const industryType = await this.industryType(tx);
    const k = this.kindsFor(industryType).find((x) => x.kind === kind);
    if (!k)
      throw new NotFoundException('Your business has no import of that kind');
    return { k, industryType };
  }

  async kinds() {
    return this.tenantPrisma.run(async (tx) => {
      const industryType = await this.industryType(tx);
      const kinds = this.kindsFor(industryType);
      const last = await tx.dataImport.findMany({
        where: { status: 'DONE' },
        orderBy: { createdAt: 'desc' },
        distinct: ['kind'],
      });
      const done = new Set(last.map((i) => i.kind));
      return Promise.all(
        kinds.map(async (k) => ({
          ...forType(k, industryType),
          kind: k.kind,
          needs: k.needs ?? [],
          needsFirst: (k.requires ?? []).filter((r) => !done.has(r)),
          locked: k.locked ? await k.locked(tx) : null,
          firstImportExempt: !done.has(k.kind),
          last: last.find((i) => i.kind === k.kind) ?? null,
        })),
      );
    });
  }

  async template(kind: string) {
    const t = await this.tenantPrisma.run(async (tx) => {
      const { k, industryType } = await this.kind(tx, kind);
      return forType(k, industryType);
    });
    return {
      buffer: await templateXlsx(t),
      fileName: `${t.label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-template.xlsx`,
    };
  }

  list() {
    return this.tenantPrisma.run((tx) =>
      tx.dataImport.findMany({
        orderBy: { createdAt: 'desc' },
        take: 100,
        include: { file: { select: { fileName: true, deleteAfter: true } } },
      }),
    );
  }

  /** The file of an assisted import, while it is kept. */
  file(id: string) {
    return this.tenantPrisma.run(async (tx) => {
      const f = await tx.dataImportFile.findUnique({ where: { importId: id } });
      if (!f || f.deleteAfter < new Date())
        throw new NotFoundException(
          'The file is no longer kept (files are deleted after 30 days)',
        );
      return f;
    });
  }

  async run(
    kind: string,
    dto: RunImportDto,
    staff?: Staff,
  ): Promise<ImportPreview> {
    const buffer = Buffer.from(dto.file, 'base64');
    if (buffer.length > MAX_FILE_BYTES)
      throw new BadRequestException(
        'The file is bigger than 5 MB. Split it into smaller files.',
      );
    let file: Awaited<ReturnType<typeof readFile>>;
    try {
      file = await readFile(dto.fileName, buffer);
    } catch (e) {
      throw new BadRequestException(
        e instanceof Error && e.message.startsWith('Upload')
          ? e.message
          : 'The file could not be read. Save it again from the template as .xlsx or .csv.',
      );
    }
    const tooMany = rowCountProblem(file.rows.length);
    if (tooMany) throw new BadRequestException(tooMany);
    const dryRun = dto.dryRun !== false;

    return this.tenantPrisma
      .run(async (tx) => {
        const { organizationId, orgUserId } = getTenantStore();
        const { k, industryType } = await this.kind(tx, kind);
        const locked = k.locked ? await k.locked(tx) : null;
        if (locked)
          throw new BadRequestException({ message: locked, upgrade: true });
        if (!dryRun)
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`data-import:${organizationId}:${kind}`}))`;

        const preview = (
          problems: ImportProblem[],
          extra: Pick<ImportPreview, 'willCreate' | 'limits'>,
        ): ImportPreview => ({
          dryRun,
          ok: problems.length === 0,
          rows: file.rows.length,
          problems,
          ...extra,
        });
        const headers = headerProblems(file.headers, k.columns);
        if (headers.length)
          return this.refuseOrShow(
            dryRun,
            preview(headers, { willCreate: {} }),
          );

        const limitExempt =
          (await tx.dataImport.count({ where: { kind, status: 'DONE' } })) ===
          0;
        const options = { ...dto.options };
        if (k.needs?.includes('branchId') && !options.branchId) {
          const branches = await tx.branch.findMany({
            select: { id: true },
            take: 2,
          });
          if (branches.length === 1) options.branchId = branches[0].id;
        }
        const ctx = { options, limitExempt };
        const check = await k.check(tx, file.rows, ctx);
        const { over, blocked } = overLimits(check.limits, limitExempt);
        const problems = [
          ...check.problems,
          ...(blocked
            ? over.map((l) => ({
                row: 1,
                field: 'plan',
                message: limitMessage(l, false),
              }))
            : []),
        ];
        const out = preview(problems, {
          willCreate: check.willCreate,
          limits: {
            exempt: limitExempt,
            messages: over.map((l) => limitMessage(l, limitExempt)),
            upgrade: blocked,
          },
        });
        if (dryRun || problems.length) return this.refuseOrShow(dryRun, out);

        const run = await tx.dataImport.create({
          data: {
            organizationId,
            industryType,
            kind,
            fileName: dto.fileName.slice(0, 200),
            rowCount: file.rows.length,
            created: {},
            limitExempt: limitExempt && over.length > 0,
            createdByOrgUserId: orgUserId.includes(':') ? null : orgUserId,
            createdByPlatformAdminId: staff?.platformAdminId,
            assisted: !!staff,
          },
        });
        if (staff)
          await tx.dataImportFile.create({
            data: {
              organizationId,
              importId: run.id,
              fileName: run.fileName,
              content: buffer,
              deleteAfter: new Date(Date.now() + KEEP_FILE_DAYS * 86_400_000),
            },
          });
        const created = await k.write(tx, check, ctx, run.id);
        const saved = await tx.dataImport.update({
          where: { id: run.id },
          data: { created },
        });
        await this.audit.logInTx(tx, {
          action: 'data_import.created',
          entityType: 'DataImport',
          entityId: run.id,
          after: {
            kind,
            fileName: saved.fileName,
            rows: saved.rowCount,
            created,
            limitExempt: saved.limitExempt,
            options,
            ...(staff && { by: `ZARODA staff ${staff.name}` }),
          },
        });
        return { ...out, import: saved };
      })
      .catch((e) => {
        if (
          e instanceof Prisma.PrismaClientKnownRequestError &&
          e.code === 'P2002'
        )
          throw new ConflictException(
            'Something in the file was added by someone else while it was being imported. Nothing was imported - check the file again.',
          );
        throw e;
      });
  }

  private refuseOrShow(dryRun: boolean, out: ImportPreview): ImportPreview {
    if (dryRun) return out;
    throw new BadRequestException({
      message: `${out.problems.length} problem${out.problems.length === 1 ? '' : 's'} in the file. Nothing was imported.`,
      ...out,
    });
  }

  async undo(id: string, reason: string, staff?: Staff) {
    return this.tenantPrisma.run(async (tx) => {
      const run = await tx.dataImport.findUnique({ where: { id } });
      if (!run) throw new NotFoundException('Import not found');
      if (run.status !== 'DONE')
        throw new ConflictException('This import has already been undone');
      if (!undoWindowOpen(run.createdAt))
        throw new ConflictException(
          'An import can only be undone within 14 days',
        );
      const { k } = await this.kind(tx, run.kind);
      const blockers = await k.undoBlockers(tx, id);
      if (blockers.length)
        throw new ConflictException({
          message:
            'This import cannot be undone: records have been made since against what it brought in.',
          blockers: blockers.slice(0, 50),
          more: Math.max(0, blockers.length - 50),
        });
      const { orgUserId } = getTenantStore();
      const undone = await k.undo(tx, id, reason);
      const saved = await tx.dataImport.update({
        where: { id },
        data: {
          status: 'UNDONE',
          undoneAt: new Date(),
          undoneByOrgUserId: orgUserId.includes(':') ? null : orgUserId,
          undoneByPlatformAdminId: staff?.platformAdminId,
          undoReason: reason,
        },
      });
      await this.audit.logInTx(tx, {
        action: 'data_import.undone',
        entityType: 'DataImport',
        entityId: id,
        before: { status: 'DONE', created: run.created },
        after: {
          status: 'UNDONE',
          reason,
          undone,
          ...(staff && { by: `ZARODA staff ${staff.name}` }),
        },
      });
      return { import: saved, undone };
    });
  }
}
