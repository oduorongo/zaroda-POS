import { createHmac } from 'crypto';
import { tenantContext } from '../common/tenant/tenant-context';
import { StkRequestStatus } from '@prisma/client';
import { PaymentsService } from './payments.service';

function setup(opts: {
  row: { status: StkRequestStatus } | null;
  query: { state: 'PENDING' | 'SUCCESS' | 'FAILED'; resultDesc?: string } | Error;
}) {
  const findUnique = jest.fn().mockResolvedValue(opts.row);
  const updateMany = jest.fn().mockResolvedValue({ count: 1 });
  const tx = {
    $executeRaw: jest.fn().mockResolvedValue(0),
    mpesaStkRequest: { findUnique, updateMany },
  };
  const prisma = {
    $transaction: jest.fn((fn: (t: typeof tx) => unknown) => fn(tx)),
  };
  const queryStkStatus =
    opts.query instanceof Error
      ? jest.fn().mockRejectedValue(opts.query)
      : jest.fn().mockResolvedValue(opts.query);
  const service = new PaymentsService(
    prisma as never,
    {} as never,
    { queryStkStatus } as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
  );
  return { service, updateMany, queryStkStatus };
}

const callback = (resultCode: number) => ({
  Body: {
    stkCallback: {
      MerchantRequestID: 'm-1',
      CheckoutRequestID: 'ws_CO_1',
      ResultCode: resultCode,
      ResultDesc: 'from callback',
      CallbackMetadata: {
        Item: [{ Name: 'MpesaReceiptNumber', Value: 'SIJ123ABC' }],
      },
    },
  },
});

describe('PaymentsService.handleMpesaCallback', () => {
  it('does not trust a forged success callback that Daraja says is still pending', async () => {
    const { service, updateMany } = setup({
      row: { status: StkRequestStatus.PENDING },
      query: { state: 'PENDING' },
    });

    await service.handleMpesaCallback('org-1', callback(0));

    const data = updateMany.mock.calls[0][0].data;
    expect(data.status).toBeUndefined();
  });

  it('does not trust a forged failure callback for a payment Daraja confirms', async () => {
    const { service, updateMany } = setup({
      row: { status: StkRequestStatus.PENDING },
      query: { state: 'SUCCESS', resultDesc: 'ok' },
    });

    await service.handleMpesaCallback('org-1', callback(1032));

    expect(updateMany).toHaveBeenCalledWith({
      where: { checkoutRequestId: 'ws_CO_1', status: StkRequestStatus.PENDING },
      data: {
        status: StkRequestStatus.SUCCESS,
        mpesaReceiptNumber: 'SIJ123ABC',
        resultDesc: 'ok',
      },
    });
  });

  it('marks FAILED only when Daraja says so', async () => {
    const { service, updateMany } = setup({
      row: { status: StkRequestStatus.PENDING },
      query: { state: 'FAILED', resultDesc: 'Request cancelled by user' },
    });

    await service.handleMpesaCallback('org-1', callback(1032));

    expect(updateMany.mock.calls[0][0].data).toEqual({
      status: StkRequestStatus.FAILED,
      resultDesc: 'Request cancelled by user',
    });
  });

  it('leaves the request pending if Daraja cannot be reached', async () => {
    const { service, updateMany } = setup({
      row: { status: StkRequestStatus.PENDING },
      query: new Error('network down'),
    });

    await service.handleMpesaCallback('org-1', callback(0));

    expect(updateMany.mock.calls[0][0].data.status).toBeUndefined();
  });

  it('ignores callbacks for requests that are already settled', async () => {
    const { service, updateMany, queryStkStatus } = setup({
      row: { status: StkRequestStatus.SUCCESS },
      query: { state: 'FAILED' },
    });

    await service.handleMpesaCallback('org-1', callback(1));

    expect(queryStkStatus).not.toHaveBeenCalled();
    expect(updateMany).not.toHaveBeenCalled();
  });
});


const KEY = Buffer.alloc(32, 7);
const token = (id: string) => createHmac('sha256', KEY).update(`till-stk:${id}`).digest('base64url');
const ORG = '11111111-1111-4111-8111-111111111111';
const ID = '22222222-2222-4222-8222-222222222222';

