import type { AmpBookingConfigIssue } from './types';
import { endpointIssue } from '../forms/formValidator';
import { validateAmpFormStyle } from '../forms/formStyle';
import { bookableDates, DAY_MS, DEFAULT_WEEKDAYS, parseIsoDate } from './dates';

export const MAX_BOOKING_DAYS = 92;
export const MAX_BOOKING_TIMES = 12;
/**
 * A slot's text: it is compared in amp-bind expressions, so it may hold no
 * quote or backslash. Times need none: "02:00 PM", "14.30", "9-10 am".
 */
export const BOOKING_TIME = /^[A-Za-z0-9 :.-]{1,20}$/;

const CONFIG_KEYS = new Set([
    'action', 'from', 'to', 'weekdays', 'exclude', 'times', 'nameLabel', 'askEmail', 'emailLabel', 'dateLabel',
    'timeLabel', 'confirmText', 'successMessage', 'errorMessage', 'submittingMessage',
    'fallbackText', 'fallbackUrl', 'fallbackLinkText', 'style',
]);
const TEXT_KEYS = [
    'nameLabel', 'emailLabel', 'dateLabel', 'timeLabel', 'confirmText', 'successMessage',
    'errorMessage', 'submittingMessage', 'fallbackText', 'fallbackLinkText',
] as const;

function isObject(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function checkTimes(times: unknown, issues: AmpBookingConfigIssue[]): void {
    if (!Array.isArray(times) || times.length === 0 || times.length > MAX_BOOKING_TIMES) {
        issues.push({ path: 'times', message: `The booking needs 1 to ${MAX_BOOKING_TIMES} time slots.` });
        return;
    }
    const seen = new Set<string>();
    times.forEach((time: unknown, i) => {
        const at = `times[${i}]`;
        const t = typeof time === 'string' ? time.trim() : '';
        if (!BOOKING_TIME.test(t)) {
            issues.push({ path: at, message: `Time "${String(time)}" must be up to 20 letters, digits, spaces, ":", "." or "-", e.g. 02:00 PM.` });
        } else if (seen.has(t)) {
            issues.push({ path: at, message: `Time "${t}" is listed twice.` });
        } else {
            seen.add(t);
        }
    });
}

/** The range, weekdays and exclusions, and that they leave a date to book. */
function checkDates(config: Record<string, unknown>, issues: AmpBookingConfigIssue[]): void {
    const from = parseIsoDate(config.from);
    const to = parseIsoDate(config.to);
    if (from === null) issues.push({ path: 'from', message: 'from must be a date written YYYY-MM-DD, e.g. 2026-12-14.' });
    if (to === null) issues.push({ path: 'to', message: 'to must be a date written YYYY-MM-DD, e.g. 2026-12-31.' });

    const weekdays = config.weekdays;
    const weekdaysOk = weekdays === undefined || (Array.isArray(weekdays) && weekdays.length > 0 &&
        weekdays.every(d => Number.isInteger(d) && d >= 0 && d <= 6) && new Set(weekdays).size === weekdays.length);
    if (!weekdaysOk) issues.push({ path: 'weekdays', message: 'weekdays must list at least one day, each 0 (Sunday) to 6 (Saturday), once.' });

    const exclude = config.exclude;
    const excludeOk = exclude === undefined || (Array.isArray(exclude) && exclude.every(d => parseIsoDate(d) !== null));
    if (!excludeOk) issues.push({ path: 'exclude', message: 'exclude must list dates written YYYY-MM-DD.' });

    if (from === null || to === null) return;
    if (to < from) {
        issues.push({ path: 'to', message: 'The last date comes before the first.' });
        return;
    }
    if ((to - from) / DAY_MS + 1 > MAX_BOOKING_DAYS) {
        issues.push({ path: 'to', message: `The dates can span at most ${MAX_BOOKING_DAYS} days.` });
        return;
    }
    if (weekdaysOk && excludeOk) {
        const dates = bookableDates(config.from as string, config.to as string, (weekdays as number[] | undefined) ?? DEFAULT_WEEKDAYS, (exclude as string[] | undefined) ?? []);
        if (!dates.length) issues.push({ path: 'weekdays', message: 'No date in the range is on a bookable weekday.' });
    }
}

/**
 * Checks a booking config before anything is generated from it. Accepts
 * `unknown` because configs also arrive from stored HTML. Returns every
 * problem; empty means valid.
 */
export function validateAmpBookingConfig(config: unknown): AmpBookingConfigIssue[] {
    if (!isObject(config)) return [{ path: '', message: 'The booking config must be an object.' }];
    const issues: AmpBookingConfigIssue[] = [];
    for (const key of Object.keys(config)) {
        if (CONFIG_KEYS.has(key)) continue;
        issues.push({
            path: key,
            message: /^on[A-Z]/.test(key) || typeof config[key] === 'function'
                ? `"${key}" is not supported: the booking runs in the recipient's email client, where your JavaScript doesn't. Handle bookings in your backend at "action".`
                : `"${key}" is not a supported option.`,
        });
    }
    const actionProblem = endpointIssue(config.action);
    if (actionProblem) {
        issues.push({ path: 'action', message: actionProblem.replace('The form needs an endpoint (action): the https URL that receives submissions', 'The booking needs an endpoint (action): the https URL that receives bookings') });
    }
    checkDates(config, issues);
    checkTimes(config.times, issues);
    for (const key of TEXT_KEYS) {
        const v = config[key];
        if (v !== undefined && (typeof v !== 'string' || !v.trim())) issues.push({ path: key, message: `${key} must be non-empty text.` });
    }
    if (config.askEmail !== undefined && typeof config.askEmail !== 'boolean') {
        issues.push({ path: 'askEmail', message: 'askEmail must be true or false.' });
    }
    if (config.fallbackUrl !== undefined) {
        let protocol: string | null = null;
        try {
            protocol = typeof config.fallbackUrl === 'string' ? new URL(config.fallbackUrl.trim()).protocol : null;
        } catch { /* not a URL */ }
        if (protocol !== 'http:' && protocol !== 'https:') issues.push({ path: 'fallbackUrl', message: 'fallbackUrl must be an http(s) URL.' });
    }
    if (config.style !== undefined) issues.push(...validateAmpFormStyle(config.style));
    return issues;
}
