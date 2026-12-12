/** What a business sells, for the marketplace filter. The API checks the same keys (apps/api/src/online-store/shop-categories.ts). */
export const SHOP_CATEGORIES = [
  { value: "GROCERY", label: "Supermarket, minimart & general shop" },
  { value: "FASHION", label: "Clothes, shoes & fashion" },
  { value: "ELECTRONICS", label: "Phones & electronics" },
  { value: "HARDWARE", label: "Hardware & building" },
  { value: "HEALTH", label: "Pharmacy & health" },
  { value: "BEAUTY", label: "Beauty & cosmetics" },
  { value: "FOOD", label: "Food, drinks & bakery" },
  { value: "AGRO", label: "Agrovet, seeds & seedlings" },
  { value: "SCHOOL", label: "General school supplies" },
  { value: "STATIONERY", label: "Books & stationery" },
  { value: "HOME", label: "Furniture, household & cleaning" },
  { value: "MOTOR", label: "Motor spares" },
  { value: "KIDS", label: "Baby & kids" },
  { value: "OTHER", label: "Other" },
] as const;

/** For a business that makes what it sells: the category goes by what the product is, as for a shop. */
export const MAKER_CATEGORY_HINT = "Choose by what you make: bread, juice or snacks under Food, drinks & bakery; soap or detergent under Furniture, household & cleaning; seedlings under Agrovet, seeds & seedlings.";

export const shopCategoryLabel = (value: string | null | undefined) => SHOP_CATEGORIES.find((c) => c.value === value)?.label ?? null;
