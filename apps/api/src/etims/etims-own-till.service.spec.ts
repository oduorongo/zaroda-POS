/* eslint-disable @typescript-eslint/no-explicit-any */
import { Role } from '@prisma/client';
import { tenantContext } from '../common/tenant/tenant-context';
import { EtimsOwnTillService } from './etims-own-till.service';

const as = <T>(role: Role, fn: () => Promise<T>) =>
  tenantContext.run({ organizationId: 'org-1', orgUserId: 'u1', role }, fn);

const START = new Date('2026-12-01T00:00:00Z');

function line(name: string, quantity: number, unitPrice: number, taxAmount: number, rate: number | null) {
  return {
    variantId: `v-${name}`,
    quantity,
    unitPrice,
    taxAmount,
    variant: { name: null, product: { name, taxClass: rate === null ? null : { rate, isExempt: false } } },
  };
}

function order(over: Record<string, unknown> = {}) {
  return {
    id: 'o1',
    orderNumber: 'ZR-AAA111',
    buyerName: 'Akinyi',
    buyerPhone: '254711000001',
    mpesaReceiptNumber: 'SLK1',
    kraInvoiceNo: null,
    kraInvoiceAt: null,
    kraInvoiceBy: null,
    sale: {
      id: 's1',
      status: 'COMPLETED',
      createdAt: new Date('2026-12-02T08:00:00Z'),
      total: 1160,
      branch: { name: 'Main' },
      refunds: [],
      lineItems: [line('Unga', 2, 500, 160, 0.16)],
    },
    ...over,
  };
}

function setup(opts: { setting?: any; orders?: any[] } = {}) {
  const tx = {
    etimsSetting: { findFirst: jest.fn().mockResolvedValue(opts.setting === undefined ? { ownTillOnline: true, ownTillStartAt: START } : opts.setting) },
    onlineOrder: {
      findMany: jest.fn().mockResolvedValue(opts.orders ?? [order()]),
      count: jest.fn().mockResolvedValue(1),
      update: jest.fn().mockResolvedValue({}),
    },
    orgUser: { findUnique: jest.fn().mockResolvedValue({ user: { fullName: 'Wanjiru' } }) },
  };
  const audit = { logInTx: jest.fn().mockResolvedValue(undefined) };
  const service = new EtimsOwnTillService({ run: (fn: any) => fn(tx) } as any, audit as any);
  return { tx, audit, service };
}

describe('EtimsOwnTillService.list', () => {
  it('lists the orders still waiting since the mode was switched on, priced with VAT in, as the till takes them', async () => {
    const { tx, service } = setup();
    const r = await as(Role.OWNER, () => service.list());
    expect(tx.onlineOrder.findMany.mock.calls[0][0].where).toEqual({
      kraInvoiceNo: null,
      sale: { status: 'COMPLETED', createdAt: { gte: START } },
    });
    expect(r.waiting).toBe(1);
    expect(r.orders[0]).toMatchObject({
      orderNumber: 'ZR-AAA111',
      mpesaReceipt: 'SLK1',
      total: 1160,
      tax: 160,
      lines: [{ name: 'Unga', quantity: 2, unitPrice: 580, total: 1160, tax: 160, letter: 'B' }],
    });
  });

  it('takes the VAT out of an older online sale saved without it', async () => {
    const old = order();
    old.sale.lineItems = [line('Unga', 2, 580, 0, 0.16)];
    const r = await as(Role.OWNER, () => setup({ orders: [old] }).service.list());
    expect(r.orders[0].lines[0]).toMatchObject({ unitPrice: 580, total: 1160, tax: 160, letter: 'B' });
  });

  it('has nothing waiting while the mode is off, but a day can still be looked at (in Kenya time)', async () => {
    const off = setup({ setting: { ownTillOnline: false, ownTillStartAt: null } });
    expect(await as(Role.OWNER, () => off.service.list())).toEqual({ on: false, since: null, waiting: 0, orders: [] });
    expect(off.tx.onlineOrder.findMany).not.toHaveBeenCalled();

    await as(Role.OWNER, () => off.service.list('2026-12-02'));
    expect(off.tx.onlineOrder.findMany.mock.calls[0][0].where).toEqual({
      sale: { status: 'COMPLETED', createdAt: { gte: new Date('2026-12-01T21:00:00Z'), lt: new Date('2026-12-02T21:00:00Z') } },
    });
  });

  it('refuses a day that is not YYYY-MM-DD', async () => {
    await expect(as(Role.OWNER, () => setup().service.list('8 Dec'))).rejects.toThrow(/YYYY-MM-DD/);
  });
});

describe('EtimsOwnTillService.record', () => {
  const entry = (orderNumber: string, kraInvoiceNo: string) => ({ orderNumber, kraInvoiceNo });

  it('saves each number with who recorded it, skips one already the same, and reports the rows it could not use', async () => {
    const { tx, audit, service } = setup({
      orders: [
        { id: 'o1', orderNumber: 'ZR-1', kraInvoiceNo: null, sale: { status: 'COMPLETED' } },
        { id: 'o2', orderNumber: 'ZR-2', kraInvoiceNo: 'KRA-2', sale: { status: 'COMPLETED' } },
        { id: 'o3', orderNumber: 'ZR-3', kraInvoiceNo: null, sale: null },
      ],
    });
    const r = await as(Role.CASHIER, () =>
      service.record({ entries: [entry('ZR-1', 'KRA-1'), entry('ZR-2', 'KRA-2'), entry('ZR-3', 'KRA-3'), entry('ZR-9', 'KRA-9')] }),
    );
    expect(r).toEqual({
      saved: 1,
      unchanged: 1,
      problems: [
        { orderNumber: 'ZR-3', reason: expect.stringMatching(/not accepted/) },
        { orderNumber: 'ZR-9', reason: expect.stringMatching(/No online order/) },
      ],
    });
    expect(tx.onlineOrder.update).toHaveBeenCalledTimes(1);
    expect(tx.onlineOrder.update.mock.calls[0][0]).toMatchObject({
      where: { id: 'o1' },
      data: { kraInvoiceNo: 'KRA-1', kraInvoiceBy: 'Wanjiru', kraInvoiceAt: expect.any(Date) },
    });
    expect(audit.logInTx.mock.calls[0][1]).toMatchObject({ action: 'etims.own_till.record', entityId: 'o1', after: { kraInvoiceNo: 'KRA-1' } });
  });

  it('lets only an owner or manager change a number already recorded', async () => {
    const orders = [{ id: 'o2', orderNumber: 'ZR-2', kraInvoiceNo: 'KRA-2', sale: { status: 'COMPLETED' } }];
    const cashier = setup({ orders });
    const r = await as(Role.CASHIER, () => cashier.service.record({ entries: [entry('ZR-2', 'KRA-22')] }));
    expect(r.problems[0].reason).toMatch(/Already recorded as KRA-2/);
    expect(cashier.tx.onlineOrder.update).not.toHaveBeenCalled();

    const manager = setup({ orders });
    expect(await as(Role.MANAGER, () => manager.service.record({ entries: [entry('ZR-2', 'KRA-22')] }))).toMatchObject({ saved: 1 });
    expect(manager.audit.logInTx.mock.calls[0][1]).toMatchObject({ action: 'etims.own_till.correct', before: { kraInvoiceNo: 'KRA-2' } });
  });
});
