/* eslint-disable @typescript-eslint/no-explicit-any */
import { Role } from '@prisma/client';
import {
  decryptSecret,
  encryptSecret,
  parseEncryptionKey,
} from '../common/crypto/secret-box';
import { tenantContext } from '../common/tenant/tenant-context';
import { EtimsSettingsService } from './etims-settings.service';

const KEY = Buffer.alloc(32, 7).toString('base64');
const inTenant = <T>(fn: () => Promise<T>) =>
  tenantContext.run(
    { organizationId: 'org-1', orgUserId: 'u1', role: Role.OWNER },
    fn,
  );

function setup(
  opts: {
    setting?: Record<string, unknown> | null;
    answer?: Record<string, unknown>;
    taken?: boolean;
    onlineShop?: boolean;
    onlineSales?: unknown[];
    sentSaleIds?: string[];
  } = {},
) {
  const device = {
    id: 'd1',
    branchId: 'b1',
    bhfId: '00',
    dvcSrlNo: 'S1',
    status: 'NOT_CONNECTED',
    cmcKeyEnc: null,
  };
  const saved: Record<string, any> = {};
  const tx = {
    etimsSetting: {
      findFirst: jest
        .fn()
        .mockResolvedValue(
          opts.setting === undefined
            ? { enabled: true, environment: 'SANDBOX', tin: 'A123456789Z' }
            : opts.setting,
        ),
      upsert: jest
        .fn()
        .mockImplementation(async (a: any) => ((saved.setting = a), {})),
      update: jest
        .fn()
        .mockImplementation(
          async (a: any) => ((saved.settingUpdate = a.data), {}),
        ),
    },
    branch: {
      findUnique: jest.fn().mockResolvedValue({ id: 'b1' }),
      findMany: jest.fn().mockResolvedValue([{ id: 'b1', name: 'Main' }]),
    },
    etimsDevice: {
      findFirst: jest
        .fn()
        .mockResolvedValue(opts.taken ? { id: 'other' } : null),
      findMany: jest.fn().mockResolvedValue([]),
      findUnique: jest.fn().mockResolvedValue(device),
      count: jest.fn().mockResolvedValue(0),
      upsert: jest.fn().mockResolvedValue(device),
      update: jest
        .fn()
        .mockImplementation(async (a: any) => ((saved.device = a.data), {})),
    },
    onlineOrder: { count: jest.fn().mockResolvedValue(2) },
    onlineStore: { findFirst: jest.fn().mockResolvedValue(opts.onlineShop ? { addonActive: true } : null) },
    $queryRaw: jest.fn().mockResolvedValue([{ n: 3 }]),
    sale: { findMany: jest.fn().mockResolvedValue(opts.onlineSales ?? []) },
    etimsDocument: { findMany: jest.fn().mockResolvedValue(opts.sentSaleIds?.map((saleId: string) => ({ saleId })) ?? []) },
  };
  const tenantPrisma = {
    run: jest.fn((fn: (t: unknown) => unknown) => fn(tx)),
  };
  const audit = { logInTx: jest.fn().mockResolvedValue(undefined) };
  const client = {
    call: jest.fn().mockResolvedValue(
      opts.answer ?? {
        resultCd: '000',
        resultMsg: 'ok',
        resultDt: '20261105120000',
        data: {
          info: {
            tin: 'A123456789Z',
            taxprNm: 'Mama Mboga Ltd',
            bhfId: '00',
            bhfNm: 'Headquarter',
            dvcId: 'D1',
            sdcId: 'S1',
            mrcNo: 'M1',
            cmcKey: 'the-secret-key',
          },
        },
      },
    ),
  };
  const config = {
    get: (k: string) => (k === 'SECRETS_ENCRYPTION_KEY' ? KEY : undefined),
  };
  const service = new EtimsSettingsService(
    tenantPrisma as never,
    audit as never,
    client as never,
    config as never,
  );
  return { service, tx, client, saved, audit };
}

const refusal = (code: string, msg: string) => ({
  resultCd: code,
  resultMsg: msg,
  resultDt: '',
  data: null,
});

