import { endOfKenyaDay, trialAppFor, trialEndProblem } from './trial.util';

describe('trial end', () => {
  const now = new Date('2026-12-01T09:00:00Z');

  it('runs to the end of the day in Kenya', () => {
    expect(endOfKenyaDay('2026-12-10').toISOString()).toBe('2026-12-10T20:59:59.000Z');
  });

  it('allows today up to a year ahead, nothing before today or made-up dates', () => {
    expect(trialEndProblem('2026-12-01', now)).toBeNull();
    expect(trialEndProblem('2027-11-30', now)).toBeNull();
    expect(trialEndProblem('2026-11-30', now)).toMatch(/before today/);
    expect(trialEndProblem('2028-01-01', now)).toMatch(/365 days/);
    expect(trialEndProblem('2026-02-30', now)).toMatch(/real date/);
  });

  it('picks the plan by business type', () => {
    expect(trialAppFor('RETAIL')).toBe('SHOP');
    expect(trialAppFor('CONSTRUCTION')).toBe('BUILD');
    expect(trialAppFor('FARM')).toBe('SHAMBA');
    expect(trialAppFor('RENTAL')).toBe('NONE');
  });
});
