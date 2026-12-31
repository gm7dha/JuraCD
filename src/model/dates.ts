/** Today as "2026-12-27", in the person's own time zone. */
export function isoDay(now: number): string {
  const d = new Date(now);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Not out yet. A date that's only a year or month counts once that year or month is in the future. */
export function isUpcoming(date: string, now: number): boolean {
  return !!date && date > isoDay(now).slice(0, date.length);
}

/** Came out within the last `days`, or is still to come. A bare year counts as its last day. */
export function isRecent(date: string, now: number, days: number): boolean {
  if (!date) return false;
  const latest = date.length === 4 ? `${date}-12-31` : date.length === 7 ? `${date}-31` : date;
  return latest >= isoDay(now - days * 86_400_000);
}

export const yearOf = (date: string): string => date.slice(0, 4);

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** "2 October 1995", "October 1995" or "1995". */
/** The day a moment was, where the person is: "3 April". */
export function dayOf(time: number): string {
  const d = new Date(time);
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
}
export function longDate(date: string): string {
  const [y, m, d] = date.split("-");
  if (!y) return "";
  const month = m ? MONTHS[Number(m) - 1] : undefined;
  if (!month) return y;
  return d ? `${Number(d)} ${month} ${y}` : `${month} ${y}`;
}