describe('updating the eTIMS settings', () => {
  it('turns it on once there is a PIN, and tidies the PIN', async () => {
    const { service, saved } = setup({ setting: null });
    await inTenant(() =>
      service.update({ tin: ' a123456789z ', enabled: true }),
    );
    expect(saved.setting.update).toEqual({ enabled: true, tin: 'A123456789Z' });
  });
  it('refuses to turn it on with no PIN', async () => {
    const { service } = setup({ setting: { enabled: false, tin: null } });
    await expect(
      inTenant(() => service.update({ enabled: true })),
    ).rejects.toThrow(/PIN/);
  });
  it('refuses a PIN that is not a PIN', async () => {
    const { service } = setup();
    await expect(
      inTenant(() => service.update({ tin: '12345' })),
    ).rejects.toThrow(/not a KRA PIN/);
  });
  it('refuses live KRA until the platform admin has approved the business', async () => {
    const { service } = setup();
    await expect(
      inTenant(() => service.update({ environment: 'PRODUCTION' })),
    ).rejects.toThrow(/not open for this business yet/);
  });
  it('switches an approved business to live once its devices are disconnected', async () => {
    const approved = { enabled: true, environment: 'SANDBOX', tin: 'A123456789Z', liveApprovedAt: new Date() };
    const busy = setup({ setting: approved });
    busy.tx.etimsDevice.count.mockResolvedValue(1);
    await expect(
      inTenant(() => busy.service.update({ environment: 'PRODUCTION' })),
    ).rejects.toThrow(/Disconnect every branch device/);
    const free = setup({ setting: approved });
    await inTenant(() => free.service.update({ environment: 'PRODUCTION' }));
    expect(free.saved.setting.update.environment).toBe('PRODUCTION');
  });
  it('will not change the PIN while a device is connected under the old one', async () => {
    const { service, tx } = setup();
    tx.etimsDevice.count.mockResolvedValue(1);
    await expect(
      inTenant(() => service.update({ tin: 'P051234567K' })),
    ).rejects.toThrow(/Disconnect/);
  });
});

describe('connecting a branch to KRA', () => {
  it('sends the PIN, branch ID and serial; stores the key ENCRYPTED; and records who KRA says the business is', async () => {
    const { service, client, saved } = setup();
    await inTenant(() =>
      service.connect('b1', { bhfId: '00', dvcSrlNo: 'S1' }),
    );
    expect(client.call).toHaveBeenCalledWith('SANDBOX', 'selectInitOsdcInfo', {
      tin: 'A123456789Z',
      bhfId: '00',
      dvcSrlNo: 'S1',
    });
    expect(saved.device.status).toBe('ACTIVE');
    expect(saved.device.cmcKeyEnc).not.toContain('the-secret-key');
    expect(decryptSecret(saved.device.cmcKeyEnc, parseEncryptionKey(KEY))).toBe(
      'the-secret-key',
    );
    expect(saved.settingUpdate.taxpayerName).toBe('Mama Mboga Ltd');
  });
  it('a device KRA does not know is recorded as failed with a plain explanation, and no key is kept', async () => {
    const { service, saved } = setup({
      answer: refusal('901', 'It is not valid device'),
    });
    await expect(
      inTenant(() => service.connect('b1', { bhfId: '00', dvcSrlNo: 'S1' })),
    ).rejects.toThrow(/does not recognise this device/);
    expect(saved.device.status).toBe('FAILED');
    expect(saved.device.cmcKeyEnc).toBeUndefined();
  });
  it('a device already installed says so', async () => {
    const { service } = setup({
      answer: refusal('902', 'This device is installed'),
    });
    await expect(
      inTenant(() => service.connect('b1', { bhfId: '00', dvcSrlNo: 'S1' })),
    ).rejects.toThrow(/already installed/);
  });
  it('KRA being unreachable says so', async () => {
    const { service } = setup({
      answer: refusal('894', 'Could not reach the KRA server'),
    });
    await expect(
      inTenant(() => service.connect('b1', { bhfId: '00', dvcSrlNo: 'S1' })),
    ).rejects.toThrow(/Could not reach KRA/);
  });
  it('a device KRA ties to a different PIN is refused', async () => {
    const { service, saved } = setup({
      answer: {
        resultCd: '000',
        resultMsg: 'ok',
        resultDt: '',
        data: { info: { tin: 'P999999999Z', cmcKey: 'k' } },
      },
    });
    await expect(
      inTenant(() => service.connect('b1', { bhfId: '00', dvcSrlNo: 'S1' })),
    ).rejects.toThrow(/different PIN/);
    expect(saved.device.status).toBe('FAILED');
  });
  it('success without a key is not treated as success', async () => {
    const { service } = setup({
      answer: {
        resultCd: '000',
        resultMsg: 'ok',
        resultDt: '',
        data: { info: { tin: 'A123456789Z' } },
      },
    });
    await expect(
      inTenant(() => service.connect('b1', { bhfId: '00', dvcSrlNo: 'S1' })),
    ).rejects.toThrow(/communication key/);
  });
  it('needs the PIN first, and a branch ID not used by another branch', async () => {
    await expect(
      inTenant(() =>
        setup({ setting: { tin: null } }).service.connect('b1', {
          bhfId: '00',
          dvcSrlNo: 'S1',
        }),
      ),
    ).rejects.toThrow(/PIN first/);
    await expect(
      inTenant(() =>
        setup({ taken: true }).service.connect('b1', {
          bhfId: '00',
          dvcSrlNo: 'S1',
        }),
      ),
    ).rejects.toThrow(/already used/);
  });
  it('a branch that is already connected is not connected again, so its key is never thrown away by a second attempt', async () => {
    const { service, tx, client } = setup();
    tx.etimsDevice.findUnique.mockResolvedValue({
      id: 'd1',
      branchId: 'b1',
      status: 'ACTIVE',
      cmcKeyEnc: 'v1:x',
    });
    await expect(
      inTenant(() => service.connect('b1', { bhfId: '00', dvcSrlNo: 'S1' })),
    ).rejects.toThrow(/already connected/);
    expect(client.call).not.toHaveBeenCalled();
    expect(tx.etimsDevice.upsert).not.toHaveBeenCalled();
  });
  it('refuses a bad branch ID or serial before calling KRA', async () => {
    const { service, client } = setup();
    await expect(
      inTenant(() => service.connect('b1', { bhfId: '0', dvcSrlNo: 'S1' })),
    ).rejects.toThrow(/two digits/);
    await expect(
      inTenant(() => service.connect('b1', { bhfId: '00', dvcSrlNo: ' S1' })),
    ).rejects.toThrow(/serial/);
    expect(client.call).not.toHaveBeenCalled();
  });
});

