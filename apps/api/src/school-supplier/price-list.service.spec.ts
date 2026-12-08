/* eslint-disable @typescript-eslint/no-explicit-any */
import { Role } from '@prisma/client';
import { tenantContext } from '../common/tenant/tenant-context';
import { PriceListService } from './price-list.service';

const as = <T>(fn: () => Promise<T>) => tenantContext.run({ organizationId: 'org-1', orgUserId: 'u1', role: Role.OWNER }, fn);

function setup() {
  const tx = {
    productVariant: {
      findMany: jest.fn().mockResolvedValue([
        { id: 'v1', sku: 'EXB-96', price: 60 },
        { id: 'v2', sku: 'CHALK', price: 250 },
      ]),
      update: jest.fn().mockResolvedValue({}),
    },
  };
  const audit = { logInTx: jest.fn().mockResolvedValue(undefined) };
  const service = new PriceListService({ run: (fn: any) => fn(tx) } as any, audit as any);
  return { tx, audit, service };
}

describe('PriceListService.save', () => {
  it('saves school prices, and a changed counter price with an audit entry', async () => {
    const { tx, audit, service } = setup();
    const r = await as(() =>
      service.save({
        entries: [
          { variantId: 'v1', onSchoolList: true, schoolPrice: 60, price: 70 },
          { variantId: 'v2', onSchoolList: true, schoolPrice: 230, price: 250 },
        ],
      }),
    );
    expect(r).toEqual({ saved: 2, counterPricesChanged: 1 });
    expect(tx.productVariant.update.mock.calls.map((c) => c[0])).toEqual([
      { where: { id: 'v1' }, data: { onSchoolList: true, schoolPrice: 60, price: 70 } },
      { where: { id: 'v2' }, data: { onSchoolList: true, schoolPrice: 230, price: undefined } },
    ]);
    expect(audit.logInTx).toHaveBeenCalledTimes(1);
    expect(audit.logInTx.mock.calls[0][1]).toMatchObject({
      action: 'catalog.counter_price_changed',
      entityId: 'v1',
      before: { sku: 'EXB-96', price: 60 },
      after: { sku: 'EXB-96', price: 70 },
    });
  });

  it('refuses a product that is not found', async () => {
    const { service } = setup();
    await expect(as(() => service.save({ entries: [{ variantId: 'v9', schoolPrice: 1 }] }))).rejects.toThrow(/not found/);
  });
});
