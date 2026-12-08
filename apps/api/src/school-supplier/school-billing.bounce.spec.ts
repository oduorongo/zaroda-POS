import { Role } from '@prisma/client';
import { tenantContext } from '../common/tenant/tenant-context';
import { SchoolBillingService } from './school-billing.service';

const SCHOOL = {
  id: 's1',
  name: 'Uriri Mixed Secondary',
  contactName: 'Bursar',
  phone: '254711000001',
  email: null,
};

function setup(payment: Partial<{ method: string; status: string }> = {}) {
  const row = {
    id: 'p1',
    receiptNumber: 'RC-2026-0042',
    schoolId: SCHOOL.id,
    amount: 25000,
    method: 'CHEQUE',
    reference: '000731',
    status: 'RECEIVED',
    allocations: [{ invoiceId: 'i1', amount: 25000 }],
    school: SCHOOL,
    ...payment,
  };
  const tx = {
    $executeRaw: jest.fn().mockResolvedValue(1),
    supplierPayment: {
      findUnique: jest.fn().mockResolvedValue(row),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      update: jest.fn().mockResolvedValue({}),
      count: jest.fn().mockResolvedValue(1),
      findUniqueOrThrow: jest.fn().mockResolvedValue({
        ...row,
        status: 'BOUNCED',
        receivedOn: new Date('2026-12-01'),
        allocations: [],
        school: { id: 's1', name: SCHOOL.name },
      }),
    },
    supplierInvoice: {
      findUniqueOrThrow: jest.fn().mockResolvedValue({
        id: 'i1',
        total: 25000,
        amountPaid: 25000,
        creditAmount: 0,
        retentionHeld: 0,
        writtenOffAmount: 0,
        status: 'PAID',
      }),
      update: jest.fn().mockResolvedValue({}),
      create: jest
        .fn()
        .mockImplementation(({ data }) =>
          Promise.resolve({ id: 'fee1', ...data }),
        ),
    },
    expense: {
      create: jest
        .fn()
        .mockImplementation(({ data }) =>
          Promise.resolve({ id: 'exp1', ...data }),
        ),
    },
  };
  const tenantPrisma = {
    run: jest.fn((fn: (t: typeof tx) => unknown) => fn(tx)),
  };
  const numbers = { next: jest.fn().mockResolvedValue('INV-2026-0099') };
  const notifier = { notify: jest.fn().mockResolvedValue(undefined) };
  const audit = { logInTx: jest.fn().mockResolvedValue(undefined) };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const service = new SchoolBillingService(
    tenantPrisma as any,
    numbers as any,
    {} as any,
    notifier as any,
    audit as any,
  );
  jest
    .spyOn(service, 'letterhead')
    .mockResolvedValue({ name: 'Uriri Books' } as never);
  const bounce = (dto: Parameters<SchoolBillingService['bouncePayment']>[1]) =>
    tenantContext.run(
      { organizationId: 'org', orgUserId: 'u1', role: Role.OWNER },
      () => service.bouncePayment('p1', dto),
    );
  return { bounce, tx, notifier, audit, numbers };
}

describe('a cheque that bounces', () => {
  it('undoes the receipt, writes it to the audit log and tells the school', async () => {
    const { bounce, tx, audit, notifier } = setup();
    await bounce({ reason: 'Insufficient funds' });
    expect(tx.supplierInvoice.update.mock.calls[0][0].data.amountPaid).toBe(0);
    expect(audit.logInTx.mock.calls[0][1]).toMatchObject({
      action: 'school_payment.bounced',
      entityId: 'p1',
      after: { reason: 'Insufficient funds', bankCharge: 0, fee: 0 },
    });
    expect(notifier.notify.mock.calls[0][3]).toContain(
      'cheque 000731 for KES 25000.00 (receipt RC-2026-0042) was returned unpaid',
    );
    expect(tx.expense.create).not.toHaveBeenCalled();
    expect(tx.supplierInvoice.create).not.toHaveBeenCalled();
  });

  it("records the bank's charge as a bank-charges expense linked to the cheque", async () => {
    const { bounce, tx } = setup();
    await bounce({ reason: 'Account closed', bankCharge: 1500 });
    expect(tx.expense.create.mock.calls[0][0].data).toMatchObject({
      category: 'CHARGES',
      amount: 1500,
      paidWith: 'BANK',
      branchId: null,
    });
    expect(tx.expense.create.mock.calls[0][0].data.description).toContain(
      'RC-2026-0042',
    );
    expect(tx.supplierPayment.update).toHaveBeenCalledWith({
      where: { id: 'p1' },
      data: { bounceExpenseId: 'exp1' },
    });
  });

  it("adds a bounced-cheque fee to the school's account as its own invoice, and says so in the message", async () => {
    const { bounce, tx, notifier } = setup();
    await bounce({ reason: 'Insufficient funds', fee: 2000 });
    expect(tx.supplierInvoice.create.mock.calls[0][0].data).toMatchObject({
      invoiceNumber: 'INV-2026-0099',
      schoolId: 's1',
      bouncedPaymentId: 'p1',
      subtotal: 2000,
      taxAmount: 0,
      total: 2000,
    });
    expect(notifier.notify.mock.calls[0][3]).toContain(
      'A bounced cheque fee of KES 2000.00 (invoice INV-2026-0099) has been added',
    );
  });

  it('counts the cheques this school has had bounce, this one included', async () => {
    const { bounce, tx } = setup();
    tx.supplierPayment.count.mockResolvedValue(3);
    const r = await bounce({ reason: 'Stopped' });
    expect(r.bouncedCheques).toBe(3);
  });

  it('refuses tax withheld, and a payment already bounced, without charging anything', async () => {
    await expect(
      setup({ method: 'WITHHOLDING_TAX' }).bounce({
        reason: 'x x x',
        bankCharge: 100,
      }),
    ).rejects.toThrow('cannot bounce');
    const s = setup();
    s.tx.supplierPayment.updateMany.mockResolvedValue({ count: 0 });
    await expect(
      s.bounce({ reason: 'again', bankCharge: 100, fee: 100 }),
    ).rejects.toThrow('already marked as bounced');
    expect(s.tx.expense.create).not.toHaveBeenCalled();
    expect(s.tx.supplierInvoice.create).not.toHaveBeenCalled();
  });
});
