import type { AmpBookingConfig, NormalizedAmpBookingConfig } from './types';
import { AMP_BOOKING_CLASS, AMP_BOOKING_SUMMARY_ATTR, normalizeAmpBookingConfig, writeAmpBookingSettings } from './bookingConfig';
import { DAY_MS, isoDate, longDate, monthsBetween, MONTH_NAMES, shortDate, WEEKDAY_SHORT } from './dates';
import { fontStack } from '../forms/formStyle';
import { endpointLabel } from '../forms/formRenderer';

function el<K extends keyof HTMLElementTagNameMap>(doc: Document, tag: K, attrs: Record<string, string> = {}, text?: string): HTMLElementTagNameMap[K] {
    const node = doc.createElement(tag);
    for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
    if (text !== undefined) node.textContent = text;
    return node;
}

const DAY_CLASS = 'pe-bk-day';
const SLOT_CLASS = 'pe-bk-slot';

/** Class of the block's form, so its rules apply to it alone. */
export function bookingFormClass(index: number): string {
    return `pe-bk-${index}`;
}

/**
 * The rules for booking block `index`: the colours of days and slots, and
 * how a picked one looks. In the stylesheet, not inline, because inline
 * styles can't target `[selected]` and would win over the picked rules (AMP
 * email allows no !important). `toAmpEmail` adds them.
 */
export function bookingCss(config: NormalizedAmpBookingConfig, index: number): string {
    const s = config.style;
    const scope = `.${bookingFormClass(index)}`;
    return [
        `${scope} .${DAY_CLASS} { color: ${s.labelColor}; }`,
        `${scope} .${DAY_CLASS}[selected] { background-color: ${s.buttonColor}; color: ${s.buttonTextColor}; outline: none; }`,
        `${scope} .${SLOT_CLASS} { border: 1px solid ${s.fieldBorderColor}; background-color: ${s.fieldBackground}; color: ${s.labelColor}; }`,
        `${scope} .${SLOT_CLASS}[selected] { border-color: ${s.buttonColor}; box-shadow: 0 0 0 1px ${s.buttonColor}; outline: none; }`,
    ].join('\n');
}

export interface RenderAmpBookingOptions {
    /**
     * Adds `data-pe-*` markers describing the block's behaviour, so the
     * editor's preview (which runs no AMP) can act it out. Not for sending.
     */
    readonly preview?: boolean;
}

/**
 * The AMP email markup for a booking: a `<form>` with the name (and email)
 * fields, a calendar whose bookable days are an `amp-selector` (state
 * `booking<index>d`, the date picked; months switch through
 * `booking<index>m`), then, once a date is picked, the time slots (state
 * `booking<index>t`) with a confirm button beside the picked one. Posts
 * `name`, `email`, `date` and `time`; after booking, the choices lock and
 * the date and time booked follow the success message. No script, no
 * template, no `target`. Dates and slot texts are validated to hold no
 * quote, so they can be compared in expressions.
 */