function own(gateway: { kind: string; creds?: unknown }, row: Record<string, unknown> | null = null) {
  const create = jest.fn().mockResolvedValue({});
  const update = jest.fn().mockResolvedValue({});
  const updateMany = jest.fn().mockResolvedValue({ count: 1 });
  const tx = {
    $executeRaw: jest.fn().mockResolvedValue(0),
    mpesaStkRequest: { create, update, updateMany, findUnique: jest.fn().mockResolvedValue(row) },
  };
  const prisma = { $transaction: jest.fn((fn: (t: typeof tx) => unknown) => fn(tx)) };
  const tenantPrisma = { run: jest.fn((fn: (t: typeof tx) => unknown) => fn(tx)) };
  const mpesa = { initiate: jest.fn().mockResolvedValue({ providerReference: 'ws_PLATFORM' }), queryStkStatus: jest.fn() };
  const settings = { resolve: jest.fn().mockResolvedValue(gateway), key: () => KEY };
  const daraja = { stkPush: jest.fn().mockResolvedValue({ checkoutRequestId: 'ws_OWN' }), queryStk: jest.fn() };
  const tuma = { stkPush: jest.fn().mockResolvedValue({ merchantRequestId: 'tuma-1' }), confirmPayment: jest.fn() };
  const config = { get: () => 'https://api.example.com/' };
  const service = new PaymentsService(
    prisma as never,
    tenantPrisma as never,
    mpesa as never,
    settings as never,
    daraja as never,
    tuma as never,
    config as never,
  );
  return { service, create, update, updateMany, mpesa, daraja, tuma };
}

const dto = { amountKes: 250, reference: '33333333-3333-4333-8333-333333333333', phoneNumber: '254712345678' };
const asTenant = <T>(fn: () => Promise<T>) => tenantContext.run({ organizationId: ORG } as never, fn);

describe('PaymentsService.initiateMpesa: whose M-Pesa the till uses', () => {
  it("uses Zaroda's own Daraja app when the business has set up none", async () => {
    const t = own({ kind: 'PLATFORM' });
    const result = await asTenant(() => t.service.initiateMpesa(dto));
    expect(result).toEqual({ checkoutRequestId: 'ws_PLATFORM' });
    expect(t.create.mock.calls[0][0].data.gateway).toBe('PLATFORM');
    expect(t.daraja.stkPush).not.toHaveBeenCalled();
  });

  it("sends the push through the business's own Paybill/Till", async () => {
    const t = own({ kind: 'DARAJA', creds: { shortcode: '600000' } });
    const result = await asTenant(() => t.service.initiateMpesa(dto));
    expect(result).toEqual({ checkoutRequestId: 'ws_OWN' });
    expect(t.daraja.stkPush.mock.calls[0][1].callbackUrl).toBe(`https://api.example.com/payments/mpesa/callback/${ORG}`);
    expect(t.create.mock.calls[0][0].data).toMatchObject({ checkoutRequestId: 'ws_OWN', gateway: 'DARAJA' });
    expect(t.mpesa.initiate).not.toHaveBeenCalled();
  });

  it('sends the push through Tuma to the Equity account, with a secret callback address', async () => {
    const t = own({ kind: 'TUMA', creds: { email: 'shop@example.com', apiKey: 'k' } });
    const result = await asTenant(() => t.service.initiateMpesa(dto));
    expect(result).toEqual({ checkoutRequestId: 'tuma-1' });
    const id = t.create.mock.calls[0][0].data.id;
    expect(t.create.mock.calls[0][0].data.gateway).toBe('TUMA');
    expect(t.tuma.stkPush.mock.calls[0][1].callbackUrl).toBe(`https://api.example.com/payments/mpesa/tuma-callback/${ORG}/${id}/${token(id)}`);
    expect(t.update).toHaveBeenCalledWith({ where: { id }, data: { checkoutRequestId: 'tuma-1' } });
  });
});

describe('PaymentsService.handleTumaCallback', () => {
  const pending = { id: ID, checkoutRequestId: 'tuma-1', amount: 250, status: StkRequestStatus.PENDING, gateway: 'TUMA' };
  const paid = { status: 'success', merchant_request_id: 'tuma-1', amount: 250, mpesa_receipt_number: 'SIJ999' };

  it('rejects an address without the right token', async () => {
    const t = own({ kind: 'TUMA' }, pending);
    await expect(t.service.handleTumaCallback(ORG, ID, 'forged', paid)).rejects.toThrow();
    expect(t.updateMany).not.toHaveBeenCalled();
  });

  it('settles a complete, matching success', async () => {
    const t = own({ kind: 'TUMA' }, pending);
    await t.service.handleTumaCallback(ORG, ID, token(ID), paid);
    expect(t.updateMany.mock.calls[0][0]).toMatchObject({
      where: { checkoutRequestId: 'tuma-1', status: StkRequestStatus.PENDING },
      data: { status: StkRequestStatus.SUCCESS, mpesaReceiptNumber: 'SIJ999' },
    });
  });

  it('does not settle a payment for less than the sale', async () => {
    const t = own({ kind: 'TUMA' }, pending);
    await t.service.handleTumaCallback(ORG, ID, token(ID), { ...paid, amount: 10 });
    expect(t.updateMany.mock.calls[0][0].data.status).toBe(StkRequestStatus.FAILED);
  });
});
