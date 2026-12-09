import { apiGet } from "./api";
import { db, type CachedVariant } from "./db";

interface ProductResponse {
  id: string;
  name: string;
  isService?: boolean;
  taxClass: { rate: string; isExempt: boolean } | null;
  variants: {
    id: string;
    sku: string;
    name?: string | null;
    barcode: string | null;
    price: string;
    wholesalePrice?: string | null;
    quantityMode: "COUNT" | "WEIGHT";
  }[];
}

/** The business's products as the till keeps them, to sell offline and work out the total the server will charge. */
export async function fetchCatalog(accessToken: string, apiBaseUrl?: string): Promise<CachedVariant[]> {
  const products = await apiGet<ProductResponse[]>("/products", accessToken, apiBaseUrl);
  return products.flatMap((product) =>
    product.variants.map((variant) => ({
      id: variant.id,
      productId: product.id,
      // The option name ("Large loaf 800g") goes with the product name, so the till tile, search, cart and receipt all show it.
      productName: variant.name?.trim() ? (variant.name.trim().toLowerCase().startsWith(product.name.toLowerCase()) ? variant.name.trim() : `${product.name} - ${variant.name.trim()}`) : product.name,
      sku: variant.sku,
      barcode: variant.barcode,
      price: Number(variant.price),
      wholesalePrice: variant.wholesalePrice == null ? null : Number(variant.wholesalePrice),
      taxRate: product.taxClass && !product.taxClass.isExempt ? Number(product.taxClass.rate) : 0,
      quantityMode: variant.quantityMode,
      isService: !!product.isService,
    })),
  );
}

export async function saveCatalog(variants: CachedVariant[]) {
  await db.transaction("rw", db.variants, db.deviceConfig, async () => {
    await db.variants.clear();
    await db.variants.bulkPut(variants);
    await db.deviceConfig.update("device", { catalogCachedAt: new Date().toISOString() });
  });
}

/** What this customer pays for one unit: the wholesale price for a wholesale customer where the item has one. */
export const unitPrice = (variant: CachedVariant, wholesale: boolean) =>
  wholesale && variant.wholesalePrice != null ? variant.wholesalePrice : variant.price;
