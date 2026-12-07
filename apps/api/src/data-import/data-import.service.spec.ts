import { BadRequestException, ConflictException } from '@nestjs/common';
import { tenantContext } from '../common/tenant/tenant-context';
import { DataImportService } from './data-import.service';
import { ImportKind } from './import-kind';

const csv = (text: string) => ({
  fileName: 'f.csv',
  file: Buffer.from(text).toString('base64'),
});

function setup(
  opts: {
    done?: number;
    limit?: number;
    locked?: string;
    blockers?: number;
    createdAt?: Date;
  } = {},
) {
  const imports: Record<string, unknown>[] = [];
  const tx = {
    organization: {
      findUnique: jest.fn().mockResolvedValue({ industryType: 'RENTAL' }),
    },
    dataImport: {
      count: jest.fn().mockResolvedValue(opts.done ?? 0),
      findMany: jest.fn().mockResolvedValue([]),
      findUnique: jest.fn().mockResolvedValue({
        id: 'imp-1',
        kind: 'UNITS',
        status: 'DONE',
        createdAt: opts.createdAt ?? new Date(),
        created: { units: 2 },
      }),
      create: jest.fn(async ({ data }) => {
        imports.push(data);
        return { id: 'imp-1', ...data };
      }),
      update: jest.fn(async ({ data }) => ({
        id: 'imp-1',
        ...imports[imports.length - 1],
        ...data,
      })),
    },
    branch: { findMany: jest.fn().mockResolvedValue([{ id: 'b-1' }]) },
    $executeRaw: jest.fn(),
  };
  const kind: ImportKind = {
    kind: 'UNITS',
    label: 'Units',
    help: 'One row per unit',
    order: 50,
    needs: ['branchId'],
    columns: [{ name: 'label', required: true, help: 'Label' }],
    locked: opts.locked ? async () => opts.locked! : undefined,
    check: jest.fn(async (_tx, rows) => ({
      problems: rows.flatMap((r, i) =>
        r.label ? [] : [{ row: i + 2, field: 'label', message: 'Empty' }],
      ),
      willCreate: { units: rows.length },
      limits:
        opts.limit === undefined
          ? []
          : [{ label: 'Units', after: rows.length, limit: opts.limit }],
      plan: rows,
    })),
    write: jest.fn(async () => ({ units: 2 })),
    undoBlockers: jest.fn(async () =>
      Array.from({ length: opts.blockers ?? 0 }, (_, i) => ({
        record: `Unit ${i}`,
        reason: 'has a lease',
      })),
    ),
    undo: jest.fn(async () => ({ 'units removed': 2 })),
  };
  const audit = { logInTx: jest.fn() };
  const service = new DataImportService(
    { run: (fn: (t: unknown) => unknown) => fn(tx) } as never,
    { get: () => ({ importKinds: [kind] }) } as never,
    { all: () => [] } as never,
    audit as never,
  );
  const as = <T>(fn: () => Promise<T>) =>
    tenantContext.run(
      { organizationId: 'org-1', orgUserId: 'ou-1', role: 'OWNER' as never },
      fn,
    );
  return { service, tx, kind, audit, imports, as };
}

