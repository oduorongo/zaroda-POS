"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { apiGet, apiPost, ApiError } from "../../../../lib/api";
import { getSession, type Session } from "../../../../lib/auth";
import { Nav } from "../../../../components/nav";

interface Column { name: string; required?: boolean; help: string }
interface Run {
  id: string; kind: string; fileName: string; rowCount: number; created: Record<string, number>; limitExempt: boolean;
  status: "DONE" | "UNDONE"; assisted: boolean; createdAt: string; undoneAt: string | null; undoReason: string | null;
  file?: { fileName: string; deleteAfter: string } | null;
}
interface Kind {
  kind: string; label: string; help: string; needs: ("branchId" | "asOf")[]; columns: Column[];
  needsFirst: string[]; locked: string | null; firstImportExempt: boolean; last: Run | null;
}
interface Problem { row: number; field: string; message: string }
interface Preview {
  ok: boolean; rows: number; problems: Problem[]; willCreate: Record<string, number>;
  limits?: { exempt: boolean; messages: string[]; upgrade: boolean }; import?: Run;
}
interface Branch { id: string; name: string }
interface Business { id: string; name: string; industryType: string }

const button = "rounded-md bg-amber-500 px-4 py-2 text-sm font-semibold text-zinc-950 hover:bg-amber-400 disabled:opacity-40";
const ghost = "rounded-md border border-border px-3 py-2 text-sm hover:bg-surface disabled:opacity-40";
const field = "mt-1 block w-full rounded-md border border-border bg-background p-2 text-sm";
const notice = "rounded-md border border-[#f5820a]/50 bg-[#f5820a]/10 p-3 text-sm";
const UNDO_DAYS = 14;

const one = (k: string) => k.replace(/(\w+)s( |$)/, "$1$2");
const counts = (c: Record<string, number>) => Object.entries(c).filter(([, n]) => n > 0).map(([k, n]) => `${n.toLocaleString()} ${n === 1 ? one(k) : k}`).join(", ") || "nothing";
const when = (iso: string) => new Date(iso).toLocaleString("en-KE", { dateStyle: "medium", timeStyle: "short" });
const yesterday = () => new Date(Date.now() + 3 * 3600_000 - 86_400_000).toISOString().slice(0, 10);

/** The file as base64, without the "data:...;base64," in front. */
const asBase64 = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(",")[1] ?? "");
    r.onerror = () => reject(new Error("The file could not be read"));
    r.readAsDataURL(file);
  });

