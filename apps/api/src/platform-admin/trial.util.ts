/** Which plan a business's trial is on: the till plan for shops, or the Build / Shamba plan. Rentals have no trial. */
export type TrialApp = 'SHOP' | 'BUILD' | 'SHAMBA' | 'NONE';

export const trialAppFor = (industryType: string): TrialApp =>
  industryType === 'CONSTRUCTION' ? 'BUILD' : industryType === 'FARM' ? 'SHAMBA' : industryType === 'RENTAL' ? 'NONE' : 'SHOP';

const DAY = 86_400_000;
export const MAX_TRIAL_DAYS = 365;

/** The end of a day in Kenya (UTC+3): 23:59:59 there. */
export const endOfKenyaDay = (ymd: string) => new Date(`${ymd}T20:59:59.000Z`);

/** Why a new trial end cannot be used, or null. A trial can end today at the earliest and at most a year from now. */
export function trialEndProblem(ymd: string, now: Date = new Date()): string | null {
  const end = endOfKenyaDay(ymd);
  if (Number.isNaN(end.getTime()) || end.toISOString().slice(0, 10) !== ymd) return 'That is not a real date';
  if (end < now) return 'The trial cannot end before today';
  if (end.getTime() - now.getTime() > MAX_TRIAL_DAYS * DAY) return `A trial can run at most ${MAX_TRIAL_DAYS} days from today`;
  return null;
}