describe('DataImportService', () => {
  it('only checks unless told dryRun:false, and fills in the only branch', async () => {
    const { service, kind, tx, as } = setup();
    const out = await as(() => service.run('UNITS', csv('label\nA1\nA2')));
    expect(out).toMatchObject({
      dryRun: true,
      ok: true,
      rows: 2,
      willCreate: { units: 2 },
      limits: { exempt: true },
    });
    expect(kind.check).toHaveBeenCalledWith(
      tx,
      [{ label: 'A1' }, { label: 'A2' }],
      { options: { branchId: 'b-1' }, limitExempt: true },
    );
    expect(kind.write).not.toHaveBeenCalled();
    expect(tx.dataImport.create).not.toHaveBeenCalled();
  });

  it('shows header problems before any row is checked', async () => {
    const { service, kind, as } = setup();
    const out = await as(() => service.run('UNITS', csv('name\nA1')));
    expect(out.problems.map((p) => p.message)).toEqual([
      'The column label is missing. Use the template.',
      'The template has no column name. Rename or remove it.',
    ]);
    expect(kind.check).not.toHaveBeenCalled();
  });

  it('refuses a real import with problems and writes nothing', async () => {
    const { service, kind, tx, as } = setup();
    await expect(
      as(() =>
        service.run('UNITS', { ...csv('label\nA1\n\nA3'), dryRun: false }),
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(kind.write).not.toHaveBeenCalled();
    expect(tx.dataImport.create).not.toHaveBeenCalled();
  });

  it('lets the first import of a kind go over the plan limit and records it as exempt', async () => {
    const { service, imports, audit, as } = setup({ limit: 1 });
    const out = await as(() =>
      service.run('UNITS', { ...csv('label\nA1\nA2'), dryRun: false }),
    );
    expect(out.ok).toBe(true);
    expect(out.limits?.messages[0]).toMatch(/first import of this kind/);
    expect(imports[0]).toMatchObject({
      kind: 'UNITS',
      industryType: 'RENTAL',
      rowCount: 2,
      limitExempt: true,
      createdByOrgUserId: 'ou-1',
    });
    expect(audit.logInTx).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        action: 'data_import.created',
        after: expect.objectContaining({
          created: { units: 2 },
          limitExempt: true,
        }),
      }),
    );
  });

  it('blocks a later import over the limit with an upgrade prompt', async () => {
    const { service, kind, as } = setup({ limit: 1, done: 1 });
    const dry = await as(() => service.run('UNITS', csv('label\nA1\nA2')));
    expect(dry).toMatchObject({
      ok: false,
      limits: { exempt: false, upgrade: true },
    });
    expect(dry.problems[0]).toMatchObject({
      field: 'plan',
      message: expect.stringMatching(/Upgrade your plan/),
    });
    await expect(
      as(() =>
        service.run('UNITS', { ...csv('label\nA1\nA2'), dryRun: false }),
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(kind.write).not.toHaveBeenCalled();
  });

  it('refuses a kind the plan does not have, even the first time', async () => {
    const { service, as } = setup({
      locked: 'Units are on the Mwenye Nyumba plan',
    });
    await expect(
      as(() => service.run('UNITS', csv('label\nA1'))),
    ).rejects.toThrow('Units are on the Mwenye Nyumba plan');
  });

  it('does not know kinds of another business type', async () => {
    const { service, as } = setup();
    await expect(
      as(() => service.run('ANIMALS', csv('tag\n1'))),
    ).rejects.toThrow('no import of that kind');
  });

  it('undoes an import nothing depends on', async () => {
    const { service, kind, tx, audit, as } = setup();
    const out = await as(() => service.undo('imp-1', 'Wrong file'));
    expect(kind.undo).toHaveBeenCalledWith(tx, 'imp-1', 'Wrong file');
    expect(out.import).toMatchObject({
      status: 'UNDONE',
      undoReason: 'Wrong file',
      undoneByOrgUserId: 'ou-1',
    });
    expect(audit.logInTx).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ action: 'data_import.undone' }),
    );
  });

  it('refuses undo when records depend on the import, listing them', async () => {
    const { service, kind, as } = setup({ blockers: 2 });
    const e = await as(() => service.undo('imp-1', 'Wrong file')).catch(
      (x) => x,
    );
    expect(e).toBeInstanceOf(ConflictException);
    expect(e.getResponse().blockers).toHaveLength(2);
    expect(kind.undo).not.toHaveBeenCalled();
  });

  it('refuses undo after 14 days', async () => {
    const { service, as } = setup({
      createdAt: new Date(Date.now() - 15 * 86_400_000),
    });
    await expect(as(() => service.undo('imp-1', 'Late'))).rejects.toThrow(
      'within 14 days',
    );
  });
});