async function download(path: string, name: string) {
  const s = getSession();
  if (!s) throw new ApiError("Not logged in", 401);
  const res = await fetch(`${s.apiBaseUrl.replace(/\/+$/, "")}${path}`, { headers: { Authorization: `Bearer ${s.accessToken}` } });
  if (!res.ok) throw new ApiError(((await res.json().catch(() => ({}))) as { message?: string }).message ?? `Download failed (${res.status})`, res.status);
  const url = URL.createObjectURL(await res.blob());
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** The problems as a CSV to fix the spreadsheet against. */
function problemsCsv(problems: Problem[], name: string) {
  const q = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
  const text = ["row,column,problem", ...problems.map((p) => [p.row, p.field, p.message].map(q).join(","))].join("\n");
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Assisted import: ZARODA staff bring a business's records in for them. Same checks, limits and undo as the business's own screen. */
export default function AssistedImportPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const base = `/platform-admin/organizations/${params.id}/imports`;
  const [session, setSession] = useState<Session | null>(null);
  const [business, setBusiness] = useState<Business | null>(null);
  const [kinds, setKinds] = useState<Kind[]>([]);
  const [runs, setRuns] = useState<Run[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [k, r] = await Promise.all([apiGet<{ business: Business; kinds: Kind[]; branches: Branch[] }>(`${base}/kinds`), apiGet<Run[]>(base)]);
      setBusiness(k.business);
      setKinds(k.kinds);
      setBranches(k.branches);
      setRuns(r);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load");
    }
  }, [base]);

  useEffect(() => {
    const s = getSession();
    if (!s) {
      router.replace("/login");
      return;
    }
    setSession(s);
    load();
  }, [router, load]);

  if (!session) return null;
  const label = (kind: string) => kinds.find((k) => k.kind === kind)?.label ?? kind;
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Nav session={session} />
      <main className="mx-auto max-w-4xl space-y-4 p-4 sm:p-6">
        <button onClick={() => router.push(`/organizations/${params.id}`)} className="text-amber-400 hover:underline">
          &larr; Back to {business?.name ?? "the business"}
        </button>
        <h1 className="text-xl font-bold">Bring in records{business ? ` for ${business.name}` : ""}</h1>
        <p className="text-sm text-secondary-500">
          You are importing on the business&apos;s behalf. The same checks and plan limits apply as when they do it themselves. The import is marked
          &quot;by ZARODA&quot; with your name in their audit log, the owner is emailed, and they can undo it within {UNDO_DAYS} days. The file you
          upload is kept privately for 30 days, then deleted.
        </p>
        {error && <p className={notice}>{error}</p>}
        <ol className="space-y-3">
          {kinds.map((k, i) => (
            <li key={k.kind} className="rounded-lg border border-border bg-surface p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="font-semibold">{i + 1}. {k.label}{k.last ? " ✓" : ""}</h2>
                  <p className="text-sm text-secondary-500">{k.help}</p>
                  {k.last && <p className="mt-1 text-xs text-secondary-500">Last: {when(k.last.createdAt)}, {counts(k.last.created)}</p>}
                  {k.needsFirst.length > 0 && <p className="mt-1 text-xs">Bring in {k.needsFirst.map(label).join(" and ")} first, unless they already have them.</p>}
                </div>
                <div className="flex gap-2">
                  <button className={ghost} onClick={() => download(`${base}/templates/${k.kind}`, `${k.kind.toLowerCase()}-template.xlsx`).catch((e) => setError(e.message))}>
                    Template
                  </button>
                  <button className={button} disabled={!!k.locked} onClick={() => setOpen(open === k.kind ? null : k.kind)}>
                    {open === k.kind ? "Close" : "Upload"}
                  </button>
                </div>
              </div>
              {k.locked && <p className={`mt-2 ${notice}`}>{k.locked}</p>}
              {open === k.kind && <Upload base={base} kind={k} branches={branches} onDone={() => { load(); }} />}
            </li>
          ))}
        </ol>
        <History base={base} runs={runs} label={label} onChange={load} />
      </main>
    </div>
  );
}

