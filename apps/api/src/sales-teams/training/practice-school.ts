import { cleanKey } from '../school-sales';

/** A team's practice school lives on Zaroda School; the POS only asks for it (SCHOOL_API_URL + SCHOOL_SALES_SYNC_KEY). */
export interface PracticeSchool {
  schoolId: string;
  name: string;
  email: string;
  password?: string;
}

export const PRACTICE_SCHOOL_TYPE = 'SCHOOL';
export const PRACTICE_SCHOOL_LABEL = 'School (Zaroda School)';

const apiBase = () => {
  const url = (process.env.SCHOOL_API_URL ?? '').trim().replace(/\/+$/, '');
  return url ? (url.endsWith('/api/v1') ? url : `${url}/api/v1`) : null;
};

export const schoolSignInUrl = () => `${(process.env.SCHOOL_APP_URL ?? 'https://zarodaschool.com').trim().replace(/\/+$/, '')}/auth/login`;

/** null when the School API is not set up on this server (nothing to show). Slow on purpose: making one fills it with sample data. */
async function call<T>(path: string, body: object): Promise<T | null> {
  const base = apiBase();
  const key = cleanKey(process.env.SCHOOL_SALES_SYNC_KEY);
  if (!base || key.length < 24) return null;
  const res = await fetch(`${base}/sales-sync/${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-sales-sync-key': key },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(90_000),
  });
  if (!res.ok) throw new Error(`Zaroda School answered ${res.status}: ${(await res.text().catch(() => '')).slice(0, 200)}`);
  return (await res.json()) as T;
}

export async function practiceSchool(team: { id: string; name: string }, create: boolean): Promise<PracticeSchool | null> {
  const r = await call<{ school: PracticeSchool | null }>('practice-school', { teamId: team.id, teamName: team.name, create });
  return r?.school ?? null;
}

export async function resetPracticeSchoolPassword(teamId: string): Promise<PracticeSchool | null> {
  return call<PracticeSchool>('practice-school/reset-password', { teamId });
}
