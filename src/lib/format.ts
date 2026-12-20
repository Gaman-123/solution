import type { ISODate, Month } from "./types";

const inr = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });
export const rupees = (n: number) => `${Math.round(n) < 0 ? "-" : ""}₹${inr.format(Math.abs(Math.round(n)))}`;

export function lakh(n: number): string {
  const a = Math.abs(n);
  const sign = n < 0 ? "-" : "";
  if (a >= 1e7) return `${sign}₹${(a / 1e7).toFixed(2)} crore`;
  if (a >= 1e5) return `${sign}₹${(a / 1e5).toFixed(2)} lakh`;
  return rupees(n);
}

export const showDate = (d: ISODate) =>
  new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" });
export const showMonth = (m: Month) =>
  new Date(`${m}-01T00:00:00Z`).toLocaleDateString("en-IN", { timeZone: "UTC", month: "short", year: "numeric" });
export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
