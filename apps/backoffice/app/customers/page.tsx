"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { apiGet, apiPatch, apiPost, ApiError } from "../../lib/api";
import { getSession, clearSession, isBackofficeRole, type Session } from "../../lib/auth";
import { Nav } from "../../components/nav";
import { PageHeader } from "../../components/page-header";
import { Button, Card, CardContent, Input, Table, TableBody, TableCell, TableHead, TableHeaderCell, TableRow, Badge, EmptyState, LoadingState, ErrorState } from "@zaroda/ui";

interface Customer {
  id: string;
  name: string;
  phone: string | null;
  kraPin: string | null;
  loyaltyPoints: number;
  isWholesale: boolean;
  buyerId: string | null;
}

/**
 * Customer/loyalty management (back-office view of the POS terminal's
 * "attach customer" flow). Read-only on loyalty points by design - there's
 * no endpoint to adjust a balance directly (only sales earn/redeem points,
 * see SalesService), so this doesn't offer a fake "edit points" control.
 */
export default function CustomersPage() {
  const router = useRouter();
  const [session, setSessionState] = useState<Session | null>(null);
  const [search, setSearch] = useState("");
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [kraPin, setKraPin] = useState("");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [link, setLink] = useState<{ name: string; url: string; copied?: boolean } | null>(null);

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
    void load("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router]);

  async function load(q: string) {
    setLoading(true);
    setError(null);
    try {
      setCustomers(await apiGet<Customer[]>(`/customers?search=${encodeURIComponent(q)}`));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not load customers.");
    } finally {
      setLoading(false);
    }
  }

  async function createCustomer() {
    if (!name.trim()) return;
    setCreating(true);
    setCreateError(null);
    try {
      await apiPost("/customers", { name: name.trim(), phone: phone.trim() || undefined, kraPin: kraPin.trim() || undefined });
      setName("");
      setPhone("");
      setKraPin("");
      await load(search);
    } catch (err) {
      setCreateError(err instanceof ApiError ? err.message : "Could not create customer.");
    } finally {
      setCreating(false);
    }
  }

  async function setWholesale(c: Customer, isWholesale: boolean) {
    try {
      await apiPatch("/customers/" + c.id, { isWholesale });
      await load(search);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not save.");
    }
  }

  async function makeLink(c: Customer) {
    try {
      const r = await apiPost<{ url: string }>(`/customers/${c.id}/wholesale-link`, {});
      setLink({ name: c.name, url: r.url });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not make the link.");
    }
  }

  if (!session) return null;
  const canPrice = session.role === "OWNER" || session.role === "MANAGER";

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Nav session={session} />
      <PageHeader />
      <main className="mx-auto max-w-3xl p-6">
        <h1 className="mb-4 text-xl font-bold">Customers &amp; Loyalty</h1>

        <Card className="mb-6">
          <CardContent>
            <h2 className="mb-3 font-semibold">New customer</h2>
            <div className="flex flex-wrap gap-2">
              <Input placeholder="Name" value={name} onChange={(e) => setName(e.target.value)} className="flex-1" />
              <Input placeholder="Phone (optional)" value={phone} onChange={(e) => setPhone(e.target.value)} className="w-48" />
              <Input placeholder="KRA PIN (optional)" value={kraPin} onChange={(e) => setKraPin(e.target.value)} className="w-48" />
              <Button onClick={() => void createCustomer()} disabled={creating || !name.trim()}>
                {creating ? "Creating..." : "Create"}
              </Button>
            </div>
            {createError && <p className="mt-2 text-sm text-error-600">{createError}</p>}
          </CardContent>
        </Card>

        {link && (
          <Card className="mb-4">
            <CardContent>
              <p className="font-semibold">Wholesale link for {link.name}</p>
              <p className="mt-1 text-sm text-secondary-500">
                Send it to {link.name} only. They open it, sign in to your online shop, and from then on see and pay your wholesale prices online. It works once, within 14 days.
              </p>
              <p className="mt-2 break-all rounded-md bg-secondary-500/10 p-2 font-mono text-xs">{link.url}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <Button
                  onClick={() => {
                    void navigator.clipboard?.writeText(link.url);
                    setLink({ ...link, copied: true });
                  }}
                >
                  {link.copied ? "Copied" : "Copy"}
                </Button>
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(`Your wholesale prices online: ${link.url}`)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="rounded-md border border-border px-4 py-2 text-sm hover:bg-secondary-500/10"
                >
                  Send on WhatsApp
                </a>
                <Button variant="ghost" onClick={() => setLink(null)}>
                  Close
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        <div className="mb-4 flex gap-2">
          <Input
            placeholder="Search by name or phone..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              void load(e.target.value);
            }}
          />
        </div>

        {loading && <LoadingState label="Loading customers..." />}
        {!loading && error && <ErrorState description={error} />}
        {!loading && !error && customers.length === 0 && (
          <EmptyState title="No customers yet" description="Customers are created here or attached to a sale at the till." />
        )}
        {!loading && !error && customers.length > 0 && (
          <Card>
            <Table>
              <TableHead>
                <TableRow>
                  <TableHeaderCell>Name</TableHeaderCell>
                  <TableHeaderCell>Phone</TableHeaderCell>
                  <TableHeaderCell>KRA PIN</TableHeaderCell>
                  <TableHeaderCell>Loyalty points</TableHeaderCell>
                  <TableHeaderCell>Wholesale</TableHeaderCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {customers.map((c) => (
                  <TableRow key={c.id}>
                    <TableCell className="font-medium">{c.name}</TableCell>
                    <TableCell className="text-secondary-500">{c.phone ?? "—"}</TableCell>
                    <TableCell className="font-mono text-xs">
                      {c.kraPin ?? "—"}{" "}
                      <button
                        className="text-primary-600 hover:underline"
                        onClick={async () => {
                          const v = window.prompt("KRA PIN for " + c.name + " (leave empty to remove it):", c.kraPin ?? "");
                          if (v === null) return;
                          try {
                            await apiPatch("/customers/" + c.id, { kraPin: v.trim() ? v.trim() : null });
                            await load(search);
                          } catch (err) {
                            setError(err instanceof ApiError ? err.message : "Could not save the PIN.");
                          }
                        }}
                      >
                        {c.kraPin ? "change" : "add"}
                      </button>
                      {c.kraPin && (
                        <button
                          className="ml-2 text-primary-600 hover:underline"
                          onClick={async () => {
                            try {
                              const r = await apiGet<{ found: boolean; name?: string | null; status?: string | null; message?: string }>("/etims/pin/" + c.kraPin);
                              window.alert(r.found ? (r.name ?? "") + " - " + (r.status ?? "") : (r.message ?? "KRA has no taxpayer with that PIN."));
                            } catch (err) {
                              window.alert(err instanceof ApiError ? err.message : "Could not check the PIN with KRA.");
                            }
                          }}
                        >
                          check at KRA
                        </button>
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge variant={c.loyaltyPoints > 0 ? "success" : "neutral"}>{c.loyaltyPoints} pts</Badge>
                    </TableCell>
                    <TableCell className="text-sm">
                      <label className="flex items-center gap-2" title={canPrice ? "Pays your wholesale prices" : "Only the owner or a manager can change this"}>
                        <input type="checkbox" checked={c.isWholesale} disabled={!canPrice} onChange={(e) => void setWholesale(c, e.target.checked)} aria-label={`${c.name} pays wholesale prices`} />
                        {c.isWholesale ? "Yes" : "No"}
                      </label>
                      {c.isWholesale && canPrice && (
                        <button className="mt-1 block text-xs text-primary-600 hover:underline" onClick={() => void makeLink(c)}>
                          {c.buyerId ? "Buys online · new link" : "Online link"}
                        </button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
        )}
      </main>
    </div>
  );
}
