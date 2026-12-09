import { OnlineOrderStatus } from '@prisma/client';
import { hasReceipt, signedKra } from './shopper-receipt';

const signed = { saleDone: true, rcptSign: 'SIG', intrlData: 'INT', curRcptNo: 152, sdcDateTime: '20230125110735' };

describe('shopper receipt', () => {
  it('shows KRA details and the QR once KRA has signed the sale', () => {
    expect(signedKra(signed, 'KRACU0100000001')).toEqual({
      cuInvoiceNo: 'KRACU0100000001/152',
      signedAt: '25/01/2023 11:07:35',
      qr: '25012023#110735#KRACU0100000001#152#INT#SIG',
    });
  });

  it('shows nothing from KRA before it has signed', () => {
    expect(signedKra({ ...signed, saleDone: false }, 'KRACU0100000001')).toBeNull();
    expect(signedKra({ ...signed, rcptSign: null }, 'KRACU0100000001')).toBeNull();
    expect(signedKra(signed, null)).toBeNull();
    expect(signedKra(null, 'KRACU0100000001')).toBeNull();
  });

  it('is only for orders that were paid', () => {
    const paidAt = new Date();
    expect(hasReceipt({ paidAt, status: OnlineOrderStatus.COMPLETED })).toBe(true);
    expect(hasReceipt({ paidAt, status: OnlineOrderStatus.CANCELLED })).toBe(true);
    expect(hasReceipt({ paidAt: null, status: OnlineOrderStatus.CANCELLED })).toBe(false);
    expect(hasReceipt({ paidAt: null, status: OnlineOrderStatus.PENDING_PAYMENT })).toBe(false);
  });
});
