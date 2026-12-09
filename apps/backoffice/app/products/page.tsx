"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { apiDelete, apiGet, apiPatch, apiPost, ApiError } from "../../lib/api";
import { CATALOG_COLUMNS, downloadCsv, toCsv } from "../../lib/csv";
import { ImportPanel } from "./import-panel";
import { getSession, clearSession, isBackofficeRole, type Session } from "../../lib/auth";
import { Nav } from "../../components/nav";
import { PageHeader } from "../../components/page-header";

interface Category {
  id: string;
  name: string;
}

interface TaxClass {
  id: string;
  name: string;
  rate: string;
  isExempt: boolean;
}

type QuantityMode = "COUNT" | "WEIGHT";

interface Variant {
  id: string;
  productId: string;
  sku: string;
  name: string | null;
  barcode: string | null;
  price: string;
  cost: string | null;
  wholesalePrice: string | null;
  quantityMode: QuantityMode;
}

interface Product {
  id: string;
  name: string;
  category: Category | null;
  taxClass: TaxClass | null;
  variants: Variant[];
  onlineVisible: boolean;
  isActive: boolean;
  isService: boolean;
}

const SERVICE_HINT = "A service (installation, fitting, labour) is never counted as stock and its income is kept apart from goods in your books.";

interface Branch {
  id: string;
  name: string;
}

/**
 * Read/write catalog management - MANAGER/OWNER only server-side
 * (see products.controller.ts's @Roles()); reads are open to any
 * authenticated role, so a lower-privileged login can browse this page
 * but the create/save actions will 403 from the server, not just be
 * hidden client-side.
 */