export function renderAmpBooking(config: NormalizedAmpBookingConfig, doc: Document, index = 1, options: RenderAmpBookingOptions = {}): HTMLFormElement {
    const s = config.style;
    const font = fontStack(s.fontFamily);
    const fontDecl = font ? `; font-family: ${font}` : '';
    const mark = (node: Element, name: string, value = '') => {
        if (options.preview) node.setAttribute(`data-pe-${name}`, value);
    };
    const date = `booking${index}d`;
    const time = `booking${index}t`;
    const month = `booking${index}m`;
    const sent = `booking${index}sent`;

    const form = el(doc, 'form', {
        method: 'post',
        'action-xhr': config.action,
        class: bookingFormClass(index),
        on: `submit-success:AMP.setState({${sent}: true})`,
    });
    const formCss = [s.maxWidth > 0 ? `max-width: ${s.maxWidth}px` : '', font ? `font-family: ${font}` : ''].filter(Boolean).join('; ');
    if (formCss) form.setAttribute('style', formCss);
    mark(form, 'booking');

    const labelCss = `display: block;${s.labelBold ? ' font-weight: bold;' : ''} color: ${s.labelColor}; margin: 0 0 6px`;
    const fieldCss = `display: block; width: 100%; padding: 8px; border: 1px solid ${s.fieldBorderColor}; border-radius: ${s.fieldRadius}px;` +
        ` background-color: ${s.fieldBackground}; box-sizing: border-box; font-size: ${s.fieldTextSize}px${fontDecl}`;
    const section = `margin: 0 0 ${s.fieldSpacing + 4}px`;

    const textField = (name: string, type: string, label: string) => {
        const id = `amp-booking-${index}-${name}`;
        const wrap = el(doc, 'div', { style: section });
        wrap.append(
            el(doc, 'label', { for: id, style: labelCss }, label),
            el(doc, 'input', { type, id, name, required: '', style: fieldCss }),
        );
        form.appendChild(wrap);
    };
    textField('name', 'text', config.nameLabel);
    if (config.askEmail) textField('email', 'email', config.emailLabel);

    // ── The calendar ──
    const bookable = new Set(config.dates);
    const months = monthsBetween(config.from, config.to);
    const dateWrap = el(doc, 'div', { style: section });
    dateWrap.appendChild(el(doc, 'p', { style: labelCss }, config.dateLabel));
    const calendar = doc.createElement('amp-selector');
    calendar.setAttribute('layout', 'container');
    calendar.setAttribute('data-amp-bind-disabled', `${sent} == true`);
    calendar.setAttribute('on', `select:AMP.setState({${date}: event.targetOption})`);
    calendar.setAttribute('style', `display: block; padding: 12px; border: 1px solid ${s.fieldBorderColor}; border-radius: ${Math.max(s.fieldRadius, 6)}px; background-color: ${s.fieldBackground}`);
    const navCss = `width: 32px; height: 28px; padding: 0; border: 0; background-color: transparent; color: ${s.labelColor}; font-size: 20px; line-height: 1; cursor: pointer`;
    months.forEach(({ year, month: m }, i) => {
        // The first month shows until another is picked.
        const page = el(doc, 'div', { 'data-amp-bind-hidden': i === 0 ? `${month} != null && ${month} != 0` : `${month} != ${i}` });
        if (i > 0) page.setAttribute('hidden', '');
        mark(page, 'month', String(i));

        const head = el(doc, 'div', { style: 'display: flex; align-items: center; justify-content: space-between; margin: 0 0 8px' });
        const nav = (to: number, text: string, title: string) => {
            if (to < 0 || to >= months.length) return el(doc, 'span', { style: 'width: 32px' });
            const b = el(doc, 'button', { type: 'button', title, on: `tap:AMP.setState({${month}: ${to}})`, style: navCss }, text);
            mark(b, 'goto', String(to));
            return b;
        };
        head.append(
            nav(i - 1, '‹', 'Previous month'),
            el(doc, 'span', { style: `font-weight: bold; color: ${s.labelColor}; font-size: ${s.fieldTextSize}px` }, `${MONTH_NAMES[m]} ${year}`),
            nav(i + 1, '›', 'Next month'),
        );
        page.appendChild(head);

        const grid = el(doc, 'div', { style: 'display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 2px; text-align: center' });
        for (const w of WEEKDAY_SHORT) grid.appendChild(el(doc, 'span', { style: 'font-size: 11px; color: #94a3b8; padding: 4px 0' }, w));
        const first = Date.UTC(year, m, 1);
        for (let b = 0; b < new Date(first).getUTCDay(); b++) grid.appendChild(el(doc, 'span'));
        const cell = 'display: block; width: 34px; height: 34px; margin: 0 auto; border-radius: 50%; line-height: 34px; font-size: 14px';
        for (let t = first; new Date(t).getUTCMonth() === m; t += DAY_MS) {
            const iso = isoDate(t);
            const day = String(new Date(t).getUTCDate());
            if (bookable.has(iso)) {
                const option = el(doc, 'div', { option: iso, class: DAY_CLASS, title: longDate(iso), style: `${cell}; cursor: pointer` }, day);
                mark(option, 'day', iso);
                grid.appendChild(option);
            } else {
                grid.appendChild(el(doc, 'span', { style: `${cell}; color: #cbd5e1` }, day));
            }
        }
        page.appendChild(grid);
        calendar.appendChild(page);
    });
    dateWrap.appendChild(calendar);
    form.appendChild(dateWrap);

    // ── The time slots, once a date is picked ──
    const timeWrap = el(doc, 'div', { hidden: '', 'data-amp-bind-hidden': `${date} == null`, style: section });
    mark(timeWrap, 'times');
    timeWrap.appendChild(el(doc, 'p', { style: labelCss }, config.timeLabel));
    const slots = doc.createElement('amp-selector');
    slots.setAttribute('layout', 'container');
    slots.setAttribute('data-amp-bind-disabled', `${sent} == true`);
    slots.setAttribute('on', `select:AMP.setState({${time}: event.targetOption})`);
    for (const slot of config.times) {
        const row = el(doc, 'div', { style: 'display: flex; gap: 8px; margin: 0 0 8px' });
        const option = el(doc, 'div', {
            option: slot, class: SLOT_CLASS,
            style: `flex: 1 1 0; padding: 10px; border-radius: ${s.fieldRadius}px; text-align: center; font-size: ${s.fieldTextSize}px; cursor: pointer`,
        }, slot);
        mark(option, 'slot', slot);
        // Beside the picked slot only; slot texts hold no quote (validated).
        const confirm = el(doc, 'button', {
            type: 'submit', hidden: '',
            'data-amp-bind-hidden': `${sent} == true || ${time} != '${slot}'`,
            style: `flex: 1 1 0; padding: 10px; border: 0; border-radius: ${s.buttonRadius}px; background-color: ${s.buttonColor};` +
                ` color: ${s.buttonTextColor}; font-size: ${s.fieldTextSize}px; font-weight: bold; cursor: pointer${fontDecl}`,
        }, config.confirmText);
        mark(confirm, 'confirm', slot);
        row.append(option, confirm);
        slots.appendChild(row);
    }
    timeWrap.appendChild(slots);
    form.appendChild(timeWrap);

    form.appendChild(el(doc, 'input', { type: 'hidden', name: 'date', value: '', 'data-amp-bind-value': `${date} == null ? '' : ${date}` }));
    form.appendChild(el(doc, 'input', { type: 'hidden', name: 'time', value: '', 'data-amp-bind-value': `${time} == null ? '' : ${time}` }));

    // ── While sending, after booking (the message, then the date and time booked), on error ──
    const submitting = el(doc, 'div', { submitting: '' });
    submitting.appendChild(el(doc, 'p', { style: 'margin: 12px 0 0; color: #475569' }, config.submittingMessage));
    const success = el(doc, 'div', { 'submit-success': '' });
    const booked = el(doc, 'p', { style: `margin: 12px 0 0; color: ${s.successColor}; font-weight: bold` }, `${config.successMessage} `);
    for (const iso of config.dates) booked.appendChild(el(doc, 'span', { hidden: '', 'data-amp-bind-hidden': `${date} != '${iso}'` }, longDate(iso)));
    booked.appendChild(doc.createTextNode(', '));
    for (const slot of config.times) booked.appendChild(el(doc, 'span', { hidden: '', 'data-amp-bind-hidden': `${time} != '${slot}'` }, slot));
    success.appendChild(booked);
    const error = el(doc, 'div', { 'submit-error': '' });
    error.appendChild(el(doc, 'p', { style: `margin: 12px 0 0; color: ${s.errorColor}` }, config.errorMessage));
    form.append(submitting, success, error);
    return form;
}

