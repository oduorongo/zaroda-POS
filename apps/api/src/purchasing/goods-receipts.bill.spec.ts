import { Prisma, Role } from '@prisma/client';
import { tenantContext } from '../common/tenant/tenant-context';
import { GoodsReceiptsService } from './goods-receipts.service';

const SUPPLIER = { id: 's1', name: 'Uriri Wholesalers', paymentTermsDays: 30 };

function setup(receipt: {
  supplierId?: string | null;
  bills?: { id: string; billNumber: string; status: string }[];
  lines?: { quantityAccepted: number; unitCost: number | null }[];
  deliveryNote?: string | null;
}) {
  const row = {
    id: 'r1',
    receiptNumber: 'GRN-2026-0007',
    deliveryNote: 'DN-55',
    purchaseOrderId: null,
    supplierId: SUPPLIER.id,
    bills: [],
    lines: [
      { quantityAccepted: 10, unitCost: 150 },
      { quantityAccepted: 4, unitCost: 25.5 },
    ],
    ...receipt,
  };
  const tx = {
    $queryRaw: jest.fn().mockResolvedValue([]),
    goodsReceipt: {
      findUnique: jest.fn().mockResolvedValue(row),
      update: jest.fn().mockResolvedValue({}),
      findUniqueOrThrow: jest.fn().mockResolvedValue({
        id: 'r1',
        receiptNumber: row.receiptNumber,
        createdAt: new Date(),
        deliveryNote: null,
        notes: null,
        branch: null,
        supplier: null,
        purchaseOrder: null,
        bills: [],
        lines: [],
      }),
    },
    supplier: { findUnique: jest.fn().mockResolvedValue(SUPPLIER) },
    supplierBill: {
      create: jest
        .fn()
        .mockImplementation(({ data }) =>
          Promise.resolve({ id: 'bill1', ...data }),
        ),
    },
  };
  const tenantPrisma = {
    run: jest.fn((fn: (t: typeof tx) => unknown) => fn(tx)),
  };
  const audit = { logInTx: jest.fn().mockResolvedValue(undefined) };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const service = new GoodsReceiptsService(
    tenantPrisma as any,
    {} as any,
    audit as any,
  );
  const bill = (dto: Parameters<GoodsReceiptsService['billReceipt']>[1]) =>
    tenantContext.run(
      { organizationId: 'org', orgUserId: 'u1', role: Role.OWNER },
      () => service.billReceipt('r1', dto),
    );
  return { bill, tx, audit };
}

describe('recording the bill for a delivery already received', () => {
  it('bills the accepted stock at the prices on the receipt, linked to the receipt', async () => {
    const { bill, tx, audit } = setup({});
    const r = await bill({ billNumber: 'INV-900', billDate: '2026-12-01' });
    expect(tx.supplierBill.create.mock.calls[0][0].data).toMatchObject({
      supplierId: 's1',
      billNumber: 'INV-900',
      total: 1602,
      goodsReceiptId: 'r1',
      taxAmount: 0,
    });
    expect(r.bill).toMatchObject({
      billNumber: 'INV-900',
      total: 1602,
      dueDate: '2026-12-31',
    });
    expect(audit.logInTx.mock.calls[0][1]).toMatchObject({
      action: 'supplier_bill.created',
      entityId: 'bill1',
    });
  });

  it('uses the delivery note number when no invoice number is given', async () => {
    const { bill, tx } = setup({});
    await bill({});
    expect(tx.supplierBill.create.mock.calls[0][0].data.billNumber).toBe(
      'DN-55',
    );
  });

  it('refuses a second bill for the same delivery, but allows one after the first was voided', async () => {
    await expect(
      setup({
        bills: [{ id: 'b0', billNumber: 'INV-1', status: 'OPEN' }],
      }).bill({}),
    ).rejects.toThrow('already billed on INV-1');
    await expect(
      setup({
        bills: [{ id: 'b0', billNumber: 'INV-1', status: 'VOID' }],
      }).bill({}),
    ).resolves.toBeDefined();
  });

  it('asks for the invoice total when a line was received without a price, and takes the one given', async () => {
    const lines = [{ quantityAccepted: 10, unitCost: null }];
    await expect(setup({ lines }).bill({})).rejects.toThrow(
      'enter the total on the supplier',
    );
    const { bill, tx } = setup({ lines });
    await bill({ total: 1400 });
    expect(tx.supplierBill.create.mock.calls[0][0].data.total).toBe(1400);
  });

  it('needs a supplier, and puts the one chosen on the receipt', async () => {
    await expect(setup({ supplierId: null }).bill({})).rejects.toThrow(
      'Choose the supplier',
    );
    const { bill, tx } = setup({ supplierId: null });
    await bill({ supplierId: 's1' });
    expect(tx.goodsReceipt.update).toHaveBeenCalledWith({
      where: { id: 'r1' },
      data: { supplierId: 's1' },
    });
    await expect(setup({}).bill({ supplierId: 's2' })).rejects.toThrow(
      'came from Uriri Wholesalers',
    );
  });

  it('keeps the VAT within the bill and names a clashing invoice number', async () => {
    await expect(setup({}).bill({ taxAmount: 5000 })).rejects.toThrow(
      'VAT cannot be more',
    );
    const { bill, tx } = setup({});
    tx.supplierBill.create.mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError('dup', {
        code: 'P2002',
        clientVersion: 'x',
      }),
    );
    await expect(bill({ billNumber: 'INV-1' })).rejects.toThrow(
      'already has a bill numbered INV-1',
    );
  });
});
