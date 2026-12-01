import { ForbiddenException } from '@nestjs/common';
import { phoneKey, SchoolSalesService, SchoolSalesSyncController } from './school-sales';

const AGENT = { id: '11111111-2222-3333-4444-555555555555', teamId: 'team-1' };

const SELF = { id: '99999999-2222-3333-4444-555555555555', teamId: 'team-ongo', status: 'ACTIVE' };

function setup(existingSchools: string[] = [], selfSignupAgentId: string | null = null) {
  const prisma: any = {
    salesPayoutSettings: { findUnique: jest.fn().mockResolvedValue({ selfSignupAgentId }) },
    salesAgent: {
      findUnique: jest.fn(({ where }) => Promise.resolve(where.id === AGENT.id || where.email === 'jane@zaroda.test' ? AGENT : where.id === SELF.id ? SELF : null)),
      findMany: jest.fn().mockResolvedValue([{ ...AGENT, phone: '+254 712 345 678' }]),
    },
    salesSchool: {
      findUnique: jest.fn(({ where }) => Promise.resolve(existingSchools.includes(where.id) ? { id: where.id } : null)),
      findMany: jest.fn(({ where }) => Promise.resolve(where.id.in.filter((id: string) => existingSchools.includes(id) || id.startsWith('new')).map((id: string) => ({ id })))),
      create: jest.fn().mockResolvedValue({}),
      update: jest.fn().mockResolvedValue({}),
    },
    salesSchoolPayment: { createMany: jest.fn(({ data }) => Promise.resolve({ count: data.length })) },
    schoolSubscriptionReceipt: { createMany: jest.fn(({ data }) => Promise.resolve({ count: data.length })) },
  };
  const config: any = { get: jest.fn((k: string) => (k === 'SCHOOL_SALES_SYNC_KEY' ? 'k'.repeat(30) : undefined)) };
  return { prisma, config, service: new SchoolSalesService(prisma, config) };
}

const school = (id: string, agentRef: string) => ({ id, name: ` ${id} School `, signedUpAt: '2026-10-01T00:00:00Z', active: true, agentRef });

describe('SchoolSalesService', () => {
  it('reads a phone number however it was typed', () => {
    expect(phoneKey('0712345678')).toBe('712345678');
    expect(phoneKey('+254 712 345 678')).toBe('712345678');
    expect(phoneKey('123')).toBeNull();
  });

  it('credits new schools by link id, email or phone, and lists the ones it cannot match', async () => {
    const { service, prisma } = setup();
    const result = await service.sync({
      schools: [school('new-a', AGENT.id), school('new-b', 'Jane@Zaroda.test'), school('new-c', '0712345678'), school('new-d', 'nobody')],
    });
    expect(result).toEqual({ schoolsAdded: 3, unmatched: ['new-d'], paymentsAdded: 0, receiptsAdded: 0 });
    expect(prisma.salesSchool.create.mock.calls[0][0].data).toMatchObject({ id: 'new-a', name: 'new-a School', agentId: AGENT.id, teamId: 'team-1' });
  });

  it('gives schools with no or an unknown team member to the self sign-up person', async () => {
    const { service, prisma } = setup([], SELF.id);
    const result = await service.sync({ schools: [school('new-x', ''), school('new-y', 'nobody'), school('new-z', AGENT.id)] });
    expect(result).toEqual({ schoolsAdded: 3, unmatched: ['new-y'], paymentsAdded: 0, receiptsAdded: 0 });
    expect(prisma.salesSchool.create.mock.calls.map((c: any) => c[0].data.agentId)).toEqual([SELF.id, SELF.id, AGENT.id]);
  });

  it('never moves a school already credited, and stores payments only for known schools, prefixed', async () => {
    const { service, prisma } = setup(['old']);
    const result = await service.sync({
      schools: [school('old', 'someone-else')],
      payments: [
        { id: 'p1', schoolId: 'old', amountKes: 3000, paidAt: '2026-10-05T00:00:00Z' },
        { id: 'p2', schoolId: 'stranger', amountKes: 3000, paidAt: '2026-10-05T00:00:00Z' },
      ],
    });
    expect(prisma.salesSchool.create).not.toHaveBeenCalled();
    expect(prisma.salesSchool.update.mock.calls[0][0].data).toEqual({ name: 'old School', active: true });
    expect(prisma.salesSchoolPayment.createMany.mock.calls[0][0]).toMatchObject({ data: [{ id: 'school:p1', schoolId: 'old' }], skipDuplicates: true });
    expect(result.paymentsAdded).toBe(1);
  });

  it('the sync endpoint refuses a wrong or missing key', () => {
    const { service, config } = setup();
    const controller = new SchoolSalesSyncController(service, config);
    expect(() => controller.sync({ headers: {} } as any, {})).toThrow(ForbiddenException);
    expect(() => controller.sync({ headers: { 'x-sales-sync-key': 'wrong' } } as any, {})).toThrow(ForbiddenException);
    expect(controller.sync({ headers: { 'x-sales-sync-key': 'k'.repeat(30) } } as any, {})).toBeInstanceOf(Promise);
  });
});

describe('SchoolSalesSyncController key', () => {
  it('ignores spaces, line breaks and quotes around a pasted key, on either side', () => {
    const service: any = { sync: jest.fn().mockResolvedValue({}) };
    const config: any = { get: () => `"${'k'.repeat(30)}"\n` };
    const controller = new SchoolSalesSyncController(service, config);
    expect(() => controller.sync({ headers: { 'x-sales-sync-key': ` ${'k'.repeat(30)} ` } } as any, {})).not.toThrow();
  });

  it('says when the POS has no key, and when the lengths differ', () => {
    const service: any = { sync: jest.fn() };
    expect(() => new SchoolSalesSyncController(service, { get: () => undefined } as any).sync({ headers: {} } as any, {})).toThrow(/not set on the POS/);
    expect(() => new SchoolSalesSyncController(service, { get: () => 'k'.repeat(30) } as any).sync({ headers: { 'x-sales-sync-key': 'k'.repeat(29) } } as any, {})).toThrow(/got 29 characters, the POS key has 30/);
  });
});

describe('SchoolSalesService receipts for ZARODA books', () => {
  it("stores every school's payment once, prefixed, whether or not a marketer brought the school in", async () => {
    const { service, prisma } = setup();
    const result = await service.sync({ receipts: [{ id: 'p9', schoolId: 'any-school', schoolName: ' Kisumu Girls ', amountKes: 7200, paidAt: '2027-01-20T08:00:00Z', reference: 'UJK12AB' }] });
    expect(prisma.schoolSubscriptionReceipt.createMany.mock.calls[0][0]).toMatchObject({
      data: [{ id: 'school:p9', schoolId: 'any-school', schoolName: 'Kisumu Girls', amountKes: 7200, reference: 'UJK12AB' }],
      skipDuplicates: true,
    });
    expect(result.receiptsAdded).toBe(1);
  });
});
