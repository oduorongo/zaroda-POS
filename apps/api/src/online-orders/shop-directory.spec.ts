import { shopMatches } from './shop-catalog.service';
import { defaultCategoryFor, isShopCategory } from '../online-store/shop-categories';

const shop = { name: 'Mama Njeri Minimart', description: 'Fresh milk and bread', category: 'GROCERY', county: 'Kisumu', subCounty: 'Kisumu Central', area: 'Kondele Market' };

describe('marketplace search', () => {
  it('keeps every shop when nothing is picked', () => {
    expect(shopMatches(shop)).toBe(true);
  });

  it('filters by category', () => {
    expect(shopMatches(shop, undefined, 'GROCERY')).toBe(true);
    expect(shopMatches(shop, undefined, 'FASHION')).toBe(false);
    expect(shopMatches({ ...shop, category: null }, undefined, 'GROCERY')).toBe(false);
  });

  it('combines the words and the category', () => {
    expect(shopMatches(shop, 'kondele', 'GROCERY')).toBe(true);
    expect(shopMatches(shop, 'kondele', 'HARDWARE')).toBe(false);
    expect(shopMatches(shop, 'nairobi', 'GROCERY')).toBe(false);
  });
});

describe('shop categories', () => {
  it('fills in the usual category for a business type, and leaves retail to choose', () => {
    expect(defaultCategoryFor('RESTAURANT')).toBe('FOOD');
    expect(defaultCategoryFor('SALON')).toBe('BEAUTY');
    expect(defaultCategoryFor('SCHOOL_SUPPLIER')).toBe('SCHOOL');
    expect(defaultCategoryFor('RETAIL')).toBeNull();
  });

  it('knows its own list', () => {
    expect(isShopCategory('HARDWARE')).toBe(true);
    expect(isShopCategory('CARS')).toBe(false);
  });
});
