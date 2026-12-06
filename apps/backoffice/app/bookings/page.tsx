"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { apiGet, apiPost, ApiError } from "../../lib/api";
import { getSession, clearSession, isBackofficeRole, type Session } from "../../lib/auth";
import { Nav } from "../../components/nav";
import { PageHeader } from "../../components/page-header";

interface Branch {
  id: string;
  name: string;
}

type AppointmentStatus = "SCHEDULED" | "CONFIRMED" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED" | "NO_SHOW";

interface Appointment {
  id: string;
  serviceName: string;
  startTime: string;
  endTime: string;
  status: AppointmentStatus;
  resource: { name: string };
  customer: { name: string } | null;
}

const STATUS_COLOR: Record<AppointmentStatus, string> = {
  SCHEDULED: "text-secondary-500",
  CONFIRMED: "text-primary-400",
  IN_PROGRESS: "text-amber-400",
  COMPLETED: "text-green-400",
  CANCELLED: "text-red-400",
  NO_SHOW: "text-red-400",
};

/**
 * Read-only overview for the salon vertical - booking/checkout itself
 * stays on the terminal PWA (app/salon), same "manager overview, not the
 * working screen" split as the restaurant back-office page. Redirects
 * away if this org isn't SALON.
 */
export default function BookingsPage() {
  const router = useRouter();
  const [session, setSessionState] = useState<Session | null>(null);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [branchId, setBranchId] = useState("");
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [chairs, setChairs] = useState<{ id: string; name: string }[] | null>(null);
  const [newChair, setNewChair] = useState("");
  const [saving, setSaving] = useState(false);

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
    if (s.industryType !== "SALON") {
      router.replace("/sales");
      return;
    }
    setSessionState(s);
    void (async () => {
      try {
        const branchList = await apiGet<Branch[]>("/branches");
        setBranches(branchList);
        setBranchId(branchList[0]?.id ?? "");
      } catch (err) {
        setError(err instanceof ApiError ? err.message : "Could not load branches.");
      } finally {
        setLoading(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router]);

  useEffect(() => {
    if (!session || !branchId) return;
    void (async () => {
      try {
        const startOfDay = new Date();
        startOfDay.setHours(0, 0, 0, 0);
        const endOfDay = new Date();
        endOfDay.setHours(23, 59, 59, 999);
        setAppointments(
          await apiGet<Appointment[]>(
            `/salon/appointments?branchId=${branchId}&from=${startOfDay.toISOString()}&to=${endOfDay.toISOString()}`,
          ),
        );
      } catch (err) {
        setError(err instanceof ApiError ? err.message : "Could not load bookings.");
      }
    })();
  }, [session, branchId]);

  useEffect(() => {
    if (!session || !branchId) return;
    setChairs(null);
    apiGet<{ id: string; name: string }[]>(`/salon/resources?branchId=${branchId}`)
      .then(setChairs)
      .catch((err) => setError(err instanceof ApiError ? err.message : "Could not load stylists and chairs."));
  }, [session, branchId]);

  async function addChair(e: React.FormEvent) {
    e.preventDefault();
    const name = newChair.trim();
    if (!name) return;
    setSaving(true);
    setError(null);
    try {
      const made = await apiPost<{ id: string; name: string }>("/salon/resources", { branchId, name });
      setChairs((c) => [...(c ?? []), made].sort((a, b) => a.name.localeCompare(b.name)));
      setNewChair("");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not add it.");
    } finally {
      setSaving(false);
    }
  }

  if (!session) return null;
  const canAdd = ["SUPERVISOR", "MANAGER", "OWNER"].includes(session.role);

  const sorted = [...appointments].sort((a, b) => a.startTime.localeCompare(b.startTime));

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Nav session={session} />
      <PageHeader />
      <main className="mx-auto max-w-3xl p-6">
        <div className="mb-4 flex items-center justify-between">
          <h1 className="text-xl font-bold">Today&apos;s bookings</h1>
          <select
            value={branchId}
            onChange={(e) => setBranchId(e.target.value)}
            className="rounded-md border border-border bg-surface p-2 text-sm"
          >
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </div>

        {error && <p className="mb-4 rounded-md bg-red-950 p-3 text-sm text-red-300">{error}</p>}
        {loading && <p className="text-secondary-500">Loading...</p>}
        {!loading && sorted.length === 0 && !error && <p className="text-secondary-500">No bookings today.</p>}

        <div className="space-y-2">
          {sorted.map((a) => (
            <div key={a.id} className="rounded-lg border border-border p-3">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium">
                    {a.serviceName} · {a.resource.name}
                  </p>
                  <p className="text-sm text-secondary-500">
                    {new Date(a.startTime).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} -{" "}
                    {new Date(a.endTime).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                    {a.customer && ` · ${a.customer.name}`}
                  </p>
                </div>
                <span className={`text-xs uppercase tracking-wide ${STATUS_COLOR[a.status]}`}>{a.status.replace("_", " ")}</span>
              </div>
            </div>
          ))}
        </div>
        <section className="my-6 rounded-lg border border-border p-4">
          <h2 className="font-semibold">Stylists &amp; chairs</h2>
          <p className="mt-1 text-sm text-secondary-500">Customers book one of these on your booking page. Add each stylist, chair or room that takes bookings.</p>
          {chairs && chairs.length === 0 && <p className="mt-3 text-sm text-amber-400">None yet - customers cannot book online until you add one.</p>}
          {chairs && chairs.length > 0 && (
            <ul className="mt-3 flex flex-wrap gap-2">
              {chairs.map((c) => (
                <li key={c.id} className="rounded-full border border-border px-3 py-1 text-sm">
                  {c.name}
                </li>
              ))}
            </ul>
          )}
          {canAdd && branchId && (
            <form onSubmit={addChair} className="mt-3 flex gap-2">
              <input
                value={newChair}
                onChange={(e) => setNewChair(e.target.value)}
                maxLength={100}
                placeholder="e.g. Jane (stylist) or Chair 2"
                className="min-w-0 flex-1 rounded-md border border-border bg-surface p-2 text-sm"
              />
              <button type="submit" disabled={saving || !newChair.trim()} className="rounded-md bg-primary-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">
                {saving ? "Adding..." : "Add"}
              </button>
            </form>
          )}
        </section>

        <p className="mb-4 text-sm">
          <a href="/settings/online-shop/poster" className="font-semibold text-primary-600 hover:underline">
            Print a poster with a QR code so customers can book from their phone
          </a>
        </p>
      </main>
    </div>
  );
}
