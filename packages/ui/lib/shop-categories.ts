/** What a business sells, for the marketplace filter. The API checks the same keys (apps/api/src/online-store/shop-categories.ts). */
export const SHOP_CATEGORIES = [
  { value: "GROCERY", label: "Groceries & supermarket" },
  { value: "FASHION", label: "Clothes, shoes & fashion" },
  { value: "ELECTRONICS", label: "Phones & electronics" },
  { value: "HARDWARE", label: "Hardware & building" },
  { value: "HEALTH", label: "Pharmacy & health" },
  { value: "BEAUTY", label: "Beauty & cosmetics" },
  { value: "FOOD", label: "Food & drinks" },
  { value: "AGRO", label: "Agrovet & farm inputs" },
  { value: "STATIONERY", label: "Books & stationery" },
  { value: "HOME", label: "Furniture & home" },
  { value: "MOTOR", label: "Motor spares" },
  { value: "KIDS", label: "Baby & kids" },
  { value: "OTHER", label: "Other" },
] as const;

export const shopCategoryLabel = (value: string | null | undefined) => SHOP_CATEGORIES.find((c) => c.value === value)?.label ?? null;
