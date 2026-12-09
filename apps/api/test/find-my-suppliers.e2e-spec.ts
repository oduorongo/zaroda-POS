import { randomUUID } from 'crypto';
import { PrismaClient } from '@prisma/client';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { hashPin } from '../src/riders/rider-pin.util';
import { SchoolAuthService } from '../src/school-supplier/portal/school-auth.service';

/** The ZARODA SCHOOL app finds every supplier that registered the school's phone, proved by one supplier's PIN. */
const hasDb = !!process.env.DATABASE_URL && !!process.env.DIRECT_URL;
const describeIfDb = hasDb ? describe : describe.skip;
jest.setTimeout(30_000);

const PEPPER = 'test-pepper';

describeIfDb('Find my suppliers', () => {
  let owner: PrismaClient;
  let prisma: PrismaService;
  let auth: SchoolAuthService;
  const orgs: string[] = [];
  const phone = `2547${String(Math.floor(Math.random() * 1e8)).padStart(8, '0')}`;
  const local = `0${phone.slice(3)}`;
  const tag = randomUUID().slice(0, 6);

  beforeAll(async () => {
    owner = new PrismaClient({ datasources: { db: { url: process.env.DIRECT_URL } } });
    prisma = new PrismaService();
    await prisma.onModuleInit();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    auth = new SchoolAuthService(prisma, {} as any, { getOrThrow: () => PEPPER } as any, {} as any, {} as any);
    const supplier = async (name: string, schoolPhone: string, pin: string, status: 'ACTIVE' | 'PENDING' | 'SUSPENDED' = 'ACTIVE') => {
      const id = randomUUID();
      orgs.push(id);
      await owner.organization.create({ data: { id, name, industryType: 'SCHOOL_SUPPLIER' } });
      await owner.schoolPortal.create({ data: { organizationId: id, slug: `${name.toLowerCase().replace(/\W+/g, '-')}-${tag}`, displayName: name } });
      await owner.supplierSchool.create({ data: { organizationId: id, name: 'Uriri Mixed Secondary', phone: schoolPhone, pinHash: hashPin(pin, PEPPER), status } });
    };
    await supplier('Books Ltd', phone, '1111');
    await supplier('Uniform House', phone, '2222', 'PENDING');
    await supplier('Food Co', phone, '3333', 'SUSPENDED');
    await supplier('Other School Supplier', '254700000001', '1111');
  });

  afterAll(async () => {
    for (const id of orgs) await owner.organization.delete({ where: { id } });
    await owner.$disconnect();
    await prisma.onModuleDestroy?.();
  });

  it('lists every supplier with the phone, from any one PIN', async () => {
    const { suppliers } = await auth.findSuppliers({ phone: local, pin: '2222' });
    const mine = suppliers.filter((s) => s.slug.endsWith(tag));
    expect(mine.map((s) => [s.name, s.pending])).toEqual([
      ['Books Ltd', false],
      ['Uniform House', true],
    ]);
  });

  it('refuses a wrong PIN and counts it against each account', async () => {
    await expect(auth.findSuppliers({ phone: local, pin: '9999' })).rejects.toThrow('do not match');
    const counts = await owner.supplierSchool.findMany({ where: { phone, organizationId: { in: orgs } }, select: { pinFailCount: true, status: true } });
    expect(counts.filter((c) => c.status !== 'SUSPENDED').every((c) => c.pinFailCount === 1)).toBe(true);
  });

  it('says nothing about a phone no supplier has', async () => {
    await expect(auth.findSuppliers({ phone: '0799999998', pin: '1111' })).rejects.toThrow('do not match');
  });
});