function Upload({ base, kind, branches, onDone }: { base: string; kind: Kind; branches: Branch[]; onDone: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [branchId, setBranchId] = useState("");
  const [asOf, setAsOf] = useState(yesterday());
  const [preview, setPreview] = useState<Preview | null>(null);
  const [done, setDone] = useState<Run | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => { if (!branchId && branches[0]) setBranchId(branches[0].id); }, [branches, branchId]);

  async function send(dryRun: boolean) {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const options = { ...(kind.needs.includes("branchId") && branchId ? { branchId } : {}), ...(kind.needs.includes("asOf") ? { asOf } : {}) };
      const r = await apiPost<Preview>(`${base}/${kind.kind}`, { fileName: file.name, file: await asBase64(file), dryRun, options });
      setPreview(r);
      if (!dryRun && r.import) {
        setDone(r.import);
        onDone();
      }
    } catch (e) {
      const data = e instanceof ApiError ? (e.data as Partial<Preview> | undefined) : undefined;
      if (data?.problems) setPreview(data as Preview);
      setError(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  if (done) return <p className="mt-3 rounded-md border border-border p-3 text-sm">Imported {counts(done.created)} from {done.fileName}.</p>;
  return (
    <div className="mt-3 space-y-3 border-t border-border pt-3">
      <details className="text-sm">
        <summary className="cursor-pointer">Columns in the template</summary>
        <ul className="mt-2 space-y-1">
          {kind.columns.map((c) => <li key={c.name}><code>{c.name}</code>{c.required ? " (required)" : ""}: {c.help}</li>)}
        </ul>
      </details>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm">
          Filled-in template (.xlsx or .csv)
          <input type="file" accept=".xlsx,.csv" className={field} onChange={(e) => { setFile(e.target.files?.[0] ?? null); setPreview(null); }} />
        </label>
        {kind.needs.includes("branchId") && branches.length > 1 && (
          <label className="text-sm">
            Branch that holds the opening stock
            <select className={field} value={branchId} onChange={(e) => { setBranchId(e.target.value); setPreview(null); }}>
              {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </label>
        )}
        {kind.needs.includes("asOf") && (
          <label className="text-sm">
            Balances as at (the last day before they started on Zaroda)
            <input type="date" className={field} value={asOf} onChange={(e) => { setAsOf(e.target.value); setPreview(null); }} />
          </label>
        )}
      </div>
      <button className={button} disabled={!file || busy} onClick={() => send(true)}>{busy && !preview ? "Checking..." : "Check the file"}</button>
      {error && <p className={notice}>{error}</p>}
      {preview && (
        <div className="space-y-2 text-sm">
          <p>{preview.rows.toLocaleString()} rows. Will create: {counts(preview.willCreate)}.</p>
          {preview.limits?.messages.map((m) => <p key={m} className={notice}>{m}</p>)}
          {preview.problems.length > 0 ? (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-semibold">{preview.problems.length.toLocaleString()} problem{preview.problems.length === 1 ? "" : "s"}. Fix them in the spreadsheet and check it again.</p>
                <button className={ghost} onClick={() => problemsCsv(preview.problems, `${kind.kind.toLowerCase()}-problems.csv`)}>Download problems</button>
              </div>
              <div className="max-h-80 overflow-auto rounded-md border border-border">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 bg-surface"><tr><th className="p-2">Row</th><th className="p-2">Column</th><th className="p-2">Problem</th></tr></thead>
                  <tbody>
                    {preview.problems.slice(0, 500).map((p, i) => (
                      <tr key={i} className="border-t border-border"><td className="p-2">{p.row}</td><td className="p-2">{p.field}</td><td className="p-2">{p.message}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            <button className={button} disabled={busy} onClick={() => send(false)}>{busy ? "Importing..." : `Import ${preview.rows.toLocaleString()} rows`}</button>
          )}
        </div>
      )}
    </div>
  );
}

function History({ base, runs, label, onChange }: { base: string; runs: Run[]; label: (k: string) => string; onChange: () => void }) {
  const [error, setError] = useState<string | null>(null);
  const [blockers, setBlockers] = useState<{ record: string; reason: string }[]>([]);
  if (runs.length === 0) return null;

  async function undo(r: Run) {
    const reason = window.prompt(`Undo the import of ${r.fileName}? Say why:`);
    if (!reason || reason.trim().length < 3) return;
    setError(null);
    setBlockers([]);
    try {
      await apiPost(`${base}/${r.id}/undo`, { reason: reason.trim() });
      onChange();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not undo");
      const data = e instanceof ApiError ? (e.data as { blockers?: { record: string; reason: string }[] } | undefined) : undefined;
      setBlockers(data?.blockers ?? []);
    }
  }

  const keptFile = (r: Run) => !!r.file && new Date(r.file.deleteAfter).getTime() > Date.now();
  const canUndo = (r: Run) => r.status === "DONE" && Date.now() - new Date(r.createdAt).getTime() <= UNDO_DAYS * 86_400_000;
  return (
    <section className="space-y-2">
      <h2 className="font-semibold">Past imports</h2>
      {error && (
        <div className={notice}>
          <p>{error}</p>
          {blockers.length > 0 && <ul className="mt-1 list-disc pl-5">{blockers.map((b) => <li key={b.record}>{b.record} {b.reason}</li>)}</ul>}
        </div>
      )}
      <ul className="divide-y divide-border rounded-lg border border-border bg-surface">
        {runs.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
            <div className="min-w-0">
              <p className="font-medium">{label(r.kind)}: {r.fileName}{r.assisted ? " (by ZARODA)" : ""}</p>
              <p className="text-xs text-secondary-500">
                {when(r.createdAt)}, {counts(r.created)}{r.limitExempt ? ", over the plan limit (first import, kept)" : ""}
                {r.status === "UNDONE" ? ` - undone ${r.undoneAt ? when(r.undoneAt) : ""}: ${r.undoReason ?? ""}` : ""}
              </p>
            </div>
            <div className="flex gap-2">
              {keptFile(r) && <button className={ghost} onClick={() => download(`${base}/${r.id}/file`, r.file!.fileName).catch((e) => setError(e.message))}>File</button>}
              {canUndo(r) && <button className={ghost} onClick={() => undo(r)}>Undo</button>}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
