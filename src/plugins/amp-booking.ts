import type { Plugin } from '../core/Plugin';
import type { Editor } from '../core/Editor';
import type { ModalField, ModalFormEntry } from '../core/modal';
import type { AmpFormStyle } from '../amp/forms/types';
import type { AmpBookingConfig, AmpBookingConfigIssue } from '../amp/booking/types';
import { icons } from '../core/icons';
import { openFormModal } from '../core/modal';
import { compactAmpFormStyle, normalizeAmpFormStyle, validateAmpFormStyle } from '../amp/forms/formStyle';
import { endpointIssue } from '../amp/forms/formValidator';
import { endpointLabel } from '../amp/forms/formRenderer';
import {
    AMP_BOOKING_CLASS,
    AMP_BOOKING_SUMMARY_ATTR,
    AmpBookingConfigError,
    DEFAULT_WEEKDAYS,
    parseAmpBookingConfig,
    parseBookingList,
    readAmpBookingConfig,
    readStoredAmpBookingConfig
} from '../amp/booking/bookingConfig';
import { validateAmpBookingConfig } from '../amp/booking/bookingValidator';
import { bookingSummaryOf, renderAmpBookingBlock } from '../amp/booking/bookingRenderer';
import { endOfNextMonth, isoDate, parseIsoDate } from '../amp/booking/dates';
import {
    caretBlock,
    designRows,
    inAlternateView,
    optional,
    placeBlock,
    readableStyleIssue,
    startingStyle,
    styleFromValues,
    withDefaultStyle
} from './amp-shared';

/** Inserts a booking block. Takes an {@link AmpBookingConfig}; returns the block, or null. */
export const AMP_BOOKING_INSERT_COMMAND = 'amp-booking:insert';
/** Changes a booking block. Takes the block and a partial config; returns the new block, or null. */
export const AMP_BOOKING_UPDATE_COMMAND = 'amp-booking:update';

/** In the booking dialog, the form design settings say what they style here. */
const BOOKING_DESIGN_LABELS = {
    buttonColor: 'Confirm button & picked day',
    buttonTextColor: 'Confirm button text',
    buttonRadius: 'Confirm button corners (px)',
    buttonAlign: 'Button position (unused)',
    buttonFullWidth: 'Full-width button (unused)',
    fieldBorderColor: 'Border (fields, calendar, slots)',
    fieldBackground: 'Background (fields, calendar, slots)',
    fieldRadius: 'Corners (px)',
    labelColor: 'Text color',
    labelBold: 'Bold labels',
    successColor: 'Booked message color',
    fieldSpacing: 'Spacing (px)',
} as const;

const WEEKDAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function insertBooking(editor: Editor, config: unknown, after: Element | null, defaultStyle?: AmpFormStyle): HTMLElement | null {
    // Throws AmpBookingConfigError listing every problem.
    parseAmpBookingConfig(config);
    if (inAlternateView(editor)) return null;
    const block = renderAmpBookingBlock(withDefaultStyle(config as AmpBookingConfig, defaultStyle), document);
    placeBlock(editor, block, after);
    editor.notifyContentChange();
    return block;
}

/**
 * Applies `patch` over the settings stored on `block`. Settings the patch
 * doesn't name (the endpoint included) are kept; a key set to `undefined` is
 * removed. The block is replaced, so its summary and fallback follow.
 */
function updateBooking(editor: Editor, block: Element, patch: Partial<AmpBookingConfig>): HTMLElement | null {
    if (!block.classList.contains(AMP_BOOKING_CLASS) || !editor.editorArea.contains(block)) return null;
    const next = JSON.parse(JSON.stringify({ ...readStoredAmpBookingConfig(block), ...patch })) as unknown;
    // Throws AmpBookingConfigError listing every problem; the block is left as it was.
    parseAmpBookingConfig(next);
    if (inAlternateView(editor)) return null;
    const replacement = renderAmpBookingBlock(next as AmpBookingConfig, document);
    block.replaceWith(replacement);
    editor.notifyContentChange();
    return replacement;
}

