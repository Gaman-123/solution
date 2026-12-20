import type { ISODate, Month } from "./types";

const DAY = 86_400_000;
const toMs = (d: ISODate) => Date.parse(`${d}T00:00:00Z`);
const fromMs = (ms: number): ISODate => new Date(ms).toISOString().slice(0, 10);

/** Today's date in India, whatever the device's time zone. */
export function todayIST(now: Date = new Date()): ISODate {
  // IST is UTC+5:30 all year.
  return fromMs(now.getTime() + 5.5 * 3_600_000);
}

export const addDays = (d: ISODate, n: number): ISODate => fromMs(toMs(d) + n * DAY);
export const diffDays = (from: ISODate, to: ISODate): number => Math.round((toMs(to) - toMs(from)) / DAY);
export const maxDate = (a: ISODate, b: ISODate): ISODate => (a > b ? a : b);

/** Skips Saturdays and Sundays. Bank holidays are not known to the app. */
export function addWorkingDays(d: ISODate, n: number): ISODate {
  let out = d;
  for (let left = n; left > 0; ) {
    out = addDays(out, 1);
    const weekday = new Date(toMs(out)).getUTCDay();
    if (weekday !== 0 && weekday !== 6) left--;
  }
  return out;
}

export function isValidDate(d: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(toMs(d)) && fromMs(toMs(d)) === d;
}

export const monthOf = (d: ISODate): Month => d.slice(0, 7);

export function addMonths(m: Month, n: number): Month {
  const [y, mo] = m.split("-").map(Number);
  return new Date(Date.UTC(y, mo - 1 + n, 1)).toISOString().slice(0, 7);
}

export const monthEnd = (m: Month): ISODate => addDays(`${addMonths(m, 1)}-01`, -1);

/** A due day of 31 falls on the last day of shorter months. */
export function dueDate(m: Month, day: number): ISODate {
  const end = monthEnd(m);
  const d = `${m}-${String(day).padStart(2, "0")}`;
  return d > end ? end : d;
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** Parses the date styles used on Indian statements. Numeric dates are day first. */
export function parseIndianDate(raw: string): ISODate | null {
  const s = raw.trim();
  let y: string, m: string, d: string;
  let hit = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s].*)?$/.exec(s);
  if (hit) [, y, m, d] = hit;
  else if ((hit = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})(?:\s.*)?$/.exec(s))) [, d, m, y] = hit;
  else if ((hit = /^(\d{1,2})[-\s/]([A-Za-z]{3})[A-Za-z]*[-\s/,]+(\d{4}|\d{2})(?:\s.*)?$/.exec(s))) {
    [, d, m, y] = hit;
    const i = MONTHS.indexOf(m.toLowerCase());
    if (i < 0) return null;
    m = String(i + 1);
  } else return null;
  if (y.length === 2) y = `20${y}`;
  const out = `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
  return isValidDate(out) ? out : null;
}
