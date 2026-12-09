/* eslint-disable @typescript-eslint/no-explicit-any */
import { Role } from '@prisma/client';
import { tenantContext } from '../common/tenant/tenant-context';
import { PriceListService } from './price-list.service';

const as = <T>(fn: () => Promise<T>) =>
  tenantContext.run(
    { organizationId: 'org-1', orgUserId: 'u1', role: Role.OWNER },
    fn,
  );

function setup() {
  const tx = {
    productVariant: {
      findMany: jest.fn().mockResolvedValue([
        { id: 'v1', sku: 'EXB-96', price: 60 },
        { id: 'v2', sku: 'CHALK', price: 250 },
      ]),
    },
    $executeRaw: jest.fn().mockResolvedValue(2),
  };
  const audit = { logManyInTx: jest.fn().mockResolvedValue(undefined) };
  const service = new PriceListService(
    { run: (fn: any) => fn(tx) } as any,
    audit as any,
  );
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
    const rows = JSON.parse(tx.$executeRaw.mock.calls[0][1]);
    expect(rows).toEqual([
      {
        id: 'v1',
        on_list: true,
        set_school: true,
        school_price: '60.00', set_wholesale: false, wholesale_price: null,
        price: '70.00',
      },
      {
        id: 'v2',
        on_list: true,
        set_school: true,
        school_price: '230.00', set_wholesale: false, wholesale_price: null,
        price: null,
      },
    ]);
    expect(audit.logManyInTx.mock.calls[0][1]).toEqual([
      {
        action: 'catalog.counter_price_changed',
        entityType: 'ProductVariant',
        entityId: 'v1',
        before: { sku: 'EXB-96', price: 60 },
        after: { sku: 'EXB-96', price: 70 },
      },
    ]);
  });

  it('refuses a product that is not found', async () => {
    const { service } = setup();
    await expect(
      as(() =>
        service.save({ entries: [{ variantId: 'v9', schoolPrice: 1 }] }),
      ),
    ).rejects.toThrow(/not found/);
  });
});