function readableIssue(issue: AmpBookingConfigIssue): string {
    const m = /^times\[(\d+)\]/.exec(issue.path);
    if (m) return `Time ${Number(m[1]) + 1}: ${issue.message}`;
    return readableStyleIssue(issue, BOOKING_DESIGN_LABELS) ?? issue.message;
}

/** Today in the editor's time zone, `YYYY-MM-DD`: where a new booking's dates start. */
function today(): string {
    const now = new Date();
    return isoDate(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
}

const dateHint = (value: string) => {
    if (!value.trim()) return null;
    return parseIsoDate(value) === null ? { text: 'Write it YYYY-MM-DD, e.g. 2026-12-14.', tone: 'error' as const } : null;
};

/**
 * The Insert / Edit AMP booking dialog: the endpoint (required, checked as
 * you type), the dates (a range, the bookable weekdays, dates to skip), the
 * time slots, the fields, the wording, the HTML-version fallback and the
 * design.
 */
function openBookingDialog(editor: Editor, block: Element | null, insertAfter: Element | null, defaultStyle?: AmpFormStyle): void {
    const stored = block ? readStoredAmpBookingConfig(block) : {};
    const text = (key: string) => (typeof stored[key] === 'string' ? stored[key] as string : '');
    const style = block ? startingStyle(stored.style) : normalizeAmpFormStyle(defaultStyle);
    const start = today();
    const weekdays = Array.isArray(stored.weekdays) ? stored.weekdays as number[] : DEFAULT_WEEKDAYS;
    const times = Array.isArray(stored.times) && stored.times.length ? stored.times as string[] : ['10:00 AM', '02:00 PM', '04:00 PM'];

    const dayBoxes: ModalField[] = WEEKDAY_LABELS.map((label, d) => ({
        name: `day${d}`, label, type: 'checkbox', value: weekdays.includes(d) ? 'true' : '',
    }));
    const rows: ModalFormEntry[] = [
        {
            name: 'action',
            label: 'Endpoint URL (receives the bookings)',
            type: 'url',
            value: text('action'),
            placeholder: 'https://example.com/api/book',
            hint: (value) => {
                if (!value.trim()) return null;
                const problem = endpointIssue(value);
                return problem ? { text: problem, tone: 'error' } : { text: `Posts name, date and time to ${endpointLabel(value.trim())}`, tone: 'ok' };
            },
        },
        [
            { name: 'from', label: 'First date (YYYY-MM-DD)', value: text('from') || (block ? '' : start), placeholder: start, hint: dateHint },
            { name: 'to', label: 'Last date (YYYY-MM-DD)', value: text('to') || (block ? '' : endOfNextMonth(start)), placeholder: '2026-12-31', hint: dateHint },
        ],
        dayBoxes,
        { name: 'exclude', label: 'Dates to skip (optional, comma-separated)', value: Array.isArray(stored.exclude) ? (stored.exclude as string[]).join(', ') : '', placeholder: '2026-12-25, 2027-01-01' },
        { name: 'times', label: 'Time slots (separate with |)', value: times.join(' | '), placeholder: '02:00 PM | 04:00 PM | 06:00 PM' },
        { name: 'askEmail', label: 'Ask for an email address too', type: 'checkbox', value: stored.askEmail === true ? 'true' : '' },
        [
            { name: 'nameLabel', label: 'Name label', value: text('nameLabel'), placeholder: 'Name' },
            { name: 'dateLabel', label: 'Date label', value: text('dateLabel'), placeholder: 'Choose your preferred date' },
            { name: 'timeLabel', label: 'Time label', value: text('timeLabel'), placeholder: 'Choose your preferred time' },
        ],
        [
            { name: 'confirmText', label: 'Confirm button', value: text('confirmText'), placeholder: 'Confirm' },
            { name: 'successMessage', label: 'After booking (the date and time follow)', value: text('successMessage'), placeholder: "You're booked!" },
            { name: 'errorMessage', label: 'If booking fails', value: text('errorMessage'), placeholder: 'Something went wrong. Please try again.' },
        ],
        { name: 'fallbackText', label: 'Shown where AMP is not supported', type: 'textarea', value: text('fallbackText'), placeholder: 'This email lets you book a time right here in an email app that supports interactive email, such as Gmail.' },
        [
            { name: 'fallbackUrl', label: 'Web booking page (optional)', type: 'url', value: text('fallbackUrl'), placeholder: 'https://example.com/book' },
            { name: 'fallbackLinkText', label: 'Its link text', value: text('fallbackLinkText'), placeholder: 'Book a time' },
        ],
        ...designRows(style, BOOKING_DESIGN_LABELS),
    ];

    openFormModal(editor, {
        title: block ? 'Edit AMP booking' : 'Insert AMP booking',
        fields: rows,
        wide: true,
        submitLabel: block ? 'Save' : 'Insert',
        onSubmit: (values, { showError, close }) => {
            const picked = WEEKDAY_LABELS.map((_, d) => d).filter(d => values[`day${d}`] === 'true');
            const sameAsDefault = picked.length === DEFAULT_WEEKDAYS.length && picked.every((d, i) => d === DEFAULT_WEEKDAYS[i]);
            const exclude = parseBookingList(values.exclude ?? '', ',');
            const patch: { -readonly [K in keyof AmpBookingConfig]?: AmpBookingConfig[K] } = {
                action: values.action.trim(),
                from: values.from.trim(),
                to: values.to.trim(),
                // Every day is the default, so it isn't stored.
                weekdays: sameAsDefault ? undefined : picked,
                exclude: exclude.length ? exclude : undefined,
                times: parseBookingList(values.times ?? '', '|'),
                askEmail: values.askEmail === 'true' ? true : undefined,
                nameLabel: optional(values.nameLabel),
                dateLabel: optional(values.dateLabel),
                timeLabel: optional(values.timeLabel),
                confirmText: optional(values.confirmText),
                successMessage: optional(values.successMessage),
                errorMessage: optional(values.errorMessage),
                fallbackText: optional(values.fallbackText),
                fallbackUrl: optional(values.fallbackUrl),
                fallbackLinkText: optional(values.fallbackLinkText),
            };
            const enteredStyle = styleFromValues(values);
            const next = block ? { ...stored, ...patch } : patch;
            const issues = [
                ...validateAmpFormStyle(enteredStyle),
                ...validateAmpBookingConfig(JSON.parse(JSON.stringify({ ...next, style: undefined }))),
            ];
            if (issues.length) {
                showError(issues.map(readableIssue).join(' '));
                return;
            }
            patch.style = compactAmpFormStyle(enteredStyle as AmpFormStyle);
            if (block) updateBooking(editor, block, patch);
            else insertBooking(editor, JSON.parse(JSON.stringify(patch)), insertAfter);
            close();
        },
    });
}

export interface AmpBookingPluginOptions {
    /**
     * The design new bookings start with, e.g. your brand colours. The same
     * settings as forms. Each booking stores its design.
     */
    defaultStyle?: AmpFormStyle;
}

/**
 * Lets an editor hold AMP email bookings ("Book a live demo"): the reader's
 * name, a calendar of bookable dates, then time slots with a confirm button,
 * posted to the block's own endpoint. The HTML version shows the fallback
 * text (and link); `toAmpEmail` turns the block into a working AMP form.
 * Click a booking to edit it; the toolbar button adds one.
 *
 * The dates are fixed when the email is made: a reader opening it after the
 * last date still sees them, so your endpoint should turn down past dates.
 *
 * Throws an `AmpBookingConfigError` when `defaultStyle` is invalid.
 */
export function createAmpBookingPlugin(options: AmpBookingPluginOptions = {}): Plugin {
    if (options.defaultStyle !== undefined) {
        const issues = validateAmpFormStyle(options.defaultStyle, 'defaultStyle');
        if (issues.length) throw new AmpBookingConfigError(issues);
    }
    const defaultStyle = options.defaultStyle ? compactAmpFormStyle(options.defaultStyle) : undefined;
    return {
        name: 'amp-booking',
        init(editor: Editor) {
            initAmpBookings(editor, defaultStyle);
        }
    };
}

/** Bookings with the default design. */
export const AmpBookingPlugin: Plugin = createAmpBookingPlugin();

function initAmpBookings(editor: Editor, defaultStyle: AmpFormStyle | undefined): void {
    editor.addToolbarButton(icons.calendar, 'Insert AMP Booking', () => {
        if (inAlternateView(editor)) return;
        openBookingDialog(editor, null, caretBlock(editor), defaultStyle);
    });

    const onClick = (e: MouseEvent) => {
        const block = (e.target as Element | null)?.closest?.(`.${AMP_BOOKING_CLASS}`);
        if (!block || !editor.editorArea.contains(block)) return;
        e.preventDefault();
        if (inAlternateView(editor) || editor.editorArea.contentEditable === 'false') return;
        openBookingDialog(editor, block, null);
    };
    editor.editorArea.addEventListener('click', onClick);

    const unregisterInsert = editor.registerCommand(AMP_BOOKING_INSERT_COMMAND, (config: unknown) => insertBooking(editor, config, caretBlock(editor), defaultStyle));
    const unregisterUpdate = editor.registerCommand(AMP_BOOKING_UPDATE_COMMAND, (block: Element, patch: Partial<AmpBookingConfig>) => updateBooking(editor, block, patch));
    const refreshSummaries = () => {
        if (inAlternateView(editor)) return;
        let changed = false;
        editor.editorArea.querySelectorAll(`.${AMP_BOOKING_CLASS}`).forEach((block) => {
            const read = readAmpBookingConfig(block);
            if ('issues' in read) return;
            const summary = bookingSummaryOf(read.config);
            if (block.getAttribute(AMP_BOOKING_SUMMARY_ATTR) !== summary) {
                block.setAttribute(AMP_BOOKING_SUMMARY_ATTR, summary);
                changed = true;
            }
        });
        if (changed) editor.notifyContentChange();
    };
    const unsubscribeInput = editor.onInput(refreshSummaries);
    refreshSummaries();

    editor.onDestroy(() => {
        editor.editorArea.removeEventListener('click', onClick);
        unregisterInsert();
        unregisterUpdate();
        unsubscribeInput();
    });
}

/**
 * Adds an AMP booking to `editor` from a config. The editor needs
 * `AmpBookingPlugin`. Returns the inserted block, or `null` when the editor
 * has no `AmpBookingPlugin` or its source view or preview is open. Throws an
 * `AmpBookingConfigError` listing every problem when the config is invalid.
 */
export function addAmpBooking(editor: Editor, config: AmpBookingConfig): HTMLElement | null {
    if (!editor.hasCommand(AMP_BOOKING_INSERT_COMMAND)) return null;
    return editor.runCommand<HTMLElement | null>(AMP_BOOKING_INSERT_COMMAND, config) ?? null;
}

/**
 * Changes a booking already in `editor`: `patch` is applied over its stored
 * settings. Returns the replacement block, or `null` when the editor has no
 * `AmpBookingPlugin`, the block isn't one of its bookings, or its source view
 * or preview is open. Throws an `AmpBookingConfigError` when the result would
 * be invalid, leaving the booking unchanged.
 */
export function updateAmpBooking(editor: Editor, block: Element, patch: Partial<AmpBookingConfig>): HTMLElement | null {
    if (!editor.hasCommand(AMP_BOOKING_UPDATE_COMMAND)) return null;
    return editor.runCommand<HTMLElement | null>(AMP_BOOKING_UPDATE_COMMAND, block, patch) ?? null;
}
