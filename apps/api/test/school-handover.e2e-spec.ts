import { randomUUID } from 'crypto';
import { PrismaClient } from '@prisma/client';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { hashPin, verifyPin } from '../src/riders/rider-pin.util';
import { SchoolAuthService } from '../src/school-supplier/portal/school-auth.service';

/** A school hands its sign-in at each supplier to a new contact person, each account proved by that supplier's PIN. */
const hasDb = !!process.env.DATABASE_URL && !!process.env.DIRECT_URL;
const describeIfDb = hasDb ? describe : describe.skip;
jest.setTimeout(30_000);

const PEPPER = 'test-pepper';
const rand = () =>
  `2547${String(Math.floor(Math.random() * 1e8)).padStart(8, '0')}`;

describeIfDb('School handover', () => {
  let owner: PrismaClient;
  let prisma: PrismaService;
  let auth: SchoolAuthService;
  const told: string[] = [];
  const staff: string[] = [];
  const orgs: string[] = [];
  const slugs: Record<string, string> = {};
  const phone = rand();
  const newPhone = rand();
  const local = (p: string) => `0${p.slice(3)}`;
  const tag = randomUUID().slice(0, 6);

  beforeAll(async () => {
    owner = new PrismaClient({
      datasources: { db: { url: process.env.DIRECT_URL } },
    });
    prisma = new PrismaService();
    await prisma.onModuleInit();
    auth = new SchoolAuthService(
      prisma,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      {} as any,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      { getOrThrow: () => PEPPER } as any,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      {
        tellStaff: async (subject: string) => {
          staff.push(subject);
        },
      } as any,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      {
        notify: async (to: { phone: string }) => {
          told.push(to.phone);
        },
      } as any,
    );
    const supplier = async (name: string, pin: string, extraPhone?: string) => {
      const id = randomUUID();
      orgs.push(id);
      slugs[name] = `${name.toLowerCase().replace(/\W+/g, '-')}-${tag}`;
      await owner.organization.create({
        data: { id, name, industryType: 'SCHOOL_SUPPLIER' },
      });
      await owner.schoolPortal.create({
        data: { organizationId: id, slug: slugs[name], displayName: name },
      });
      await owner.supplierSchool.create({
        data: {
          organizationId: id,
          name: 'Uriri Mixed Secondary',
          contactName: 'Mr Otieno',
          phone,
          pinHash: hashPin(pin, PEPPER),
        },
      });
      if (extraPhone)
        await owner.supplierSchool.create({
          data: {
            organizationId: id,
            name: 'Another School',
            phone: extraPhone,
            pinHash: hashPin('0000', PEPPER),
          },
        });
    };
    await supplier('Books Ltd', '1111');
    await supplier('Uniform House', '2222');
    await supplier('Food Co', '3333', newPhone);
  });

  afterAll(async () => {
    for (const id of orgs) await owner.organization.delete({ where: { id } });
    await owner.$disconnect();
    await prisma.onModuleDestroy?.();
  });

  it('moves only the accounts whose own PIN is right', async () => {
    const { results } = await auth.handOver({
      phone: local(phone),
      contactName: 'Mrs Achieng',
      newPhone: local(newPhone),
      newPin: '4321',
      accounts: [
        { slug: slugs['Books Ltd'], pin: '1111' },
        { slug: slugs['Uniform House'], pin: '1111' },
        { slug: slugs['Food Co'], pin: '3333' },
      ],
    });
    expect(results.map((r) => [r.name, r.result])).toEqual([
      ['Books Ltd', 'moved'],
      ['Uniform House', 'wrong-pin'],
      ['Food Co', 'taken'],
    ]);
    const rows = await owner.supplierSchool.findMany({
      where: { organizationId: { in: orgs }, name: 'Uriri Mixed Secondary' },
      include: { organization: true },
    });
    const books = rows.find((r) => r.organization.name === 'Books Ltd')!;
    expect([
      books.phone,
      books.contactName,
      verifyPin('4321', books.pinHash, PEPPER),
    ]).toEqual([newPhone, 'Mrs Achieng', true]);
    const uniform = rows.find((r) => r.organization.name === 'Uniform House')!;
    expect([uniform.phone, uniform.pinFailCount]).toEqual([phone, 1]);
    expect(rows.find((r) => r.organization.name === 'Food Co')!.phone).toBe(
      phone,
    );
    await new Promise((r) => setImmediate(r));
    expect(told).toEqual([phone]);
    expect(staff).toEqual(['Uriri Mixed Secondary has a new contact person']);
  });

  it('refuses when no PIN is right', async () => {
    await expect(
      auth.handOver({
        phone: local(phone),
        contactName: 'X',
        newPhone: local(rand()),
        newPin: '1234',
        accounts: [{ slug: slugs['Uniform House'], pin: '9999' }],
      }),
    ).rejects.toThrow('Nothing was handed over');
  });

  it('refuses the same phone', async () => {
    await expect(
      auth.handOver({
        phone: local(phone),
        contactName: 'X',
        newPhone: local(phone),
        newPin: '1234',
        accounts: [{ slug: slugs['Uniform House'], pin: '2222' }],
      }),
    ).rejects.toThrow('same as the old');
  });
});
