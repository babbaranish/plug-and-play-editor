/**
 * Calendar dates as `YYYY-MM-DD` strings, worked out in UTC so the reader's
 * or sender's time zone never shifts a day.
 */

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
export const DAY_MS = 86_400_000;

export const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const WEEKDAY_SHORT = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
const WEEKDAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** The weekdays bookable unless a booking says otherwise: every day, Sunday (0) to Saturday (6). */
export const DEFAULT_WEEKDAYS: readonly number[] = [0, 1, 2, 3, 4, 5, 6];

/** The last day of the month after `iso`'s: where a new booking's dates end, so whole months show. */
export function endOfNextMonth(iso: string): string {
    const d = new Date(parseIsoDate(iso)!);
    // Day 0 of the month after next is the last day of next month.
    return isoDate(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 2, 0));
}

/** Milliseconds (UTC midnight) of a real `YYYY-MM-DD` date, or null. */
export function parseIsoDate(value: unknown): number | null {
    if (typeof value !== 'string') return null;
    const m = ISO_DATE.exec(value.trim());
    if (!m) return null;
    const [y, mo, d] = [Number(m[1]), Number(m[2]) - 1, Number(m[3])];
    const t = Date.UTC(y, mo, d);
    const date = new Date(t);
    return date.getUTCFullYear() === y && date.getUTCMonth() === mo && date.getUTCDate() === d ? t : null;
}

export function isoDate(ms: number): string {
    return new Date(ms).toISOString().slice(0, 10);
}

/** Every date from `from` to `to` on one of `weekdays`, not in `exclude`. Inputs must be valid. */
export function bookableDates(from: string, to: string, weekdays: readonly number[], exclude: readonly string[]): string[] {
    const start = parseIsoDate(from)!;
    const end = parseIsoDate(to)!;
    const skip = new Set(exclude.map(e => e.trim()));
    const out: string[] = [];
    for (let t = start; t <= end; t += DAY_MS) {
        const iso = isoDate(t);
        if (weekdays.includes(new Date(t).getUTCDay()) && !skip.has(iso)) out.push(iso);
    }
    return out;
}

/** "Mon, 14 Dec 2026". */
export function longDate(iso: string): string {
    const d = new Date(parseIsoDate(iso)!);
    return `${WEEKDAY_NAMES[d.getUTCDay()]}, ${d.getUTCDate()} ${MONTH_SHORT[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/** "14 Dec". */
export function shortDate(iso: string): string {
    const d = new Date(parseIsoDate(iso)!);
    return `${d.getUTCDate()} ${MONTH_SHORT[d.getUTCMonth()]}`;
}

/** The months from `from`'s to `to`'s, as `{ year, month }` (month 0–11). */
export function monthsBetween(from: string, to: string): { year: number; month: number }[] {
    const a = new Date(parseIsoDate(from)!);
    const b = new Date(parseIsoDate(to)!);
    const out: { year: number; month: number }[] = [];
    for (let y = a.getUTCFullYear(), m = a.getUTCMonth(); y < b.getUTCFullYear() || (y === b.getUTCFullYear() && m <= b.getUTCMonth());) {
        out.push({ year: y, month: m });
        m++;
        if (m === 12) { m = 0; y++; }
    }
    return out;
}
