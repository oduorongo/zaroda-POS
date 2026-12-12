/** What a business sells, so shoppers can filter the marketplace. Keep in step with the storefront, backoffice and signup lists. */
export const SHOP_CATEGORIES = [
  'GROCERY',
  'FASHION',
  'ELECTRONICS',
  'HARDWARE',
  'HEALTH',
  'BEAUTY',
  'FOOD',
  'AGRO',
  'SCHOOL',
  'STATIONERY',
  'HOME',
  'MOTOR',
  'KIDS',
  'OTHER',
] as const;

export type ShopCategory = (typeof SHOP_CATEGORIES)[number];

const BY_TYPE: Record<string, ShopCategory> = {
  RESTAURANT: 'FOOD',
  SALON: 'BEAUTY',
  SCHOOL_SUPPLIER: 'SCHOOL',
  UNIFORM_MAKER: 'FASHION',
  FARM: 'AGRO',
  CONSTRUCTION: 'HARDWARE',
};

/** The category a business type almost always sells in; null where it varies (a retail shop picks its own). */
export const defaultCategoryFor = (industryType: string): ShopCategory | null => BY_TYPE[industryType] ?? null;

export const isShopCategory = (value: unknown): value is ShopCategory => SHOP_CATEGORIES.includes(value as ShopCategory);
