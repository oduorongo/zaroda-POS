import { BadRequestException } from '@nestjs/common';
import { signInUrl, trainingEmail, TRAINING_EMAIL_DOMAIN } from './training-accounts.service';
import { PRODUCTION_RECIPES, SERVICE_JOBS, TRAINING_KITS, TRAINING_TYPES, UNIFORM_RECIPES, UNIFORM_SETS } from './training-kits';
import { TrainingTypePipe } from './training-type.pipe';

describe('training accounts', () => {
  it('covers each offered business type once (pharmacy hidden)', () => {
    expect(TRAINING_TYPES).toEqual(['RETAIL', 'RESTAURANT', 'SALON', 'HOTEL', 'SCHOOL_SUPPLIER', 'UNIFORM_MAKER', 'MANUFACTURING', 'SERVICE', 'RENTAL', 'CONSTRUCTION', 'FARM']);
  });

  it('the service kit: fittings are services with no stock, and each job names parts it has (enough of them) and a service', () => {
    const kit = TRAINING_KITS.find((k) => k.industryType === 'SERVICE')!;
    const byName = new Map(kit.products.map((x) => [x.name, x]));
    for (const x of kit.products.filter((k) => k.service)) expect(x.stock).toBe(0);
    for (const job of SERVICE_JOBS) {
      expect(byName.get(job.fit)?.service).toBe(true);
      expect(kit.customers).toContain(job.customer);
      for (const [part, qty] of job.lines) {
        expect(byName.get(part)?.service).toBeFalsy();
        expect(byName.get(part)!.stock).toBeGreaterThanOrEqual(qty);
      }
    }
  });

  it('the nursery kit names only products it has, and has enough materials for the batch it finished', () => {
    const kit = TRAINING_KITS.find((k) => k.industryType === 'MANUFACTURING')!;
    const stock = new Map(kit.products.map((p) => [p.name, p.stock]));
    for (const [seedling, uses] of Object.entries(PRODUCTION_RECIPES)) {
      expect(stock.has(seedling)).toBe(true);
      for (const [m, qty] of uses) {
        expect(stock.has(m)).toBe(true);
        if (seedling === 'Grevillea seedling') expect(stock.get(m)!).toBeGreaterThanOrEqual(qty * 280);
      }
    }
  });

  it('the uniform kit names only products it has, and a set is never stocked or sold at random', () => {
    const kit = TRAINING_KITS.find((k) => k.industryType === 'UNIFORM_MAKER')!;
    const has = new Set(kit.products.map((p) => p.name));
    for (const [piece, r] of Object.entries(UNIFORM_RECIPES)) {
      expect(has.has(piece)).toBe(true);
      for (const [m] of r.uses) expect(has.has(m)).toBe(true);
    }
    for (const [set, parts] of Object.entries(UNIFORM_SETS)) {
      const s = kit.products.find((p) => p.name === set)!;
      expect(s.stock).toBe(0);
      expect(s.notSold).toBe(true);
      for (const [piece] of parts) expect(has.has(piece)).toBe(true);
    }
  });

  it('gives each kit products with a price above cost and customers', () => {
    for (const kit of TRAINING_KITS) {
      expect(kit.products.length).toBeGreaterThan(5);
      expect(kit.customers.length).toBeGreaterThan(2);
      for (const p of kit.products) expect(p.price).toBeGreaterThan(p.cost);
    }
  });

  it('makes a stable, per-team login email on the training domain', () => {
    const team = '1a0615c2-0000-4000-8000-000000000000';
    expect(trainingEmail(team, 'SCHOOL_SUPPLIER')).toBe(`school-supplier.1a0615@${TRAINING_EMAIL_DOMAIN}`);
    expect(trainingEmail(team, 'RETAIL')).not.toBe(trainingEmail('9b2c4d00-0000-4000-8000-000000000000', 'RETAIL'));
  });

  describe('sign-in address', () => {
    const saved = { ...process.env };
    afterEach(() => {
      process.env = { ...saved };
    });

    it('sends construction to its own site and the rest to the back office', () => {
      process.env.BACKOFFICE_BASE_URL = 'https://app.example.test/';
      process.env.CONSTRUCTION_DOMAIN = 'build.example.test';
      delete process.env.RENTALS_DOMAIN;
      expect(signInUrl('CONSTRUCTION')).toBe('https://build.example.test/login');
      expect(signInUrl('RENTAL')).toBe('https://app.example.test/login');
      process.env.SHAMBA_DOMAIN = 'shamba.example.test';
      expect(signInUrl('FARM')).toBe('https://shamba.example.test/login');
      expect(signInUrl('RETAIL')).toBe('https://app.example.test/login');
    });

    it('is empty when no address is configured', () => {
      delete process.env.BACKOFFICE_BASE_URL;
      delete process.env.CONSTRUCTION_DOMAIN;
      delete process.env.SHAMBA_DOMAIN;
      delete process.env.RENTALS_DOMAIN;
      expect(signInUrl('RETAIL')).toBeNull();
    });
  });

  it('accepts only known business types in the address', () => {
    const pipe = new TrainingTypePipe();
    expect(pipe.transform('retail')).toBe('RETAIL');
    expect(pipe.transform('school')).toBe('SCHOOL');
    expect(() => pipe.transform('CASINO')).toThrow(BadRequestException);
  });
});
