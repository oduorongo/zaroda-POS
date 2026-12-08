import { normalizeSlug } from './online-store.constants';
import { activationProblem, publishBlockers } from './online-store.service';

describe('normalizeSlug', () => {
  it.each([
    ['mama-mboga', 'mama-mboga'],
    ['  Mama-Mboga ', 'mama-mboga'],
    ['shop254', 'shop254'],
    ['abc', 'abc'],
  ])('accepts %p', (input, expected) => {
    expect(normalizeSlug(input)).toBe(expected);
  });

  it.each(['ab', '-abc', 'abc-', 'a--b', 'has space', 'émoji', 'a'.repeat(41), 'admin', 'checkout'])(
    'rejects %p',
    (input) => {
      expect(normalizeSlug(input)).toBeNull();
    },
  );
});

describe('publishBlockers', () => {
  const ready = {
    slug: 'mama-mboga',
    displayName: 'Mama Mboga',
    fulfilmentBranchId: 'branch-1',
    pickupEnabled: true,
    deliveryEnabled: false,
    tumaApiKeyEncrypted: 'v1:...',
  };

  it('a practice (training) shop can publish without payments, but still needs the rest', () => {
    expect(publishBlockers({ ...ready, tumaApiKeyEncrypted: null }, true)).toEqual([]);
    expect(publishBlockers({ ...ready, tumaApiKeyEncrypted: null })).toHaveLength(1);
    expect(publishBlockers({ ...ready, slug: null, tumaApiKeyEncrypted: null }, true)).toEqual(['Choose a shop link']);
  });

  it('is empty when everything is set', () => {
    expect(publishBlockers(ready)).toEqual([]);
  });

  it('lists each missing piece', () => {
    expect(
      publishBlockers({
        slug: null,
        displayName: null,
        fulfilmentBranchId: null,
        pickupEnabled: false,
        deliveryEnabled: false,
        tumaApiKeyEncrypted: null,
      }),
    ).toHaveLength(5);
  });

  it('requires TUMA to be connected', () => {
    expect(publishBlockers({ ...ready, tumaApiKeyEncrypted: null })).toEqual([
      'Connect your TUMA account so buyers can pay you',
    ]);
  });

  describe('when the shop collects through its own M-Pesa', () => {
    const own = {
      ...ready,
      tumaApiKeyEncrypted: null,
      paymentGateway: 'DARAJA',
      mpesaAccountType: 'PAYBILL',
      mpesaShortcode: '174379',
      mpesaConsumerKeyEncrypted: 'v1:a',
      mpesaConsumerSecretEncrypted: 'v1:b',
      mpesaPasskeyEncrypted: 'v1:c',
    };

    it('does not need TUMA', () => {
      expect(publishBlockers(own)).toEqual([]);
    });

    it('needs every M-Pesa detail', () => {
      expect(publishBlockers({ ...own, mpesaPasskeyEncrypted: null })).toEqual([
        'Finish connecting your M-Pesa Paybill or Till so buyers can pay you',
      ]);
    });

    it('a Till also needs its till number', () => {
      expect(publishBlockers({ ...own, mpesaAccountType: 'TILL', mpesaTillNumber: null })).toHaveLength(1);
      expect(publishBlockers({ ...own, mpesaAccountType: 'TILL', mpesaTillNumber: '555111' })).toEqual([]);
    });
  });
});

describe('activationProblem', () => {
  it('lets a selling business switch its shop on, and again once it is on', () => {
    expect(activationProblem('RETAIL', null)).toBeNull();
    expect(activationProblem('UNIFORM_MAKER', null)).toBeNull();
    expect(activationProblem('RETAIL', { addonActive: true })).toBeNull();
  });

  it('a shop Zaroda switched off stays off until Zaroda turns it back on', () => {
    expect(activationProblem('RETAIL', { addonActive: false })).toMatch(/Zaroda has switched off/);
  });

  it('is not offered to rentals, construction or farms', () => {
    for (const t of ['RENTAL', 'CONSTRUCTION', 'FARM']) expect(activationProblem(t, null)).not.toBeNull();
  });
});