/** The one-line summary the editor shows on a booking block. */
export function bookingSummaryOf(config: NormalizedAmpBookingConfig): string {
    const range = `${shortDate(config.from)}–${shortDate(config.to)}`;
    return `AMP booking · ${config.dates.length} dates (${range}) · ${config.times.length} time${config.times.length === 1 ? '' : 's'} → ${endpointLabel(config.action)}`;
}

/**
 * The block the editor stores for a booking, settings as attributes:
 *
 * ```html
 * <div class="play-editor-amp-booking" contenteditable="false" data-action="https://example.com/api/book"
 *      data-from="2026-12-14" data-to="2026-12-31" data-times="02:00 PM | 04:00 PM">
 *   <p>This email lets you book a time…</p>
 * </div>
 * ```
 *
 * The content (what recipients of the HTML version see) is the fallback
 * text and, when given, a link to a web booking page. The AMP converter
 * replaces the whole block with {@link renderAmpBooking}'s markup.
 */
export function renderAmpBookingBlock(config: AmpBookingConfig, doc: Document): HTMLDivElement {
    const normalized = normalizeAmpBookingConfig(config);
    const block = el(doc, 'div', { class: AMP_BOOKING_CLASS, contenteditable: 'false' });
    writeAmpBookingSettings(block, config);
    block.setAttribute(AMP_BOOKING_SUMMARY_ATTR, bookingSummaryOf(normalized));
    block.setAttribute('style', 'margin: 1em 0');
    block.appendChild(el(doc, 'p', { style: 'margin: 0 0 8px' }, normalized.fallbackText));
    if (normalized.fallbackUrl) {
        const s = normalized.style;
        const font = fontStack(s.fontFamily);
        const p = el(doc, 'p', { style: 'margin: 0' });
        p.appendChild(el(doc, 'a', {
            href: normalized.fallbackUrl,
            target: '_blank',
            rel: 'noopener noreferrer',
            style: `display: inline-block; padding: 10px 20px; background-color: ${s.buttonColor}; color: ${s.buttonTextColor};` +
                ` border-radius: ${s.buttonRadius}px; text-decoration: none; font-weight: bold${font ? `; font-family: ${font}` : ''}`,
        }, normalized.fallbackLinkText));
        block.appendChild(p);
    }
    return block;
}
