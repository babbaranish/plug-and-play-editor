import type { AmpBookingConfig, AmpBookingConfigIssue, NormalizedAmpBookingConfig } from './types';
import { validateAmpBookingConfig } from './bookingValidator';
import { bookableDates, DEFAULT_WEEKDAYS } from './dates';
import { AMP_FORM_STYLE_SETTINGS, normalizeAmpFormStyle, parseStyleAttribute } from '../forms/formStyle';
import { isUnknownSetting, settingName } from '../forms/formConfig';

/** The editor block that stands for a booking. */
export const AMP_BOOKING_CLASS = 'play-editor-amp-booking';
/** The block's attribute with a one-line summary, shown by the editor's stylesheet. */
export const AMP_BOOKING_SUMMARY_ATTR = 'data-amp-booking-summary';

export const DEFAULT_BOOKING_FALLBACK_TEXT = 'This email lets you book a time right here in an email app that supports interactive email, such as Gmail.';
export { DEFAULT_WEEKDAYS };

/** Text settings and the block attributes that hold them, in the order they are written. */
const TEXT_ATTRS = [
    ['action', 'data-action'],
    ['from', 'data-from'],
    ['to', 'data-to'],
    ['nameLabel', 'data-name-label'],
    ['emailLabel', 'data-email-label'],
    ['dateLabel', 'data-date-label'],
    ['timeLabel', 'data-time-label'],
    ['confirmText', 'data-confirm-text'],
    ['successMessage', 'data-success-message'],
    ['errorMessage', 'data-error-message'],
    ['submittingMessage', 'data-submitting-message'],
    ['fallbackText', 'data-fallback-text'],
    ['fallbackUrl', 'data-fallback-url'],
    ['fallbackLinkText', 'data-fallback-link-text'],
] as const;

/** Every attribute the stored block uses, for code that copies blocks (paste clean-up). */
export const AMP_BOOKING_BLOCK_ATTRS: readonly string[] = [
    ...TEXT_ATTRS.map(([, attr]) => attr),
    'data-weekdays', 'data-exclude', 'data-times', 'data-ask-email',
    ...AMP_FORM_STYLE_SETTINGS.map(s => s.attr),
    AMP_BOOKING_SUMMARY_ATTR,
];

/** Thrown for a config that fails {@link validateAmpBookingConfig}; `issues` lists every problem. */
export class AmpBookingConfigError extends Error {
    readonly issues: readonly AmpBookingConfigIssue[];

    constructor(issues: readonly AmpBookingConfigIssue[]) {
        super(`Invalid AMP booking config:\n${issues.map(i => `- ${i.path ? `${i.path}: ` : ''}${i.message}`).join('\n')}`);
        this.name = 'AmpBookingConfigError';
        this.issues = issues;
    }
}

/** Fills in defaults and works out the bookable dates. `config` must already be valid. */
export function normalizeAmpBookingConfig(config: AmpBookingConfig): NormalizedAmpBookingConfig {
    const from = config.from.trim();
    const to = config.to.trim();
    const weekdays = [...(config.weekdays ?? DEFAULT_WEEKDAYS)].sort((a, b) => a - b);
    const exclude = (config.exclude ?? []).map(d => d.trim());
    return {
        action: config.action.trim(),
        from,
        to,
        weekdays,
        exclude,
        dates: bookableDates(from, to, weekdays, exclude),
        times: config.times.map(t => t.trim()),
        nameLabel: config.nameLabel?.trim() || 'Name',
        askEmail: config.askEmail ?? false,
        emailLabel: config.emailLabel?.trim() || 'Email',
        dateLabel: config.dateLabel?.trim() || 'Choose your preferred date',
        timeLabel: config.timeLabel?.trim() || 'Choose your preferred time',
        confirmText: config.confirmText?.trim() || 'Confirm',
        successMessage: config.successMessage?.trim() || "You're booked!",
        errorMessage: config.errorMessage?.trim() || 'Something went wrong. Please try again.',
        submittingMessage: config.submittingMessage?.trim() || 'Booking…',
        fallbackText: config.fallbackText?.trim() || DEFAULT_BOOKING_FALLBACK_TEXT,
        fallbackUrl: config.fallbackUrl?.trim() ?? '',
        fallbackLinkText: config.fallbackLinkText?.trim() || 'Book a time',
        style: normalizeAmpFormStyle(config.style),
    };
}

