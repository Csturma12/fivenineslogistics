import { calendarDate, centralToday } from "./portal-contract";

export function lastPlanDate(today: string) {
  const last = new Date(today + "T00:00:00Z");
  last.setUTCDate(last.getUTCDate() + 365);
  return last.toISOString().slice(0, 10);
}

export function planRangeDays(from: string, through: string, today = centralToday()) {
  if (from.length !== 10 || through.length !== 10 ||
      calendarDate(from, true) !== from || calendarDate(through, true) !== through ||
      from < today || through < from || through > lastPlanDate(today)) {
    throw new Error("Choose dates from today through the next 365 days.");
  }
  return (Date.parse(through) - Date.parse(from)) / 86_400_000 + 1;
}

/** A pickup search covers fourteen calendar days, including its start date. */
export function pickupWindow(value: unknown, today = centralToday()) {
  const selected = calendarDate(value || today, true);
  const from = selected < today ? today : selected;
  const [year, month, day] = from.split("-").map(Number);
  const through = new Date(Date.UTC(year, month - 1, day + 13))
    .toISOString()
    .slice(0, 10);
  const until = new Date(Date.UTC(year, month - 1, day + 14))
    .toISOString()
    .slice(0, 10);
  return { from, through, until };
}
