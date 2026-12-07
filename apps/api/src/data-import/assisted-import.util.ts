import { brandButton, brandedEmail } from '../common/email/brand-layout';

const esc = (v: string) =>
  v
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const clean = (d: string | undefined) =>
  (d ?? '')
    .trim()
    .replace(/^https?:\/\//, '')
    .replace(/\/+$/, '');

/** The business's Bring in your records page, on its own app's address from the env (never hard-coded); null when unset. */
export function importsUrl(
  industryType: string,
  env: Record<string, string | undefined> = process.env,
): string | null {
  const domain = clean(
    industryType === 'CONSTRUCTION'
      ? env.CONSTRUCTION_DOMAIN
      : industryType === 'FARM'
        ? env.SHAMBA_DOMAIN
        : industryType === 'RENTAL'
          ? env.RENTALS_DOMAIN
          : undefined,
  );
  if (domain) return `https://${domain}/import`;
  const base = (env.BACKOFFICE_BASE_URL ?? '').trim().replace(/\/+$/, '');
  return base ? `${base}/import` : null;
}

export const counts = (c: Record<string, number>) =>
  Object.entries(c)
    .filter(([, n]) => n > 0)
    .map(([k, n]) => `${n.toLocaleString('en-US')} ${k}`)
    .join(', ') || 'nothing';

/** Tells the owner that ZARODA staff brought records in for them, or undid such an import, and how to check or undo it. */
export function assistedEmail(f: {
  business: string;
  staff: string;
  kind: string;
  fileName: string;
  counts: Record<string, number>;
  undone?: string;
  url: string | null;
}) {
  const subject = f.undone
    ? `ZARODA undid an import for ${f.business}`
    : `ZARODA brought in your ${f.kind.toLowerCase()} for ${f.business}`;
  const what = f.undone
    ? `${f.staff} from ZARODA undid the import of ${f.kind.toLowerCase()} (${f.fileName}): ${counts(f.counts)}. Reason: ${f.undone}`
    : `${f.staff} from ZARODA brought in your ${f.kind.toLowerCase()} from ${f.fileName}: ${counts(f.counts)}.`;
  const check = f.undone
    ? 'You can see it under Bring in your records.'
    : 'Please check them. If anything is wrong you can undo the whole import within 14 days under Bring in your records, as long as nothing has been recorded against it since.';
  const html = brandedEmail({
    title: subject,
    bodyHtml: `
      <p style="margin:0 0 12px">${esc(what)}</p>
      <p style="margin:0 0 16px;color:#475569">${esc(check)}</p>
      ${f.url ? `<p style="margin:0">${brandButton('Bring in your records', f.url)}</p>` : ''}`,
  });
  return {
    subject,
    html,
    text: [what, check, f.url ?? ''].filter(Boolean).join('\n\n'),
  };
}
