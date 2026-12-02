import { practiceSchool, resetPracticeSchoolPassword, schoolSignInUrl } from './practice-school';

const KEY = 'k'.repeat(30);
const team = { id: '04140e75-78f8-4610-b1d0-7bd21ae236b3', name: 'Team Ongo' };

describe('practice school on Zaroda School', () => {
  const env = { ...process.env };
  let fetchMock: jest.Mock;
  beforeEach(() => {
    fetchMock = jest.fn();
    global.fetch = fetchMock as unknown as typeof fetch;
  });
  afterEach(() => {
    process.env = { ...env };
  });

  it('asks for nothing when Zaroda School is not connected', async () => {
    delete process.env.SCHOOL_API_URL;
    process.env.SCHOOL_SALES_SYNC_KEY = KEY;
    expect(await practiceSchool(team, true)).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('calls the School API with the sync key, adding /api/v1 once', async () => {
    process.env.SCHOOL_API_URL = 'https://school-api.example/';
    process.env.SCHOOL_SALES_SYNC_KEY = ` "${KEY}" `;
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ school: { schoolId: 's1', name: 'Uriri Hills Academy', email: 'school.04140e@training.zarodasolutions.app', password: 'pw' } }) });
    const school = await practiceSchool(team, true);
    expect(school?.password).toBe('pw');
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://school-api.example/api/v1/sales-sync/practice-school');
    expect(init.headers['x-sales-sync-key']).toBe(KEY);
    expect(JSON.parse(init.body)).toEqual({ teamId: team.id, teamName: team.name, create: true });
  });

  it('reports a refusal from Zaroda School', async () => {
    process.env.SCHOOL_API_URL = 'https://school-api.example/api/v1';
    process.env.SCHOOL_SALES_SYNC_KEY = KEY;
    fetchMock.mockResolvedValue({ ok: false, status: 403, text: async () => 'Wrong sales sync key' });
    await expect(resetPracticeSchoolPassword(team.id)).rejects.toThrow(/403/);
    expect(fetchMock.mock.calls[0][0]).toBe('https://school-api.example/api/v1/sales-sync/practice-school/reset-password');
  });

  it('signs in on the school site', () => {
    delete process.env.SCHOOL_APP_URL;
    expect(schoolSignInUrl()).toBe('https://zarodaschool.com/auth/login');
  });
});