describe('credentials for making calls', () => {
  it('are null when eTIMS is off, or no device is connected', async () => {
    const off = setup({ setting: { enabled: false, tin: 'A123456789Z' } });
    expect(await off.service.credentials(off.tx as never)).toBeNull();
    const none = setup();
    expect(await none.service.credentials(none.tx as never)).toBeNull();
  });
  it('give the decrypted key of the connected device', async () => {
    const s = setup();
    s.tx.etimsDevice.findMany.mockResolvedValue([
      {
        bhfId: '00',
        cmcKeyEnc: encryptSecret('k-123', parseEncryptionKey(KEY)),
      },
    ]);
    expect(await s.service.credentials(s.tx as never)).toEqual({
      environment: 'SANDBOX',
      tin: 'A123456789Z',
      bhfId: '00',
      cmcKey: 'k-123',
    });
  });
});

describe('the overview', () => {
  it('never contains a key, and says live KRA is not available', async () => {
    const s = setup();
    s.tx.etimsDevice.findMany.mockResolvedValue([
      {
        branchId: 'b1',
        bhfId: '00',
        dvcSrlNo: 'S1',
        status: 'ACTIVE',
        cmcKeyEnc: 'v1:secret',
        bhfNm: 'HQ',
        dvcId: null,
        sdcId: null,
        mrcNo: null,
        connectedAt: null,
        lastError: null,
      },
    ]);
    const o = await inTenant(() => s.service.overview());
    expect(JSON.stringify(o)).not.toContain('v1:secret');
    expect(o.branches[0].device).toMatchObject({
      hasKey: true,
      status: 'ACTIVE',
    });
    expect(o.productionAvailable).toBe(false);
  });
  it('counts unsent online sales only when the business has an online shop', async () => {
    const shop = setup({ onlineShop: true });
    expect(await inTenant(() => shop.service.overview())).toMatchObject({ onlineShop: true, unsentOnlineSales: 3 });
    const none = setup();
    expect(await inTenant(() => none.service.overview())).toMatchObject({ onlineShop: false, unsentOnlineSales: 0 });
    expect(none.tx.$queryRaw).not.toHaveBeenCalled();
  });
});