export default function ProductsPage() {
  const router = useRouter();
  const [session, setSessionState] = useState<Session | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [taxClasses, setTaxClasses] = useState<TaxClass[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const [newName, setNewName] = useState("");
  const [newCategoryId, setNewCategoryId] = useState("");
  const [newTaxClassId, setNewTaxClassId] = useState("");
  const [newIsService, setNewIsService] = useState(false);
  const [createBusy, setCreateBusy] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const [variantForProductId, setVariantForProductId] = useState<string | null>(null);
  const [variantSku, setVariantSku] = useState("");
  const [variantPrice, setVariantPrice] = useState("");
  const [variantName, setVariantName] = useState("");
  const [variantCost, setVariantCost] = useState("");
  const [variantBarcode, setVariantBarcode] = useState("");
  const [editBarcode, setEditBarcode] = useState("");
  const [barcodeBusy, setBarcodeBusy] = useState(false);
  const [editingVariantId, setEditingVariantId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editSku, setEditSku] = useState("");
  const [editPrice, setEditPrice] = useState("");
  const [editCost, setEditCost] = useState("");
  const [editWholesale, setEditWholesale] = useState("");
  const [editBusy, setEditBusy] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [variantMode, setVariantMode] = useState<QuantityMode>("COUNT");
  const [variantBusy, setVariantBusy] = useState(false);
  const [variantError, setVariantError] = useState<string | null>(null);

  // Finding things, archived products, editing a product, and the CSV import
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState(""); // "" = all, "__none" = no category
  const [showArchived, setShowArchived] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [prodName, setProdName] = useState("");
  const [prodCategoryId, setProdCategoryId] = useState("");
  const [prodTaxClassId, setProdTaxClassId] = useState("");
  const [prodIsService, setProdIsService] = useState(false);
  const [prodBusy, setProdBusy] = useState(false);
  const [prodError, setProdError] = useState<string | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [branches, setBranches] = useState<Branch[]>([]);

  // Online listing controls only appear once the Online Shop add-on is on.
  // That endpoint is owner/manager-only, so other roles just don't see them.
  const [onlineShopActive, setOnlineShopActive] = useState(false);

  async function load() {
    try {
      const [productsResult, categoriesResult, taxClassesResult] = await Promise.all([
        apiGet<Product[]>(`/products${showArchived ? "?includeArchived=true" : ""}`),
        apiGet<Category[]>("/categories"),
        apiGet<TaxClass[]>("/tax-classes"),
      ]);
      // A farm keeps its bought inputs (seed, fertiliser, sprays, drugs, bought feed) under Farm inputs, apart from what it produces.
      const inputIds = getSession()?.industryType === "FARM" ? new Set(await apiGet<string[]>("/farm/inputs/ids").catch(() => [] as string[])) : null;
      setProducts(inputIds ? productsResult.filter((p) => !inputIds.has(p.id)) : productsResult);
      setCategories(categoriesResult);
      setTaxClasses(taxClassesResult);
      apiGet<{ addonActive: boolean }>("/online-store/me")
        .then((store) => setOnlineShopActive(store.addonActive))
        .catch(() => setOnlineShopActive(false));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not load the catalog.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const s = getSession();
    if (!s) {
      router.replace("/login");
      return;
    }
    if (!isBackofficeRole(s.role)) {
      clearSession();
      router.replace("/login");
      return;
    }
    setSessionState(s);
    apiGet<Branch[]>("/branches").then(setBranches).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router]);

  useEffect(() => {
    if (session) void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, showArchived]);

  const canEdit = session?.role === "OWNER" || session?.role === "MANAGER";

  // Search by name, product code, option name or barcode; filter by category.
  const sortedProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...products]
      .filter((p) => {
        if (categoryFilter === "__none" ? p.category !== null : categoryFilter && p.category?.id !== categoryFilter) return false;
        if (!q) return true;
        return p.name.toLowerCase().includes(q) || p.variants.some((v) => v.sku.toLowerCase().includes(q) || (v.name ?? "").toLowerCase().includes(q) || (v.barcode ?? "").toLowerCase().includes(q));
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [products, search, categoryFilter]);

  function startEditProduct(p: Product) {
    setEditingProductId(p.id);
    setProdName(p.name);
    setProdCategoryId(p.category?.id ?? "");
    setProdTaxClassId(p.taxClass?.id ?? "");
    setProdIsService(p.isService);
    setProdError(null);
  }

  async function saveProduct(id: string) {
    if (!prodName.trim()) return;
    setProdBusy(true);
    setProdError(null);
    try {
      // an empty box means "none": the server takes null to clear a category or tax class
      await apiPatch(`/products/${id}`, { name: prodName.trim(), categoryId: prodCategoryId || null, taxClassId: prodTaxClassId || null, isService: prodIsService });
      setEditingProductId(null);
      setNotice("Product updated.");
      await load();
    } catch (err) {
      setProdError(err instanceof ApiError ? err.message : "Could not save that.");
    } finally {
      setProdBusy(false);
    }
  }

  async function removeProduct(p: Product) {
    if (!window.confirm(`Remove "${p.name}"? If it has ever been sold or stocked it is archived (hidden but kept in your reports); otherwise it is deleted.`)) return;
    setNotice(null);
    setError(null);
    try {
      const r = await apiDelete<{ archived: boolean }>(`/products/${p.id}`);
      setNotice(r.archived ? `"${p.name}" is archived: it is hidden from your till and shop but kept in your reports. Tick "Show archived" to bring it back.` : `"${p.name}" was deleted.`);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not remove that.");
    }
  }

  async function restoreProduct(p: Product) {
    setNotice(null);
    try {
      await apiPost(`/products/${p.id}/restore`, {});
      setNotice(`"${p.name}" is back. It is not on your online shop until you switch that on again.`);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not restore that.");
    }
  }

  // The catalog as a file, in the same columns the import takes (so it can be edited and imported again).
  function exportCatalog() {
    const rows = sortedProducts.flatMap((p) =>
      p.variants.map((v) => [p.name, p.category?.name ?? "", p.taxClass?.name ?? "", v.name ?? "", v.sku, Number(v.price), v.cost === null ? "" : Number(v.cost), v.barcode ?? "", v.quantityMode, ""]),
    );
    downloadCsv(`products-${new Date().toISOString().slice(0, 10)}.csv`, toCsv([...CATALOG_COLUMNS], rows));
  }

  async function createProduct() {
    if (!newName.trim()) return;
    setCreateBusy(true);
    setCreateError(null);
    try {
      await apiPost("/products", {
        name: newName.trim(),
        categoryId: newCategoryId || undefined,
        taxClassId: newTaxClassId || undefined,
        isService: newIsService,
      });
      setNewName("");
      setNewCategoryId("");
      setNewTaxClassId("");
      setNewIsService(false);
      await load();
    } catch (err) {
      setCreateError(err instanceof ApiError ? err.message : "Could not create product.");
    } finally {
      setCreateBusy(false);
    }
  }

  async function createVariant(productId: string) {
    const price = Number(variantPrice);
    if (!variantSku.trim() || !Number.isFinite(price) || price < 0) return;
    setVariantBusy(true);
    setVariantError(null);
    try {
      await apiPost(`/products/${productId}/variants`, {
        sku: variantSku.trim(),
        name: variantName.trim() || undefined,
        price,
        cost: variantCost.trim() === "" ? undefined : Number(variantCost),
        barcode: variantBarcode.trim() || undefined,
        quantityMode: variantMode,
      });
      setVariantForProductId(null);
      setVariantSku("");
      setVariantPrice("");
      setVariantName("");
      setVariantCost("");
      setVariantBarcode("");
      setVariantMode("COUNT");
      await load();
    } catch (err) {
      setVariantError(err instanceof ApiError ? err.message : "Could not create variant.");
    } finally {
      setVariantBusy(false);
    }
  }

  function startEdit(v: Variant) {
    setEditingVariantId(v.id);
    setEditName(v.name ?? "");
    setEditSku(v.sku);
    setEditPrice(String(Number(v.price)));
    setEditCost(v.cost === null ? "" : String(Number(v.cost)));
    setEditWholesale(v.wholesalePrice === null ? "" : String(Number(v.wholesalePrice)));
    setEditBarcode(v.barcode ?? "");
    setEditError(null);
  }

  // Gives the option a barcode of the shop's own (for bread, a repacked bag... things with no printed code) and shows it.
  async function makeBarcode(productId: string, variantId: string) {
    setBarcodeBusy(true);
    setEditError(null);
    try {
      const made = await apiPost<Variant>(`/products/${productId}/variants/${variantId}/barcode`, {});
      setEditBarcode(made.barcode ?? "");
      await load();
    } catch (err) {
      setEditError(err instanceof ApiError ? err.message : "Could not make a barcode.");
    } finally {
      setBarcodeBusy(false);
    }
  }

  async function saveEdit(productId: string, variantId: string) {
    const price = Number(editPrice);
    const cost = editCost.trim() === "" ? undefined : Number(editCost);
    const wholesalePrice = editWholesale.trim() === "" ? null : Number(editWholesale);
    if (!Number.isFinite(price) || price < 0 || (cost !== undefined && (!Number.isFinite(cost) || cost < 0)) || (wholesalePrice !== null && (!Number.isFinite(wholesalePrice) || wholesalePrice < 0))) {
      setEditError("Prices and cost must be amounts in shillings.");
      return;
    }
    if (!editSku.trim()) {
      setEditError("Enter a product code.");
      return;
    }
    setEditBusy(true);
    setEditError(null);
    try {
      await apiPatch(`/products/${productId}/variants/${variantId}`, { name: editName.trim(), sku: editSku.trim(), price, wholesalePrice, barcode: editBarcode.trim(), ...(cost !== undefined ? { cost } : {}) });
      setEditingVariantId(null);
      await load();
    } catch (err) {
      setEditError(err instanceof ApiError ? err.message : "Could not save that.");
    } finally {
      setEditBusy(false);
    }
  }

  if (!session) return null;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Nav session={session} />
      <PageHeader />
      <main className="mx-auto max-w-4xl p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-xl font-bold">{session.industryType === "FARM" ? "Farm products" : "Products"}</h1>
            {session.industryType === "FARM" && (
              <p className="text-sm text-secondary-500">
                What the farm produces and sells: milk, eggs, harvests, home-mixed feed. Seed, fertiliser, sprays, drugs and bought feed are under{" "}
                <Link href="/shamba/inputs" className="underline">Farm inputs</Link>.
              </p>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/categories" className="rounded-md border border-border px-3 py-2 text-sm hover:bg-secondary-500/10">Categories</Link>
            <button onClick={exportCatalog} disabled={sortedProducts.length === 0} className="rounded-md border border-border px-3 py-2 text-sm hover:bg-secondary-500/10 disabled:opacity-40">Export CSV</button>
            {canEdit && (
              <button onClick={() => setImportOpen((v) => !v)} className="rounded-md border border-border px-3 py-2 text-sm hover:bg-secondary-500/10">Import CSV</button>
            )}
            {canEdit && (
              <Link href="/stock-update" className="rounded-md border border-border px-3 py-2 text-sm hover:bg-secondary-500/10">Update stock from another POS</Link>
            )}
          </div>
        </div>
        {error && <p className="mb-4 rounded-md bg-red-950 p-3 text-sm text-red-300">{error}</p>}
        {notice && <p className="mb-4 rounded-md bg-green-950 p-3 text-sm text-green-300">{notice}</p>}
        {importOpen && canEdit && (
          <ImportPanel
            branches={branches}
            onClose={() => setImportOpen(false)}
            onImported={(message) => {
              setImportOpen(false);
              setNotice(message);
              void load();
            }}
          />
        )}

        <section className="mb-6 rounded-lg border border-border p-4">
          <h2 className="mb-3 font-semibold">New product</h2>
          <div className="flex flex-wrap gap-2">
            <input
              placeholder="Name"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="flex-1 rounded-md border border-border bg-surface p-2 text-sm"
            />
            <select
              value={newCategoryId}
              onChange={(e) => setNewCategoryId(e.target.value)}
              className="rounded-md border border-border bg-surface p-2 text-sm"
            >
              <option value="">No category</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <select
              value={newTaxClassId}
              onChange={(e) => setNewTaxClassId(e.target.value)}
              className="rounded-md border border-border bg-surface p-2 text-sm"
            >
              <option value="">No tax class</option>
              {taxClasses.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({(Number(t.rate) * 100).toFixed(0)}%)
                </option>
              ))}
            </select>
            <label className="flex items-center gap-2 text-sm" title={SERVICE_HINT}>
              <input type="checkbox" checked={newIsService} onChange={(e) => setNewIsService(e.target.checked)} />
              This is a service (e.g. installation)
            </label>
            <button
              onClick={() => void createProduct()}
              disabled={createBusy || !newName.trim()}
              className="rounded-md bg-primary-600 px-4 py-2 text-sm font-semibold hover:bg-primary-500 disabled:opacity-40"
            >
              {createBusy ? "Creating..." : "Create"}
            </button>
          </div>
          {createError && <p className="mt-2 text-sm text-red-400">{createError}</p>}
        </section>

        <div className="mb-4 flex flex-wrap items-center gap-2">
          <input
            placeholder="Search by name, code or barcode"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="min-w-0 flex-1 rounded-md border border-border bg-surface p-2 text-sm"
          />
          <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className="rounded-md border border-border bg-surface p-2 text-sm">
            <option value="">All categories</option>
            <option value="__none">No category</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <label className="flex items-center gap-2 text-sm text-secondary-500">
            <input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} />
            Show archived
          </label>
        </div>

        {loading && <p className="text-secondary-500">Loading...</p>}
        {!loading && products.length === 0 && !error && <p className="text-secondary-500">No products yet.</p>}
        {!loading && products.length > 0 && sortedProducts.length === 0 && <p className="text-secondary-500">No product matches that.</p>}

        <div className="space-y-3">
          {sortedProducts.map((product) => (
            <div key={product.id} className={`rounded-lg border border-border p-4 ${product.isActive ? "" : "opacity-70"}`}>
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-semibold">
                    {product.name}
                    {!product.isActive && <span className="ml-2 rounded bg-secondary-500/20 px-1.5 py-0.5 text-xs font-normal text-secondary-500">Archived</span>}
                    {product.isService && <span className="ml-2 rounded bg-primary-500/15 px-1.5 py-0.5 text-xs font-normal text-primary-600" title={SERVICE_HINT}>Service</span>}
                  </p>
                  <p className="text-xs text-secondary-500">
                    {product.category?.name ?? "No category"} · {product.taxClass?.name ?? "No tax class"}
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-end gap-2">
                  {canEdit && product.isActive && (
                    <button onClick={() => (editingProductId === product.id ? setEditingProductId(null) : startEditProduct(product))} className="rounded-md bg-surface px-3 py-1.5 text-sm hover:bg-border">
                      Edit
                    </button>
                  )}
                  {canEdit && !product.isActive && (
                    <button onClick={() => void restoreProduct(product)} className="rounded-md bg-primary-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-primary-700">
                      Restore
                    </button>
                  )}
                  {onlineShopActive && product.isActive && (
                    <Link
                      href={`/products/online/${product.id}`}
                      className={`rounded-md px-3 py-1.5 text-sm ${
                        product.onlineVisible ? "bg-success-50 text-success-700 hover:opacity-80" : "bg-surface hover:bg-border"
                      }`}
                    >
                      {product.onlineVisible ? "Online ✓" : "Sell online"}
                    </Link>
                  )}
                  {product.isActive && (
                    <button
                      onClick={() => setVariantForProductId(variantForProductId === product.id ? null : product.id)}
                      className="rounded-md bg-surface px-3 py-1.5 text-sm hover:bg-border"
                    >
                      + Variant
                    </button>
                  )}
                  {canEdit && product.isActive && (
                    <button onClick={() => void removeProduct(product)} className="rounded-md px-2 py-1.5 text-sm text-red-400 hover:underline">
                      Remove
                    </button>
                  )}
                </div>
              </div>

              {editingProductId === product.id && (
                <div className="mt-3 flex flex-wrap items-end gap-2 rounded-md border border-border p-3">
                  <label className="text-xs text-secondary-500">
                    Name
                    <input value={prodName} maxLength={200} onChange={(e) => setProdName(e.target.value)} className="mt-1 block w-56 rounded-md border border-border bg-background p-2 text-sm text-foreground" />
                  </label>
                  <label className="text-xs text-secondary-500">
                    Category
                    <select value={prodCategoryId} onChange={(e) => setProdCategoryId(e.target.value)} className="mt-1 block rounded-md border border-border bg-background p-2 text-sm text-foreground">
                      <option value="">No category</option>
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="text-xs text-secondary-500">
                    Tax class
                    <select value={prodTaxClassId} onChange={(e) => setProdTaxClassId(e.target.value)} className="mt-1 block rounded-md border border-border bg-background p-2 text-sm text-foreground">
                      <option value="">No tax class</option>
                      {taxClasses.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name} ({(Number(t.rate) * 100).toFixed(0)}%)
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="flex items-center gap-2 self-end pb-2 text-sm" title={SERVICE_HINT}>
                    <input type="checkbox" checked={prodIsService} onChange={(e) => setProdIsService(e.target.checked)} />
                    Service (no stock)
                  </label>
                  <button onClick={() => void saveProduct(product.id)} disabled={prodBusy || !prodName.trim()} className="rounded-md bg-primary-600 px-3 py-2 text-sm font-semibold text-white hover:bg-primary-500 disabled:opacity-40">
                    {prodBusy ? "Saving..." : "Save"}
                  </button>
                  <button onClick={() => setEditingProductId(null)} className="rounded-md border border-border px-3 py-2 text-sm hover:bg-surface">
                    Cancel
                  </button>
                  {prodError && <p className="w-full text-sm text-red-400">{prodError}</p>}
                </div>
              )}

              {product.variants.length > 0 && (
                <table className="mt-3 w-full text-left text-sm">
                  <tbody>
                    {product.variants.map((v) => (
                      <tr key={v.id} className="border-t border-border">
                        <td className="py-1.5">
                          {v.name ? (
                            <>
                              {v.name} <span className="text-xs text-secondary-500">({v.sku})</span>
                            </>
                          ) : (
                            v.sku
                          )}
                          {v.barcode && <span className="block font-mono text-xs text-secondary-500">barcode {v.barcode}</span>}
                          {v.cost === null && <span className="ml-2 text-xs text-warning-700" title="Without a cost, this product's profit cannot be worked out">no cost yet</span>}
                          {v.quantityMode === "WEIGHT" && (
                            <span className="ml-2 rounded bg-amber-950 px-1.5 py-0.5 text-xs text-amber-400">
                              sold by weight
                            </span>
                          )}
                        </td>
                        <td className="py-1.5 text-right font-mono">
                          KES {Number(v.price).toFixed(2)}
                          {v.quantityMode === "WEIGHT" && <span className="text-secondary-500"> /unit</span>}
                          {v.cost !== null && <span className="block text-xs text-secondary-500">cost {Number(v.cost).toFixed(2)}</span>}
                          {v.wholesalePrice !== null && <span className="block text-xs text-secondary-500">wholesale {Number(v.wholesalePrice).toFixed(2)}</span>}
                        </td>
                        <td className="py-1.5 pl-3 text-right">
                          <button onClick={() => (editingVariantId === v.id ? setEditingVariantId(null) : startEdit(v))} className="mr-3 text-xs text-primary-400 hover:underline">
                            Edit
                          </button>
                          <Link href={`/products/recipe/${v.id}`} className="text-xs text-primary-400 hover:underline">
                            Recipe
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {product.variants.map((v) =>
                editingVariantId === v.id ? (
                  <div key={`edit-${v.id}`} className="mt-3 space-y-2 rounded-md border border-border p-3">
                    <p className="text-xs text-secondary-500">Changing {v.name ?? v.sku} ({v.sku})</p>
                    <div className="flex flex-wrap items-end gap-2">
                      <label className="text-xs text-secondary-500">
                        Option name
                        <input
                          placeholder="e.g. Large loaf 800g"
                          value={editName}
                          maxLength={60}
                          onChange={(e) => setEditName(e.target.value)}
                          className="mt-1 block w-52 rounded-md border border-border bg-background p-2 text-sm text-foreground"
                        />
                      </label>
                      <label className="text-xs text-secondary-500">
                        Product code (SKU)
                        <input
                          placeholder="e.g. SODA-500"
                          value={editSku}
                          maxLength={100}
                          onChange={(e) => setEditSku(e.target.value)}
                          className="mt-1 block w-40 rounded-md border border-border bg-background p-2 text-sm text-foreground"
                        />
                      </label>
                      <label className="text-xs text-secondary-500">
                        Selling price (KES)
                        <input type="number" min={0} step="0.01" value={editPrice} onChange={(e) => setEditPrice(e.target.value)} className="mt-1 block w-28 rounded-md border border-border bg-background p-2 text-sm text-foreground" />
                      </label>
                      <label className="text-xs text-secondary-500" title="What your wholesale customers pay, at the till and online. Never shown to schools or on your public shop.">
                        Wholesale price (KES)
                        <input type="number" min={0} step="0.01" placeholder="same as selling" value={editWholesale} onChange={(e) => setEditWholesale(e.target.value)} className="mt-1 block w-32 rounded-md border border-border bg-background p-2 text-sm text-foreground" />
                      </label>
                      <label className="text-xs text-secondary-500">
                        Cost to you (KES)
                        <input type="number" min={0} step="0.01" placeholder="what it costs you" value={editCost} onChange={(e) => setEditCost(e.target.value)} className="mt-1 block w-32 rounded-md border border-border bg-background p-2 text-sm text-foreground" />
                      </label>
                      <button onClick={() => void saveEdit(product.id, v.id)} disabled={editBusy} className="rounded-md bg-primary-600 px-3 py-2 text-sm font-semibold text-white hover:bg-primary-500 disabled:opacity-40">
                        {editBusy ? "Saving..." : "Save"}
                      </button>
                      <button onClick={() => setEditingVariantId(null)} className="rounded-md border border-border px-3 py-2 text-sm hover:bg-surface">
                        Cancel
                      </button>
                    </div>
                    <div className="flex flex-wrap items-end gap-2">
                      <label className="text-xs text-secondary-500">
                        Barcode
                        <input
                          placeholder="scan it or type it"
                          value={editBarcode}
                          maxLength={60}
                          onChange={(e) => setEditBarcode(e.target.value)}
                          className="mt-1 block w-56 rounded-md border border-border bg-background p-2 font-mono text-sm text-foreground"
                        />
                      </label>
                      <button
                        onClick={() => void makeBarcode(product.id, v.id)}
                        disabled={barcodeBusy || Boolean(editBarcode.trim())}
                        title="For things with no barcode on them: we make one you can print on a label"
                        className="rounded-md border border-border px-3 py-2 text-sm hover:bg-surface disabled:opacity-40"
                      >
                        {barcodeBusy ? "Making..." : "Make a barcode"}
                      </button>
                    </div>
                    <p className="text-xs text-secondary-500">Wholesale price: what customers marked wholesale (Customers) pay, at the till and online; leave it empty for the selling price. The cost is used for your profit. It also updates by itself when you enter the price paid while receiving stock.</p>
                    {editError && <p className="text-sm text-red-400">{editError}</p>}
                  </div>
                ) : null,
              )}

              {variantForProductId === product.id && (
                <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-border pt-3">
                  <input
                    placeholder="Option name (e.g. Large loaf 800g)"
                    value={variantName}
                    maxLength={60}
                    onChange={(e) => setVariantName(e.target.value)}
                    className="w-56 rounded-md border border-border bg-background p-2 text-sm"
                  />
                  <input
                    placeholder="Product code / SKU (e.g. SODA-500)"
                    value={variantSku}
                    onChange={(e) => setVariantSku(e.target.value)}
                    className="rounded-md border border-border bg-background p-2 text-sm"
                  />
                  <input
                    type="number"
                    placeholder="Price"
                    value={variantPrice}
                    onChange={(e) => setVariantPrice(e.target.value)}
                    className="w-28 rounded-md border border-border bg-background p-2 text-sm"
                  />
                  <input
                    placeholder="Barcode (scan or type)"
                    value={variantBarcode}
                    maxLength={60}
                    onChange={(e) => setVariantBarcode(e.target.value)}
                    className="w-48 rounded-md border border-border bg-background p-2 font-mono text-sm"
                  />
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    placeholder="Cost to you"
                    title="What one unit costs you. Used for your profit; it updates itself when you enter the price paid on a delivery."
                    value={variantCost}
                    onChange={(e) => setVariantCost(e.target.value)}
                    className="w-28 rounded-md border border-border bg-background p-2 text-sm"
                  />
                  <select
                    value={variantMode}
                    onChange={(e) => setVariantMode(e.target.value as QuantityMode)}
                    className="rounded-md border border-border bg-background p-2 text-sm"
                    title="Count: sold in whole units (each, pack, box). Weight: sold in fractional quantities (kg, litre) - price is per unit."
                  >
                    <option value="COUNT">Sold by count</option>
                    <option value="WEIGHT">Sold by weight/volume</option>
                  </select>
                  <button
                    onClick={() => void createVariant(product.id)}
                    disabled={variantBusy || !variantSku.trim() || !Number.isFinite(Number(variantPrice))}
                    className="rounded-md bg-primary-600 px-3 py-2 text-sm font-semibold hover:bg-primary-500 disabled:opacity-40"
                  >
                    {variantBusy ? "Saving..." : "Save"}
                  </button>
                  {variantError && <p className="text-sm text-red-400">{variantError}</p>}
                </div>
              )}
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