/** Validates and normalizes, or throws {@link AmpBookingConfigError}. */
export function parseAmpBookingConfig(config: unknown): NormalizedAmpBookingConfig {
    const issues = validateAmpBookingConfig(config);
    if (issues.length) throw new AmpBookingConfigError(issues);
    return normalizeAmpBookingConfig(config as AmpBookingConfig);
}

/** Time slots as stored and typed in the dialog: separated by `|`. */
export function parseBookingList(text: string, separator: '|' | ','): string[] {
    return text.split(separator).map(part => part.trim()).filter(Boolean);
}

/**
 * Writes `config` onto `block` as attributes. Settings the config leaves out
 * are left out: `data-weekdays="1,2,3,4,5"`, `data-exclude="2026-12-25"`,
 * `data-times="02:00 PM | 04:00 PM"`, `data-ask-email` when asked.
 */
export function writeAmpBookingSettings(block: Element, config: AmpBookingConfig): void {
    const values = config as unknown as Record<string, unknown>;
    for (const [key, attr] of TEXT_ATTRS) {
        const value = values[key];
        if (typeof value === 'string' && value !== '') block.setAttribute(attr, value);
    }
    if (config.weekdays) block.setAttribute('data-weekdays', config.weekdays.join(','));
    if (config.exclude?.length) block.setAttribute('data-exclude', config.exclude.join(', '));
    block.setAttribute('data-times', config.times.join(' | '));
    if (config.askEmail) block.setAttribute('data-ask-email', '');
    for (const setting of AMP_FORM_STYLE_SETTINGS) {
        const value = config.style?.[setting.key];
        if (value !== undefined) block.setAttribute(setting.attr, String(value));
    }
}

/**
 * The config exactly as stored on a block (no defaults filled in). What an
 * edit starts from. Attributes the format doesn't have are passed on, so
 * validation names them.
 */
export function readStoredAmpBookingConfig(block: Element): Record<string, unknown> {
    const config: Record<string, unknown> = {};
    for (const [key, attr] of TEXT_ATTRS) {
        const value = block.getAttribute(attr);
        if (value !== null) config[key] = value;
    }
    const weekdays = block.getAttribute('data-weekdays');
    if (weekdays !== null) {
        // A malformed entry stays text, so validation names it.
        config.weekdays = parseBookingList(weekdays, ',').map(d => (/^\d+$/.test(d) ? Number(d) : d));
    }
    const exclude = block.getAttribute('data-exclude');
    if (exclude !== null) config.exclude = parseBookingList(exclude, ',');
    config.times = parseBookingList(block.getAttribute('data-times') ?? '', '|');
    const askEmail = block.getAttribute('data-ask-email');
    if (askEmail !== null) config.askEmail = askEmail.trim().toLowerCase() !== 'false';
    const style: Record<string, unknown> = {};
    for (const setting of AMP_FORM_STYLE_SETTINGS) {
        const raw = block.getAttribute(setting.attr);
        if (raw !== null) style[setting.key] = parseStyleAttribute(setting, raw);
    }
    if (Object.keys(style).length) config.style = style;
    const known = new Set<string>(AMP_BOOKING_BLOCK_ATTRS);
    for (const attr of Array.from(block.attributes)) {
        if (isUnknownSetting(attr.name, known)) config[settingName(attr.name)] = attr.value;
    }
    return config;
}

/** Reads the config stored on a booking block, or the issues when it is invalid (it can be hand-edited). */
export function readAmpBookingConfig(block: Element): { config: NormalizedAmpBookingConfig } | { issues: AmpBookingConfigIssue[] } {
    const raw = readStoredAmpBookingConfig(block);
    const issues = validateAmpBookingConfig(raw);
    return issues.length ? { issues } : { config: normalizeAmpBookingConfig(raw as unknown as AmpBookingConfig) };
}