describe('sending online sales only', () => {
  it('saves the switch', async () => {
    const { service, saved } = setup({ setting: { enabled: true, tin: 'A123456789Z', sendSales: true } });
    await inTenant(() => service.update({ onlineSalesOnly: true }));
    expect(saved.setting.update).toEqual({ onlineSalesOnly: true });
  });
  it('reports stock changes only from the moment it is switched back off', async () => {
    const { service, saved } = setup({ setting: { enabled: true, tin: 'A123456789Z', sendSales: true, onlineSalesOnly: true } });
    await inTenant(() => service.update({ onlineSalesOnly: false }));
    expect(saved.setting.update.onlineSalesOnly).toBe(false);
    expect(saved.setting.update.stockScannedAt).toBeInstanceOf(Date);
  });
});

describe("online sales reported by the shop's own till", () => {
  it('starts the clock when switched on', async () => {
    const { service, saved } = setup({ setting: { enabled: false } });
    await inTenant(() => service.update({ ownTillOnline: true }));
    expect(saved.setting.update).toEqual({ ownTillOnline: true, ownTillStartAt: expect.any(Date) });
  });
  it('keeps the start when already on', async () => {
    const { service, saved } = setup({ setting: { ownTillOnline: true, ownTillStartAt: new Date('2026-12-01') } });
    await inTenant(() => service.update({ ownTillOnline: true }));
    expect(saved.setting.update).toEqual({ ownTillOnline: true });
  });
  it('can never be on while ZARODA sends sales, either way round, so KRA never gets a sale twice', async () => {
    const sending = setup({ setting: { enabled: true, tin: 'A123456789Z', sendSales: true } });
    await expect(inTenant(() => sending.service.update({ ownTillOnline: true }))).rejects.toThrow(/Stop sending sales/);
    const ownTill = setup({ setting: { enabled: true, tin: 'A123456789Z', ownTillOnline: true } });
    await expect(inTenant(() => ownTill.service.update({ sendSales: true }))).rejects.toThrow(/twice/);
    expect(sending.saved.setting).toBeUndefined();
    expect(ownTill.saved.setting).toBeUndefined();
  });
});

describe("a month's online sales", () => {
  const line = (over: Record<string, unknown> = {}) => ({
    quantity: 2,
    unitPrice: 290,
    taxAmount: 0,
    variant: { sku: 'MLK-1', name: '1 litre', product: { name: 'Milk', taxClass: { rate: 0.16, isExempt: false } } },
    ...over,
  });
  const sale = (id: string, lines: unknown[]) => ({ id, createdAt: new Date('2026-11-10T09:00:00Z'), payments: [{ providerReference: 'UJB1' }], lineItems: lines });

  it('refuses a month that is not YYYY-MM', async () => {
    await expect(inTenant(() => setup().service.onlineSales('Nov'))).rejects.toThrow(/YYYY-MM/);
  });
  it('takes the VAT out of an older sale saved without it, and keeps a sale that has it', async () => {
    const s = setup({
      onlineSales: [sale('s1', [line()]), sale('s2', [line({ unitPrice: 250, taxAmount: 80 })])],
      sentSaleIds: ['s2'],
    });
    const rows = await inTenant(() => s.service.onlineSales('2026-11'));
    expect(rows).toHaveLength(2);
    for (const r of rows) expect(r).toMatchObject({ item: 'Milk - 1 litre', unitPriceBeforeTax: 250, vat: 80, total: 580, mpesaReceipt: 'UJB1' });
    expect(rows.map((r) => r.sentToKra)).toEqual([false, true]);
  });
  it('reads the month in Kenya time', async () => {
    const s = setup();
    await inTenant(() => s.service.onlineSales('2026-12'));
    const where = s.tx.sale.findMany.mock.calls[0][0].where;
    expect(where.createdAt.gte.toISOString()).toBe('2026-11-30T21:00:00.000Z');
    expect(where.createdAt.lt.toISOString()).toBe('2026-12-31T21:00:00.000Z');
  });
});
