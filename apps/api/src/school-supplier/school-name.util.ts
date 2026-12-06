const SHORT_FORMS: Record<string, string> = {
  sch: 'school',
  schl: 'school',
  sec: 'secondary',
  secondry: 'secondary',
  pri: 'primary',
  prim: 'primary',
  pry: 'primary',
  acad: 'academy',
  hs: 'high school',
  sss: 'secondary school',
  st: 'saint',
};

/** A school's name reduced so "St. Mary's Girls Sec. Sch." and "st marys girls secondary" count as the same school ("school" itself is ignored). */
export function schoolNameKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .flatMap((w) => (SHORT_FORMS[w] ?? w).split(' '))
    .filter((w) => w && w !== 'the' && w !== 'school')
    .join(' ');
}
